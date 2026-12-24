import { randomUUID } from "node:crypto";
import { getDb, queryRows } from "@/lib/server/db";

export type RiskTolerance = "conservative" | "moderate" | "aggressive";
export type InvestmentExperience = "beginner" | "intermediate" | "experienced";
export type InvestmentHorizon = "under_1_year" | "1_to_3_years" | "over_3_years";

export interface RiskProfileInput {
  riskTolerance: RiskTolerance;
  investmentExperience: InvestmentExperience;
  investmentHorizon: InvestmentHorizon;
  acknowledged: true;
}

interface RiskProfileRow extends Record<string, unknown> {
  riskTolerance: string;
  investmentExperience: string;
  investmentHorizon: string;
  riskAcknowledgedAt: string | null;
}

export async function getRiskProfile(userId: string): Promise<RiskProfileRow | null> {
  const sql = getDb();
  const rows = await queryRows<RiskProfileRow>(sql`
    SELECT
      risk_tolerance AS "riskTolerance",
      investment_experience AS "investmentExperience",
      investment_horizon AS "investmentHorizon",
      risk_acknowledged_at AS "riskAcknowledgedAt"
    FROM investor_profiles WHERE user_id = ${userId} LIMIT 1
  `);
  return rows[0] ?? null;
}

export async function saveRiskProfile(
  userId: string,
  profile: RiskProfileInput,
): Promise<RiskProfileRow> {
  const sql = getDb();
  const rows = await queryRows<RiskProfileRow>(sql`
    INSERT INTO investor_profiles (
      user_id,risk_tolerance,investment_experience,investment_horizon,risk_acknowledged_at
    )
    VALUES (
      ${userId},${profile.riskTolerance},${profile.investmentExperience},
      ${profile.investmentHorizon},NOW()
    )
    ON CONFLICT (user_id) DO UPDATE SET
      risk_tolerance = EXCLUDED.risk_tolerance,
      investment_experience = EXCLUDED.investment_experience,
      investment_horizon = EXCLUDED.investment_horizon,
      risk_acknowledged_at = NOW(),
      updated_at = NOW()
    RETURNING
      risk_tolerance AS "riskTolerance",
      investment_experience AS "investmentExperience",
      investment_horizon AS "investmentHorizon",
      risk_acknowledged_at AS "riskAcknowledgedAt"
  `);
  if (!rows[0]) throw new Error("Risk profile could not be saved.");
  return rows[0];
}

interface ProductRow extends Record<string, unknown> {
  id: string;
  code: string;
  name: string;
  description: string;
  assetClass: string;
  minimumAmount: string;
  targetAmount: string | null;
  riskLevel: string;
  termDays: number | null;
  riskDisclosure: string;
  opensAt: string | null;
  closesAt: string | null;
  latestNav: string | null;
  latestValuationDate: string | null;
  status: string;
  catalogVisible: boolean;
}

export async function getAvailableProducts(): Promise<ProductRow[]> {
  const sql = getDb();
  return queryRows<ProductRow>(sql`
    SELECT
      p.id,p.code,p.name,p.description,p.asset_class AS "assetClass",
      p.minimum_amount::text AS "minimumAmount",
      p.target_amount::text AS "targetAmount",
      p.risk_level AS "riskLevel",p.term_days AS "termDays",
      p.risk_disclosure AS "riskDisclosure",
      p.opens_at AS "opensAt",p.closes_at AS "closesAt",
      p.status,p.catalog_visible AS "catalogVisible",
      latest.nav_per_unit::text AS "latestNav",
      latest.valuation_date::text AS "latestValuationDate"
    FROM investment_products p
    LEFT JOIN LATERAL (
      SELECT nav_per_unit,valuation_date
      FROM investment_valuations
      WHERE product_id = p.id AND status = 'published' AND approved_by IS NOT NULL
      ORDER BY valuation_date DESC LIMIT 1
    ) latest ON TRUE
    WHERE (
      p.catalog_visible = TRUE
      OR (p.status = 'open' AND latest.nav_per_unit IS NOT NULL)
    )
      AND (p.opens_at IS NULL OR p.opens_at <= NOW())
      AND (p.closes_at IS NULL OR p.closes_at > NOW())
    ORDER BY p.created_at DESC
  `);
}

