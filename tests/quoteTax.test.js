import test from "node:test";
import assert from "node:assert/strict";
import {validTax,taxSummary} from "../src/services/quoteTax.js";
import {calculate} from "../src/services/quoteMath.js";
const split=calculate(3800000,[],[{name:"Inicio",percent:50},{name:"Publicación",percent:50}]);
const fees={kind:"fees",mode:"net",years:[2026,2027]};
test("Dos años de retención conservan el líquido",()=>{
  const b=taxSummary(split,fees);
  assert.deepEqual(b.parts.map(p=>p.net),[1900000,1900000]);
  assert.equal(b.gross,4503793);
  assert.equal(b.charge,703793);
  assert.equal(taxSummary(split,{...fees,years:[2027,2027]}).gross,4523810);
});
test("Honorarios brutos, facturas y cotizaciones anteriores",()=>{
  assert.equal(taxSummary(calculate(100000),{...fees,mode:"gross",years:[2026]}).net,84750);
  assert.equal(taxSummary(split,{kind:"iva"}).gross,4522000);
  assert.equal(taxSummary(split,{kind:"exempt"}).gross,3800000);
  assert.equal(taxSummary(split),null);
});
test("Rechaza años sin tasa, UF y calendarios incompletos",()=>{
  assert.ok(validTax(fees,"CLP",2));
  assert.ok(!validTax(fees,"UF",2));
  assert.ok(!validTax(fees,"CLP",3));
  assert.ok(!validTax({...fees,years:[2030]},"CLP",1));
});
