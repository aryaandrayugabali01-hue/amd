import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Pool } from "@neondatabase/serverless";

const dir = resolve(dirname(fileURLToPath(import.meta.url)), "../database/migrations");
const lockKey = 74120261223;
const baselineVersion = "0008";

export const sha256 = (value) => createHash("sha256").update(value, "utf8").digest("hex");
export function parseMigrationFilename(filename) {
  const match = /^(\d{4})_([a-z0-9_]+)\.sql$/.exec(filename);
  return match ? { version: match[1], name: match[2] } : null;
}
export async function loadMigrations(directory = dir) {
  const files = (await readdir(directory)).sort();
  const result = [];
  for (const filename of files) {
    const parsed = parseMigrationFilename(filename);
    if (!parsed) continue;
    if (result.some((item) => item.version === parsed.version)) throw new Error("Duplicate migration version: " + parsed.version);
    const sql = await readFile(join(directory, filename), "utf8");
    result.push({ ...parsed, filename, sql, checksum: sha256(sql) });
  }
  result.forEach((item, index) => {
    const expected = String(index + 1).padStart(4, "0");
    if (item.version !== expected) throw new Error("Migration gap: expected " + expected + ", found " + item.version);
  });
  return result;
}
export function stripTransactionWrappers(sql) {
  return sql.replace(/^\s*BEGIN\s*;\s*/i, "").replace(/\s*COMMIT\s*;\s*$/, "").trim();
}
export function assertApplyTargetAllowed(target, options = {}) {
  if (!["test","development","production"].includes(target)) throw new Error("Set AMD_DATABASE_TARGET to test, development, or production.");
  if (target === "production" && !(options.allowProduction && options.backupConfirmed)) {
    throw new Error("Production migration blocked: require --allow-production and --backup-confirmed after backup.");
  }
  if (target !== "production" && (options.allowProduction || options.backupConfirmed)) {
    throw new Error("Production flags are only valid for AMD_DATABASE_TARGET=production.");
  }
}
function parseOptions(args) {
  const valid = new Set(["--apply","--baseline","--allow-production","--backup-confirmed","--help"]);
  for (const arg of args) if (!valid.has(arg)) throw new Error("Unknown option: " + arg);
  const opts = {
    apply: args.includes("--apply"), baseline: args.includes("--baseline"),
    allowProduction: args.includes("--allow-production"),
    backupConfirmed: args.includes("--backup-confirmed"), help: args.includes("--help"),
  };
  if (opts.baseline && !opts.apply) throw new Error("--baseline requires --apply.");
  return opts;
}
const tables = ["app_users","app_sessions","auth_rate_limits","finance_transactions","investor_profiles","investment_products","investment_subscriptions","investment_valuations","cash_movement_requests","ledger_accounts","ledger_journals","ledger_entries","admin_audit_logs","payment_intents","payment_gateway_events","google_oauth_transactions"];
const functions = ["post_ledger_journal","process_dipayuk_invoice_paid","create_withdrawal_request","review_withdrawal_request"];
const columns = ["cash_movement_requests.idempotency_key","cash_movement_requests.reserved_at","cash_movement_requests.reservation_journal_id","cash_movement_requests.destination_bank","payment_intents.provider_payload","google_oauth_transactions.state_hash"];

