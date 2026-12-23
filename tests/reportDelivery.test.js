import test from "node:test";
import assert from "node:assert/strict";
import {reportDelivery} from "../src/services/reportDelivery.js";

async function simulate({done=false,stale=false,fail=false,storage=false,connected=true,fields={}}={}){
  const calls=[];
  const project={name:"Demo",ref:"COT-DEMO",client:"Demo",workflow:{name:"Web",phases:[
    {name:"SEO",weight:100,tasks:[{name:"Test",done}],notes:"privado"}
  ]}};
  const pool={connect:async()=>({release(){},async query(sql,args){
    calls.push(sql.split(" ")[0]);
    if(sql.startsWith("SELECT"))return {rows:stale?[]:[project]};
    if(sql.startsWith("UPDATE")){
      if(storage)throw Error();
      return {rows:[{revision:2,events:[args[3]]}]};
    }
  }})};
  let message;
  const provider={connection:async()=>connected,sender:()=>"sender@example.com",
    async sendGmail(token,m){message=m;if(fail)throw Error()}};
  const res={code:200,status(n){this.code=n;return this},json(data){this.data=data}};
  await reportDelivery(pool,provider)({user:{id:"user"},params:{id:"project"},body:{
    email:"demo@example.com",subject:"Informe",body:"Hola <Demo>",theme:"dark",revision:1,...fields
  }},res);
  return {calls,message,res};
}
for(const done of [false,true])test("Entrega simulada "+(done?"final":"parcial"),async()=>{
  const {calls,message,res}=await simulate({done});
  const kind=done?"Informe final":"Informe parcial";
  assert.equal(res.data.events[0].kind,kind);
  assert.equal(res.data.events[0].email,message.to);
  assert.ok(message.html.includes(kind+" · Informe-COT-DEMO.pdf"));
  assert.ok(message.html.includes("&lt;Demo&gt;"));
  assert.equal(message.attachments.at(-1).filename,"Informe-COT-DEMO.pdf");
  assert.ok(message.attachments.at(-1).content.includes(kind));
  assert.deepEqual(calls,["BEGIN","SELECT","UPDATE","COMMIT"]);
});
test("Evita envíos con datos inválidos, sin Gmail o con versión antigua",async()=>{
  for(const input of [{fields:{subject:"X\nCC: otro"}},{fields:{email:"a@b.cl,b@c.cl"}},{connected:false},{stale:true}]){
    const {message,res}=await simulate(input);
    assert.ok(res.code>=400);
    assert.equal(message,undefined);
  }
});
test("Distingue errores de Gmail y del registro posterior",async()=>{
  const failed=await simulate({fail:true});
  assert.equal(failed.res.code,502);
  assert.deepEqual(failed.calls,["BEGIN","SELECT","ROLLBACK"]);
  assert.deepEqual((await simulate({storage:true})).res.data,{sent:true,saved:false});
});
