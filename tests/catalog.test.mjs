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
