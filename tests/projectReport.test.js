import test from "node:test";
import assert from "node:assert/strict";
import {projectReport} from "../src/services/projectReport.js";
import {parseWorkflow} from "../src/services/projectWorkflow.js";

test("Informes parciales y finales con paginación y datos privados excluidos",async()=>{
  for(const done of [false,true]){
    const plan={name:"Auditoría",phases:[{name:"SEO",weight:100,notes:"SECRET",tasks:[{name:"Verificar",done}],
      findings:done?[{title:"Enlaces",description:"texto ".repeat(245),priority:"Media",recommendation:"revisar ".repeat(180)}]:[]}]};
    const pdf=await projectReport({name:"Prueba",client:"Demo",ref:"COT-DEMO",...parseWorkflow(plan)});
    assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
    assert.ok(pdf.includes(done?"Informe final":"Informe parcial"));
    assert.ok(!pdf.includes("SECRET"));
  }
});
