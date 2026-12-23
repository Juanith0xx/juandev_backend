// Import only the mail settings for this project. Keep the local DB and callback.
import {execFileSync,spawn} from "node:child_process";
const project="3b39c5f3-4a2f-4f83-b1be-050bcafd61b0";
const settings=JSON.parse(execFileSync("railway",["variable","-p",project,"-e","production","-s","juandev_backend","--json"],{encoding:"utf8"}));
for(const key of ["GMAIL_FROM","GMAIL_CLIENT_ID","GMAIL_CLIENT_SECRET","GMAIL_TOKEN_KEY"]){
  if(!settings[key])throw new Error("Falta "+key+" en Railway");
  process.env[key]=settings[key];
}
if(process.argv.includes("--check")){
  const gmail=await import("../src/services/gmail.js");
  const db=(await import("../src/config/db.js")).default;
  const {decryptToken}=await import("../src/utils/tokenEncryption.js");
  try{
    const {rows}=await db.query("SELECT user_id FROM gmail_connections WHERE sender=$1 AND encrypted_token IS NOT NULL",[gmail.sender()]);
    if(!gmail.ready()||!rows.length)throw new Error("Gmail no configurado");
    for(const row of rows){
      const token=await gmail.connection(row.user_id);
      if(!decryptToken(token,process.env.GMAIL_TOKEN_KEY))throw new Error("Revisa la conexión");
    }
    console.log("Configuración y conexión guardada verificadas");
  }finally{await db.end()}
}else{
  const child=spawn(process.execPath,["--env-file=.env","--watch","server.js"],{stdio:"inherit"});
  for(const signal of ["SIGTERM","SIGINT"])process.once(signal,()=>child.kill(signal));
  child.on("exit",code=>{process.exitCode=code??0});
}