async function verifyLegacy(client) {
  const missingTables = await client.query("SELECT name FROM unnest($1::text[]) AS t(name) WHERE to_regclass('public.'||name) IS NULL",[tables]);
  const missingFunctions = await client.query(
    "SELECT r.name FROM unnest($1::text[]) AS r(name) WHERE NOT EXISTS ("+
    "SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=r.name)",[functions]);
  const names = [...new Set(columns.map((item)=>item.split(".")[0]))];
  const foundColumns = await client.query(
    "SELECT table_name||'.'||column_name AS name FROM information_schema.columns WHERE table_schema='public' AND table_name=ANY($1::text[])",[names]);
  const found = new Set(foundColumns.rows.map((row)=>row.name));
  const missing = [
    ...missingTables.rows.map((row)=>"table "+row.name),
    ...missingFunctions.rows.map((row)=>"function "+row.name),
    ...columns.filter((item)=>!found.has(item)).map((item)=>"column "+item),
  ];
  if (missing.length) throw new Error("Baseline refused; missing legacy schema objects: "+missing.join(", "));
}
async function createRegistry(client) {
  await client.query(
    "CREATE TABLE IF NOT EXISTS public.schema_migrations ("+
    "version VARCHAR(4) PRIMARY KEY CHECK(version ~ '^[0-9]{4}$'),"+
    "name TEXT NOT NULL, checksum CHAR(64) NOT NULL CHECK(checksum ~ '^[0-9a-f]{64}$'),"+
    "applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),"+
    "execution_ms INTEGER NOT NULL DEFAULT 0 CHECK(execution_ms>=0),"+
    "is_baseline BOOLEAN NOT NULL DEFAULT FALSE)");
}
async function appliedRows(client) {
  return (await client.query("SELECT version,name,checksum,applied_at,execution_ms,is_baseline FROM public.schema_migrations ORDER BY version")).rows;
}
function verifyChecksums(applied, migrations) {
  const byVersion = new Map(migrations.map((item)=>[item.version,item]));
  for (const row of applied) {
    const item = byVersion.get(String(row.version));
    if (!item) throw new Error("Unknown migration in database: "+row.version);
    if (String(row.checksum).trim()!==item.checksum) throw new Error("Checksum mismatch on "+row.version+"; create a new migration instead of editing history.");
  }
}
async function baseline(client,migrations) {
  const old = migrations.filter((item)=>item.version<=baselineVersion);
  if (old.length!==8) throw new Error("Historical migrations 0001-0008 not found.");
  await verifyLegacy(client);
  await client.query("BEGIN");
  try {
    for (const item of old) {
      await client.query("INSERT INTO public.schema_migrations(version,name,checksum,execution_ms,is_baseline) VALUES($1,$2,$3,0,TRUE)",[item.version,item.filename,item.checksum]);
    }
    await client.query("COMMIT");
  } catch(error) {
    await client.query("ROLLBACK"); throw error;
  }
}
async function applyOne(client,item) {
  const started=Date.now();
  await client.query("BEGIN");
  try {
    await client.query(stripTransactionWrappers(item.sql));
    const elapsed=Date.now()-started;
    await client.query("INSERT INTO public.schema_migrations(version,name,checksum,execution_ms,is_baseline) VALUES($1,$2,$3,$4,FALSE)",[item.version,item.filename,item.checksum,elapsed]);
    await client.query("COMMIT");
    console.log("APPLIED "+item.version+" "+item.filename+" ("+elapsed+" ms)");
  } catch(error) {
    await client.query("ROLLBACK");
    throw new Error("Migration "+item.version+" failed: "+(error instanceof Error?error.message:String(error)));
  }
}
async function main(args) {
  const opts=parseOptions(args);
  if(opts.help) {
    console.log("AMD_DATABASE_TARGET=test|development npm run migrate -- --apply [--baseline]");
    console.log("Production additionally requires --allow-production --backup-confirmed.");
    return;
  }
  if(opts.apply) assertApplyTargetAllowed(process.env.AMD_DATABASE_TARGET,opts);
  if(!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured.");
  const migrations=await loadMigrations();
  const pool=new Pool({connectionString:process.env.DATABASE_URL,max:1,connectionTimeoutMillis:15000});
  let client; let locked=false;
  try {
    client=await pool.connect();
    await client.query("SELECT pg_advisory_lock($1::bigint)",[lockKey]); locked=true;
    const registry=await client.query("SELECT to_regclass('public.schema_migrations') AS name");
    const hasRegistry=Boolean(registry.rows[0]?.name);
    const legacy=await client.query("SELECT to_regclass('public.app_users') AS name");
    const hasLegacy=Boolean(legacy.rows[0]?.name);
    if(!hasRegistry&&!opts.apply) {
      console.log(hasLegacy?"Legacy schema without registry. Verify target, then use --baseline --apply.":"Empty database: all migrations pending.");
      return;
    }
    if(!hasRegistry&&opts.apply&&hasLegacy&&!opts.baseline) throw new Error("Existing schema requires --baseline --apply.");
    if(!hasRegistry&&opts.apply&&opts.baseline&&!hasLegacy) throw new Error("--baseline requires an existing schema; use --apply for an empty database.");
    if(hasRegistry&&opts.apply&&opts.baseline) {
      const rows=await client.query("SELECT count(*)::int AS count FROM public.schema_migrations");
      if(rows.rows[0].count!==0||!hasLegacy) throw new Error("--baseline requires an empty registry and an existing legacy schema.");
    }
    if(hasRegistry&&opts.apply&&!opts.baseline) {
      const rows=await appliedRows(client);
      if(rows.length===0&&hasLegacy) throw new Error("Existing schema has an empty registry; use --baseline --apply.");
    }
    if(!hasRegistry&&opts.apply) await createRegistry(client);
    if(opts.apply&&opts.baseline) await baseline(client,migrations);
    const applied=await appliedRows(client);
    verifyChecksums(applied,migrations);
    const versions=new Set(applied.map((row)=>String(row.version)));
    if(opts.apply) {
      for(const item of migrations) if(!versions.has(item.version)) await applyOne(client,item);
      const done=await appliedRows(client); verifyChecksums(done,migrations);
      console.log("Migration status: "+done.length+"/"+migrations.length+" applied.");
    } else {
      for(const item of migrations) console.log((versions.has(item.version)?"APPLIED ":"PENDING ")+item.version+" "+item.filename);
      console.log("Migration status: "+applied.length+"/"+migrations.length+" applied.");
    }
  } finally {
    if(client&&locked) { try { await client.query("SELECT pg_advisory_unlock($1::bigint)",[lockKey]); } catch {} }
    if(client) client.release();
    await pool.end();
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error)=>{ console.error(error instanceof Error?error.message:String(error)); process.exitCode=1; });
}
