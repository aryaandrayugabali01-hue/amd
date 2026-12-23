import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {assertApplyTargetAllowed,loadMigrations,parseMigrationFilename,sha256,stripTransactionWrappers} from "../scripts/migrate.mjs";

test("migration file names and sequence are strict",async()=>{
  assert.deepEqual(parseMigrationFilename("0010_remove_demo_examples.sql"),{version:"0010",name:"remove_demo_examples"});
  assert.equal(parseMigrationFilename("migration.sql"),null);
  const all=await loadMigrations();
  assert.deepEqual(all.map(x=>x.version),Array.from({length:11},(_,i)=>String(i+1).padStart(4,"0")));
  for(const item of all) assert.equal(item.checksum,sha256(item.sql));
});
test("runner strips outer transaction only",()=>{
  assert.equal(stripTransactionWrappers("BEGIN;\nSELECT 1;\nCOMMIT;"),"SELECT 1;");
});
test("migration 0009 replaces withdrawal function without deleting records",async()=>{
  const sql=await readFile(join(process.cwd(),"database/migrations/0009_withdrawal_request_lock_order.sql"),"utf8");
  assert.match(sql,/CREATE OR REPLACE FUNCTION create_withdrawal_request/);
  assert.match(sql,/cash_movement_requests w[\s\S]*FOR UPDATE/);
  assert.match(sql,/wallet_available[\s\S]*FOR UPDATE/);
  assert.doesNotMatch(sql,/DROP TABLE|TRUNCATE|DELETE FROM/i);
});
test("migration 0010 removes only the three demo tables",async()=>{
  const sql=await readFile(join(process.cwd(),"database/migrations/0010_remove_demo_examples.sql"),"utf8");
  const dropped=[...sql.matchAll(/DROP TABLE IF EXISTS public\.([a-z_]+);/g)].map(m=>m[1]).sort();
  assert.deepEqual(dropped,["demo_investment_products","demo_investment_valuations","demo_investor_activity"]);
});
test("migration 0011 adds product approval metadata without dropping data",async()=>{
  const sql=await readFile(join(process.cwd(),"database/migrations/0011_investment_product_approval.sql"),"utf8");
  assert.match(sql,/ADD COLUMN IF NOT EXISTS approved_by/);
  assert.match(sql,/ADD COLUMN IF NOT EXISTS approved_at/);
  assert.match(sql,/status<>'open' OR \(approved_by IS NOT NULL AND approved_at IS NOT NULL\)/);
  assert.doesNotMatch(sql,/DROP TABLE|TRUNCATE|DELETE FROM/i);
});
test("production migrations require explicit backup confirmation",()=>{
  assert.throws(()=>assertApplyTargetAllowed("production",{}),/Production migration blocked/);
  assert.throws(()=>assertApplyTargetAllowed("production",{allowProduction:true}),/Production migration blocked/);
  assert.doesNotThrow(()=>assertApplyTargetAllowed("production",{allowProduction:true,backupConfirmed:true}));
  assert.throws(()=>assertApplyTargetAllowed(undefined,{}),/AMD_DATABASE_TARGET/);
});
