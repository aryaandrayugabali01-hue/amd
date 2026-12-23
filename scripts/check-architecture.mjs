import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.cwd();
const read = (path) => readFileSync(join(root, path), "utf8");
const removedPaths = [
  "src/app/demo/page.tsx",
  "src/app/api/investments/demo/route.ts",
  "src/features/demo/DemoDashboardScreen.tsx",
  "src/features/demo/demo-balance-simulator.ts",
  "src/features/dashboard/DashboardScreen.tsx",
  "src/services/demoBalanceService.ts",
  "src/store",
];

for (const path of removedPaths) {
  assert.equal(existsSync(join(root, path)), false, `Legacy demo path still exists: ${path}`);
}

function walk(directory) {
  const output = [];
  for (const entry of readdirSync(directory)) {
    const absolute = join(directory, entry);
    if (statSync(absolute).isDirectory()) output.push(...walk(absolute));
    else output.push(absolute);
  }
  return output;
}

const sourceFiles = walk(join(root, "src")).filter((path) => /\.(tsx?|jsx?)$/.test(path));
const forbidden = /demoBalance|DemoDashboard|demo-balance-simulator|startDemoBalanceSimulation|formatDemoTime|SIMULASI DEMO/;
for (const path of sourceFiles) {
  const content = readFileSync(path, "utf8");
  assert.equal(forbidden.test(content), false, `Legacy demo reference found in ${relative(root, path)}`);
}

const css = read("src/styles/globals.css");
assert.equal(/\.demo-/.test(css), false, "Demo-only CSS selector remains");
assert.match(css, /width: min\(100vw, 430px\)/);
assert.match(css, /@media screen and \(max-device-width: 480px\)/);
assert.doesNotMatch(css, /@media[^\{]*min-width/);
assert.match(read("src/features/admin/AdminConsoleScreen.tsx"), /pending-review-tag/);
assert.doesNotMatch(read("src/features/admin/AdminConsoleScreen.tsx"), /demo-tag/);

const metadata = read("src/app/layout.tsx");
const pagesApp = read("src/pages/_app.tsx");
const navbar = read("src/components/Navbar.jsx");
const landing = read("src/pages/index.jsx");
const authForm = read("src/features/auth/AuthForm.tsx");
assert.match(metadata, /title: "TUGAS UJIAN \| AMD Quantum"/);
assert.match(metadata, /className="mobile-viewport"/);
assert.match(pagesApp, /className="mobile-viewport"/);
assert.match(pagesApp, /application-name" content="TUGAS UJIAN"/);
assert.match(navbar, /TUGAS UJIAN/);
assert.match(landing, /TUGAS UJIAN · APLIKASI INVESTASI/);
assert.match(authForm, /assignment-tag.*TUGAS UJIAN/);

const packageJson = JSON.parse(read("package.json"));
assert.equal(packageJson.dependencies["@reduxjs/toolkit"], undefined);
assert.equal(packageJson.dependencies["react-redux"], undefined);
assert.ok(existsSync(join(root, "src/features/investments/InvestmentsScreen.tsx")));
assert.ok(existsSync(join(root, "src/app/api/investments/products/route.ts")));
assert.ok(existsSync(join(root, "src/app/api/payments/deposit/route.ts")));
assert.ok(existsSync(join(root, "src/app/api/payments/dipayuk/webhook/route.ts")));
assert.ok(existsSync(join(root, "src/lib/server/google-oauth.ts")));
assert.ok(existsSync(join(root, "database/migrations/0011_investment_product_approval.sql")));
const investmentService = read("src/services/server/investmentService.ts");
assert.match(investmentService, /p\.approved_by IS NOT NULL/);
assert.match(investmentService, /p\.approved_at IS NOT NULL/);
assert.match(investmentService, /JOIN LATERAL/);
assert.match(investmentService, /status = 'published'/);
assert.doesNotMatch(investmentService, /getUpcomingProducts/);
assert.doesNotMatch(read("src/app/api/investments/products/route.ts"), /upcomingProducts/);
assert.doesNotMatch(read("src/features/investments/InvestmentsScreen.tsx"), /upcomingProducts/);

console.log("Architecture contracts passed: exam label, investment app retained, demo modules removed, shared mobile viewport preserved.");
