import test from "node:test";
import assert from "node:assert/strict";
import {costEntry} from "../src/services/projectCosts.js";
test("Calcula trabajo en el servidor y valida gastos",()=>{
  const day="2026-12-23";
  assert.equal(costEntry({kind:"time",minutes:90,rate:25000,day,amount:1}).amount,37500);
  const expense={day,kind:"expense",amount:10000,category:"Hosting"};
  assert.equal(costEntry(expense).amount,10000);
  for(const invalid of [{amount:-1},{amount:0.5},{category:""},{day:"2026-02-30"}])
    assert.equal(costEntry({...expense,...invalid}),null);
});
