import {createHash,randomBytes} from "node:crypto";
import {parseWorkflow} from "./projectWorkflow.js";
import {projectReport} from "./projectReport.js";

import {quoteMail} from "./quoteMail.js";

const environment=process.env.NODE_ENV==="production"?"production":"local";
export const portalFilter=environment==="production"?'(@.action == "portal" && @.environment == "production")':'(@.action == "portal" && (!exists(@.environment) || @.environment == "local"))';
const digest=value=>createHash("sha256").update(value).digest("hex");
const validId=id=>/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);

export function clientView(p){
  const phases=(p.workflow?.phases||[]).map(phase=>({
    name:phase.name,deadline:phase.deadline,deliverable:phase.deliverable,
    count:phase.tasks.length,completed:phase.tasks.filter(t=>t.done).length
  }));
  return {name:p.name,ref:p.ref,client:p.client,deadline:p.deadline,stage:p.stage,progress:p.progress,
    total:p.total,paid:p.paid,currency:p.currency,balance:p.balance,phases,
    payments:p.events.filter(e=>e.action==="payment").map(({at,amount})=>({at,amount})),
    report:p.access.report && p.current,expires:p.access.expires};
}

export function managePortal(db){
  return async(req,res)=>{
    const {revision,mode,report}=req.body||{};
    if(!validId(req.params.id)||!Number.isSafeInteger(revision)||!["create","revoke"].includes(mode))
      return res.sendStatus(400);
    const token=mode==="create"?randomBytes(32).toString("hex"):null;
    const event={action:"portal",environment,mode,report:!!token&&report===true,
      digest:token?digest(token):null,expires:token?new Date(Date.now()+30*86400000).toISOString():null};
    const {rows:[updated]}=await db.query(`UPDATE commercial_projects SET revision=revision+1,
      events=jsonb_build_array($4::jsonb || jsonb_build_object('at',now())) || events
      WHERE id=$1 AND user_id=$2 AND revision=$3 AND (NOT $5 OR workflow IS NOT NULL)
      RETURNING revision,events`,[req.params.id,req.user.id,revision,event,event.report]);
    if(!updated)return res.status(409).json({message:"Recarga la ficha y comprueba el plan guardado."});
    res.set("Cache-Control","no-store").json({...updated,token});
  };
}

export function readPortal(db){
  return async(req,res)=>{
    res.set("Cache-Control","private, no-store");
    const token=req.get("X-Portal-Token")||"";
    if(!validId(req.params.id)||!/^\w{64}$/.test(token))return res.sendStatus(404);
    const {rows:[p]}=await db.query(`SELECT p.name,p.ref,p.stage,p.progress,p.workflow,p.events,
      to_char(p.deadline,'YYYY-MM-DD') AS deadline,q.snapshot->>'client' AS client,
      q.snapshot->>'currency' AS currency,q.total,p.paid,q.total-p.paid AS balance,a.access,
      jsonb_path_query_first(p.events,'$[*] ? (@.action == "workflow" || @.action == "update" || ${portalFilter})')->>'action'='portal' AS current
      FROM commercial_projects p JOIN quote_history q ON q.id=p.quote_id AND q.user_id=p.user_id
      CROSS JOIN LATERAL (SELECT jsonb_path_query_first(p.events,'$[*] ? (${portalFilter})') AS access) a
      WHERE p.id=$1 AND a.access->>'digest'=$2 AND (a.access->>'expires')::timestamptz>now()`,
      [req.params.id,digest(token)]);
    if(!p)return res.sendStatus(404);
    const view=clientView(p);
    async function track(metric){
      // Keep counters on the grant itself, without invalidating open editors.
      await db.query(`UPDATE commercial_projects p SET events=(
        SELECT jsonb_agg(CASE WHEN e->>'digest'=$2 THEN e || jsonb_build_object(
          $3::text,coalesce((e->>$3::text)::int,0)+1,
          'last_'||$3::text,clock_timestamp()) ELSE e END ORDER BY idx)
        FROM jsonb_array_elements(p.events) WITH ORDINALITY item(e,idx))
        WHERE id=$1 AND jsonb_path_query_first(events,'$[*] ? (${portalFilter})')->>'digest'=$2`,
        [req.params.id,digest(token),metric]);
    }
    if(req.query.pdf!=="1"){
      await track("visits");
      return res.json(view);
    }
    const parsed=view.report&&parseWorkflow(p.workflow);
    if(!parsed)return res.sendStatus(404);
    const pdf=await projectReport({...view,...parsed},new Date(p.access.at));
    await track("downloads");
    res.type("application/pdf").send(pdf);
  };
}

export function invitePortal(db,gmail){
  return async(req,res)=>{
    const {email,body,subject,token,theme,origin}=req.body||{};
    if(!validId(req.params.id)||typeof token!=="string"||!/^([a-f0-9]{64})$/.test(token)||
      typeof email!=="string"||email.length>100||!/^[-\w.+%]+@[\w.-]+\.[a-z]{2,}$/i.test(email)||
      typeof subject!=="string"||!subject.trim()||subject.length>150||/[\r\n]/.test(subject)||
      typeof body!=="string"||!body.trim()||body.length>4000)return res.sendStatus(400);
    const origins=(process.env.FRONTEND_URL||"").split(",").map(s=>s.trim().replace(/\/$/,""));
    if(typeof origin!=="string"||!origins.includes(origin)||!/^https:\/\/[\w.-]+$/.test(origin))
      return res.status(400).json({message:"Usa el portal publicado para compartir el enlace."});
    const params=[req.params.id,req.user.id,digest(token)];
    const {rows:[p]}=await db.query(`SELECT ref FROM commercial_projects
      WHERE id=$1 AND user_id=$2 AND
      jsonb_path_query_first(events,'$[*] ? (${portalFilter})')->>'digest'=$3 AND
      (jsonb_path_query_first(events,'$[*] ? (${portalFilter})')->>'expires')::timestamptz>now()`,params);
    if(!p)return res.status(409).json({message:"El enlace dejó de estar vigente. Actualiza la ficha."});
    const auth=await gmail.connection(req.user.id);
    if(!auth||!gmail.sender())return res.status(503).json({message:"Conecta Gmail en Cotizaciones."});
    const url=origin+"/portal/"+req.params.id+"#"+token;
    const mail=quoteMail({ref:p.ref,subject,body,theme},"Portal del cliente",url);
    try{
      await gmail.sendGmail(auth,{from:{name:"Juan Estay",address:gmail.sender()},to:email,...mail});
    }catch{
      return res.status(502).json({message:"Revisa Enviados en Gmail antes de reintentar. No se pudo confirmar la entrega."});
    }
    try{
      const {rows:[updated]}=await db.query(`UPDATE commercial_projects SET
        events=jsonb_build_array(jsonb_build_object('action','invitation','at',now(),'email',$3::text)) || events
        WHERE id=$1 AND user_id=$2 RETURNING events,revision`,[req.params.id,req.user.id,email]);
      res.json({sent:true,saved:!!updated,...updated});
    }catch{res.json({sent:true,saved:false})}
  };
}