export async function createSubscriptionRequest(input: {
  userId: string;
  productId: string;
  amount: string;
  idempotencyKey: string;
  productRiskAcknowledged: true;
}) {
  if (input.productRiskAcknowledged !== true) throw new Error("PRODUCT_RISK_ACK_REQUIRED");
  const sql = getDb();

  const prior = await queryRows<{
    id: string;
    status: string;
    productId: string;
    requestedAmount: string;
  }>(sql`
    SELECT id,status,product_id AS "productId",
      requested_amount::text AS "requestedAmount"
    FROM investment_subscriptions
    WHERE user_id = ${input.userId}
      AND idempotency_key = ${input.idempotencyKey}
    LIMIT 1
  `);
  if (prior[0]) {
    if (
      prior[0].productId !== input.productId ||
      BigInt(prior[0].requestedAmount) !== BigInt(input.amount)
    ) {
      throw new Error("IDEMPOTENCY_CONFLICT");
    }
    return { id: prior[0].id, status: prior[0].status, duplicate: true };
  }
  const products = await queryRows<{ id: string; minimumAmount: string; riskLevel: string }>(sql`
    SELECT p.id,p.minimum_amount::text AS "minimumAmount",
      p.risk_level AS "riskLevel"
    FROM investment_products p
    WHERE p.id = ${input.productId}
      AND p.status = 'open'
      AND (p.opens_at IS NULL OR p.opens_at <= NOW())
      AND (p.closes_at IS NULL OR p.closes_at > NOW())
      AND EXISTS (
        SELECT 1
        FROM investment_valuations v
        WHERE v.product_id = p.id
          AND v.status = 'published'
          AND v.approved_by IS NOT NULL
      )
    LIMIT 1
  `);
  const product = products[0];
  if (!product) throw new Error("PRODUCT_NOT_AVAILABLE");
  if (BigInt(input.amount) < BigInt(product.minimumAmount)) throw new Error("BELOW_MINIMUM");

  const profiles = await queryRows<{ riskTolerance: string }>(sql`
    SELECT risk_tolerance AS "riskTolerance"
    FROM investor_profiles
    WHERE user_id = ${input.userId}
      AND risk_tolerance <> 'not_set'
      AND risk_acknowledged_at IS NOT NULL
    LIMIT 1
  `);
  if (!profiles[0]) throw new Error("RISK_PROFILE_REQUIRED");

  const riskOrder: Record<string, number> = { conservative: 1, moderate: 2, aggressive: 3 };
  const productRisk = product.riskLevel;
  const productRiskOrder: Record<string, number> = { low: 1, moderate: 2, high: 3 };
  const productRiskRank = productRiskOrder[productRisk];
  const investorRiskRank = riskOrder[profiles[0].riskTolerance];
  if (!productRiskRank || !investorRiskRank || productRiskRank > investorRiskRank) {
    throw new Error("RISK_MISMATCH");
  }

  const walletBalances = await queryRows<{ availableBalance: string }>(sql`
    SELECT COALESCE(SUM(entry.credit - entry.debit), 0)::text AS "availableBalance"
    FROM ledger_accounts account
    JOIN ledger_entries entry ON entry.account_id = account.id
    JOIN ledger_journals journal
      ON journal.id = entry.journal_id
     AND journal.status = 'posted'
    WHERE account.owner_user_id = ${input.userId}
      AND account.code = 'wallet_available'
  `);
  if (BigInt(walletBalances[0]?.availableBalance ?? "0") < BigInt(input.amount)) {
    throw new Error("INSUFFICIENT_WALLET_BALANCE");
  }

  const id = randomUUID();
  const rows = await queryRows<{ id: string; status: string }>(sql`
    INSERT INTO investment_subscriptions (
      id,user_id,product_id,idempotency_key,requested_amount,
      risk_tolerance_snapshot,risk_acknowledged_at,status
    )
    VALUES (
      ${id},${input.userId},${input.productId},${input.idempotencyKey},
      ${input.amount},${profiles[0].riskTolerance},NOW(),'pending_review'
    )
    ON CONFLICT (user_id,idempotency_key) DO NOTHING
    RETURNING id,status
  `);
  if (rows[0]) return { ...rows[0], duplicate: false };

  const existing = await queryRows<{
    id: string;
    status: string;
    productId: string;
    requestedAmount: string;
  }>(sql`
    SELECT id,status,product_id AS "productId",
      requested_amount::text AS "requestedAmount"
    FROM investment_subscriptions
    WHERE user_id = ${input.userId} AND idempotency_key = ${input.idempotencyKey}
    LIMIT 1
  `);
  if (!existing[0]) throw new Error("SUBSCRIPTION_CREATE_FAILED");
  if (
    existing[0].productId !== input.productId ||
    BigInt(existing[0].requestedAmount) !== BigInt(input.amount)
  ) {
    throw new Error("IDEMPOTENCY_CONFLICT");
  }
  return { id: existing[0].id, status: existing[0].status, duplicate: true };
}

interface HoldingRow extends Record<string, unknown> {
  subscriptionId: string;
  productId: string;
  productName: string;
  status: string;
  investedAmount: string;
  units: string | null;
  entryNav: string | null;
  latestNav: string | null;
  currentValue: string | null;
  valuationDate: string | null;
  activatedAt: string | null;
}

export async function getInvestorPortfolio(userId: string) {
  const sql = getDb();
  const holdings = await queryRows<HoldingRow>(sql`
    SELECT
      s.id AS "subscriptionId",p.id AS "productId",p.name AS "productName",
      s.status,s.requested_amount::text AS "investedAmount",
      s.units::text AS units,s.entry_nav::text AS "entryNav",
      latest.nav_per_unit::text AS "latestNav",
      CASE
        WHEN s.units IS NOT NULL AND latest.nav_per_unit IS NOT NULL
        THEN ROUND(s.units * latest.nav_per_unit,0)::text
        ELSE NULL
      END AS "currentValue",
      latest.valuation_date::text AS "valuationDate",
      s.activated_at AS "activatedAt"
    FROM investment_subscriptions s
    JOIN investment_products p ON p.id = s.product_id
    LEFT JOIN LATERAL (
      SELECT nav_per_unit,valuation_date
      FROM investment_valuations
      WHERE product_id = p.id AND status = 'published' AND approved_by IS NOT NULL
      ORDER BY valuation_date DESC LIMIT 1
    ) latest ON TRUE
    WHERE s.user_id = ${userId}
    ORDER BY s.created_at DESC
  `);

  const active = holdings.filter((item) => item.status === "active");
  const invested = active.reduce((sum, item) => sum + BigInt(item.investedAmount), BigInt(0));
  const valued = active.filter((item) => item.currentValue !== null);
  const current = valued.reduce((sum, item) => sum + BigInt(item.currentValue as string), BigInt(0));

  return {
    currency: "IDR",
    investedAmount: invested.toString(),
    currentValue: valued.length === active.length ? current.toString() : null,
    unrealizedProfit: valued.length === active.length ? (current - invested).toString() : null,
    unvaluedPositions: active.length - valued.length,
    holdings,
  };
}

