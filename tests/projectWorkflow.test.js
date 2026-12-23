import test from "node:test";
import assert from "node:assert/strict";
import {parseWorkflow} from "../src/services/projectWorkflow.js";

const plan=()=>({name:"Auditoría",phases:[10,15,15,15,15,20,10].map((weight,i)=>({
  name:"Etapa "+(i+1),weight,notes:"Interno",starts:"2026-12-23",deliverable:"Informe",
  tasks:[{name:"Revisión",done:i<3},{name:"Validación",done:i<3}]
}))});

test("El avance depende de los pesos y se puede revertir",()=>{
  const p=plan();
  assert.equal(parseWorkflow(p).progress,40);
  p.phases[0].tasks[0].done=false;
  assert.equal(parseWorkflow(p).progress,35);
  for(const phase of p.phases)for(const t of phase.tasks)t.done=true;
  assert.equal(parseWorkflow(p).progress,100);
});

test("Una plantilla no arrastra datos del proyecto",()=>{
  const {workflow,progress}=parseWorkflow(plan(),true);
  assert.equal(progress,0);
  for(const phase of workflow.phases){
    assert.equal(phase.notes+phase.starts+phase.deadline+phase.deliverable,"");
    assert.equal(phase.tasks.length,2);
  }
});

test("Rechaza pesos, fechas y tareas inválidos",()=>{
  for(const invalid of [{weight:11},{deadline:"2026-01-01"},{starts:"2026-02-30"},{tasks:[]},{tasks:[{name:" ",done:true}]}]){
    const p=plan();
    Object.assign(p.phases[0],invalid);
    assert.equal(parseWorkflow(p),null);
  }
});

test("Conserva hallazgos sin alterar el avance ni copiarlos a plantillas",()=>{
  const p=plan();
  const item={title:"Contraste",priority:"Alta",description:"Texto tenue",recommendation:"Oscurecer texto",image:""};
  p.phases[0].findings=[item];
  const parsed=parseWorkflow(p);
  assert.equal(parsed.progress,40);
  assert.deepEqual(parsed.workflow.phases[0].findings,[item]);
  assert.deepEqual(parseWorkflow(p,true).workflow.phases[0].findings,[]);
  for(const bad of [{title:" "},{priority:"Otra"},{image:"data:image/svg+xml;base64,abc"},{description:"x".repeat(1501)}]){
    p.phases[0].findings=[{...item,...bad}];
    assert.equal(parseWorkflow(p),null);
  }
});
