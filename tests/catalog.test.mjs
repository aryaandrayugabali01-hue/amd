import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
const read=(path)=>readFile(join(process.cwd(),path),"utf8");
test("published product catalogue requires approved open product and approved published valuation",async()=>{
  const source=await read("src/services/server/investmentService.ts");
  const start=source.indexOf("export async function getAvailableProducts()");
  const end=source.indexOf("\nexport async function createSubscriptionRequest",start);
  assert.ok(start>=0&&end>start);
  const query=source.slice(start,end);
  assert.match(query,/p\.status = 'open'/);
  assert.match(query,/p\.approved_by IS NOT NULL/);
  assert.match(query,/p\.approved_at IS NOT NULL/);
  assert.match(query,/JOIN LATERAL/);
  assert.match(query,/status = 'published'/);
  assert.match(query,/approved_by IS NOT NULL AND published_at IS NOT NULL/);
});
test("subscription service independently enforces approved product and valuation",async()=>{
  const source=await read("src/services/server/investmentService.ts");
  const start=source.indexOf("  const products = await queryRows");
  const end=source.indexOf("  const product = products[0];",start);
  assert.ok(start>=0&&end>start);
  const query=source.slice(start,end);
  assert.match(query,/p\.approved_by IS NOT NULL/);
  assert.match(query,/p\.approved_at IS NOT NULL/);
  assert.match(query,/EXISTS \([\s\S]*investment_valuations[\s\S]*status = 'published'[\s\S]*approved_by IS NOT NULL[\s\S]*published_at IS NOT NULL/);
});
test("draft products are not exposed through member API or screen",async()=>{
  const route=await read("src/app/api/investments/products/route.ts");
  const screen=await read("src/features/investments/InvestmentsScreen.tsx");
  const service=await read("src/services/server/investmentService.ts");
  assert.doesNotMatch(route,/getUpcomingProducts|upcomingProducts/);
  assert.doesNotMatch(screen,/upcomingProducts|PRA-PELUNCURAN/);
  assert.doesNotMatch(service,/getUpcomingProducts/);
});
test("dashboard balance ticker uses actual wallet API, not generated gains",async()=>{
  const ticker=await read("src/components/ProfitTicker.jsx");
  assert.match(ticker,/fetch\("\/api\/payments\/deposit"/);
  assert.doesNotMatch(ticker,/Math\.random|randomDemoProfit|setDemo/i);
});

test("Google OAuth callback retries do not show an invalid-state error after a session was created",async()=>{
  const callback=await read("src/app/api/auth/google/callback/route.ts");
  assert.match(callback,/import \{ createUserSession, getCurrentUser \}/);
  assert.match(callback,/stateStatus === "not_found_or_replayed"/);
  assert.match(callback,/const currentUser = await getCurrentUser\(\)/);
  assert.match(callback,/Google OAuth duplicate callback resolved by active session/);
  assert.match(callback,/return dashboardRedirect\(request\)/);
});
test("Google token exchange logs provider error codes without logging credentials or authorization codes",async()=>{
  const callback=await read("src/app/api/auth/google/callback/route.ts");
  assert.match(callback,/providerError,/);
  assert.match(callback,/providerErrorDescription/);
  assert.match(callback,/providerError === "invalid_grant"/);
  assert.match(callback,/providerError === "redirect_uri_mismatch"/);
  assert.doesNotMatch(callback,/console\.(log|error)\([^;]*(client_secret|code_verifier|id_token)/i);
});
test("Google login UI explains authorization-code and redirect configuration failures",async()=>{
  const form=await read("src/features/auth/AuthForm.tsx");
  assert.match(form,/google_authorization_code_invalid:/);
  assert.match(form,/google_redirect_mismatch:/);
});
