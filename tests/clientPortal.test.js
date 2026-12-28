import test from "node:test";
import assert from "node:assert/strict";
import {clientView} from "../src/services/clientPortal.js";

test("El portal separa información pública e interna y oculta informes modificados",()=>{
  const p={name:"Demo",costs:["private"],access:{report:true,digest:"private"},current:false,
    workflow:{phases:[{name:"SEO",notes:"private",tasks:[{done:true,name:"private"}],deliverable:"Informe",findings:["private"]}]},
    events:[{action:"payment",amount:2,note:"private"},{action:"cost",amount:999},{action:"report",email:"private"}]};
  const view=clientView(p);
  assert.equal(JSON.stringify(view).includes("private"),false);
  assert.equal(view.payments.length,1);
  assert.equal(view.phases[0].completed,1);
  assert.equal(view.report,false);
  assert.equal(clientView({...p,current:true}).report,true);
  assert.equal(clientView({...p,current:true,access:{report:false}}).report,false);
});

import {invitePortal} from "../src/services/clientPortal.js";
test("La invitación usa el enlace autorizado y excluye el PDF",async t=>{
  const original=process.env.FRONTEND_URL;
  t.after(()=>{if(original===undefined)delete process.env.FRONTEND_URL;else process.env.FRONTEND_URL=original});
  process.env.FRONTEND_URL="https://example.com,http://localhost:5173";
  let sent=0,mail;
  const invite=invitePortal({query:async()=>({rows:[{ref:"COT-DEMO"}]})},{
    connection:async()=>true,sender:()=>"demo@example.com",sendGmail:async(_,m)=>{sent++;mail=m}
  });
  const req={params:{id:"11111111-1111-1111-1111-111111111111"},user:{id:"test"},
    body:{subject:"Portal",body:"Hola",email:"test@example.com",token:"a".repeat(64)}};
  const res={status(n){this.code=n;return this},json(data){this.data=data}};
  for(const origin of ["https://other.example.com","http://localhost:5173"]){
    req.body.origin=origin;
    await invite(req,res);
    assert.equal(res.code,400);
  }
  assert.equal(sent,0);
  req.body.origin="https://example.com";
  await invite(req,res);
  assert.equal(sent,1);
  assert.ok(mail.html.includes("/portal/"+req.params.id+"#"+req.body.token));
  assert.equal(mail.attachments.some(a=>a.contentType==="application/pdf"),false);
});
