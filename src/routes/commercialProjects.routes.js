import {portalFilter,invitePortal,managePortal} from "../services/clientPortal.js";
import {costEntry} from "../services/projectCosts.js";
import * as gmail from "../services/gmail.js";
import {reportDelivery} from "../services/reportDelivery.js";
import {projectReport} from "../services/projectReport.js";
import {parseWorkflow} from "../services/projectWorkflow.js";
import {Router,json} from "express";
import db from "../config/db.js";
import {authMiddleware} from "../middleware/auth.middleware.js";
import {adminMiddleware} from "../middleware/admin.middleware.js";

const router=Router();
router.use(authMiddleware,adminMiddleware);
router.use(json({limit:"6mb"}));
const uuid=value=>typeof value==="string" && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
const date=value=>value==="" || (typeof value==="string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value);

router.get("/",async(req,res)=>{
  const {rows}=await db.query(`SELECT p.id,p.name,p.ref,p.stage,p.progress,${req.query?.summary==="1"?"NULL":"p.workflow"} AS workflow,p.events,p.revision,
    to_char(p.starts,'YYYY-MM-DD') AS starts,to_char(p.deadline,'YYYY-MM-DD') AS deadline,
    q.snapshot->>'client' AS client,q.snapshot->>'email' AS email,q.snapshot->>'currency' AS currency,
    q.snapshot->'breakdown' AS breakdown,q.snapshot->'costs' AS costs,q.snapshot->'payments' AS plan,q.total,p.paid,q.total-p.paid AS balance
    FROM commercial_projects p JOIN quote_history q ON q.id=p.quote_id AND q.user_id=p.user_id
    WHERE p.user_id=$1 AND ($2::text IS NULL OR p.ref=$2) ORDER BY p.updated_at DESC`,[req.user.id,typeof req.query?.ref==="string"?req.query.ref:null]);
  res.set("Cache-Control","no-store").json(rows);
});

router.get("/templates",async(req,res)=>{
  const {rows}=await db.query("SELECT id,name,phases FROM project_workflow_templates WHERE user_id=$1 ORDER BY name",[req.user.id]);
  res.set("Cache-Control","no-store").json(rows);
});

router.post("/templates",async(req,res)=>{
  const parsed=parseWorkflow(req.body,true);
  if(!parsed)return res.status(400).json({message:"Revisa los nombres, tareas y porcentajes."});
  const {name,phases}=parsed.workflow;
  const {rows}=await db.query(`INSERT INTO project_workflow_templates(user_id,name,phases)
    VALUES ($1,$2,$3) ON CONFLICT(user_id,name) DO NOTHING RETURNING id,name,phases`,
    [req.user.id,name,JSON.stringify(phases)]);
  if(!rows.length)return res.status(409).json({message:"Ya tienes una plantilla con ese nombre. Elige otro."});
  res.status(201).json(rows[0]);
});

router.post("/",async(req,res)=>{
  const {quoteId}=req.body||{};
  if(!uuid(quoteId))return res.sendStatus(400);
  const {rows}=await db.query(`INSERT INTO commercial_projects(user_id,quote_id,ref,name,events)
    SELECT user_id,id,snapshot->>'ref',snapshot->'items'->0->>'name',
      jsonb_build_array(jsonb_build_object('action','created','at',now()))
    FROM quote_versions WHERE user_id=$1 AND id=$2 AND revision_rank=1 AND status='accepted'
    ON CONFLICT(user_id,ref) DO NOTHING RETURNING id`,[req.user.id,quoteId]);
  if(!rows.length)return res.status(409).json({message:"Revisa si ya existe el proyecto o si cambió la versión aceptada."});
  res.status(201).json(rows[0]);
});

// A revision guard prevents duplicate payments on retry and stale edits across tabs.
router.patch("/:id",async(req,res)=>{
  const {revision,action,name,starts,deadline,progress,stage,amount,note=""}=req.body||{};
  if(!uuid(req.params.id)||!Number.isSafeInteger(revision)||typeof note!=="string"||note.length>400)
    return res.sendStatus(400);
  const params=[req.user.id,req.params.id,revision];
  let result;
  if(action==="cost"||action==="voidCost"){
    const {target,phaseIndex}=req.body;
    const entry=action==="cost"?costEntry(req.body):uuid(target)?{action,target}:null;
    if(!entry || (phaseIndex!=null && (!Number.isInteger(phaseIndex)||phaseIndex<0||phaseIndex>=30)))
      return res.status(400).json({message:"Revisa la fecha, el monto y la etapa del registro."});
    result=await db.query(`UPDATE commercial_projects SET
      events=jsonb_build_array($4::jsonb || jsonb_build_object('at',now(),
        'phase',workflow->'phases'->($5::int)->>'name')) || events,
      revision=revision+1,updated_at=now()
      WHERE user_id=$1 AND id=$2 AND revision=$3 AND stage<>'cancelled'
        AND ($5::int IS NULL OR workflow->'phases'->($5::int)->>'name' IS NOT NULL)
        AND ($6::text IS NULL OR (
          events @> jsonb_build_array(jsonb_build_object('action','cost','id',$6::text))
          AND NOT events @> jsonb_build_array(jsonb_build_object('action','voidCost','target',$6::text))))
      RETURNING events,revision`,[...params,entry,action==="cost"?phaseIndex:null,action==="voidCost"?target:null]);
  }else if(action==="workflow"){
    const parsed=parseWorkflow(req.body.workflow);
    if(!parsed)return res.status(400).json({message:"Revisa los nombres, fechas, tareas y hallazgos. Las etapas deben sumar 100 %."});
    const {workflow,progress,completed,count}=parsed;
    const event={action,progress,completed,count,name:workflow.name};
    result=await db.query(`UPDATE commercial_projects SET workflow=$4,progress=$5,
      stage=CASE WHEN $5=100 THEN 'done' WHEN stage='done' OR (stage='pending' AND $7>0) THEN 'active' ELSE stage END,
      revision=revision+1,updated_at=now(),
      events=jsonb_build_array($6::jsonb || jsonb_build_object('at',now())) || events
      WHERE user_id=$1 AND id=$2 AND revision=$3 AND stage<>'cancelled'
      RETURNING workflow,progress,stage,events,revision`,
      [...params,workflow,progress,event,completed]);
  }else if(action==="payment"){
    if(typeof amount!=="string" || !/^\d{1,15}(\.\d{1,2})?$/.test(amount) || Number(amount)<=0)
      return res.status(400).json({message:"Ingresa un monto positivo válido."});
    result=await db.query(`UPDATE commercial_projects p SET paid=paid+$4::numeric,
        revision=revision+1,updated_at=now(),
        events=jsonb_build_array(jsonb_build_object('action','payment','amount',$4::numeric,
          'at',now(),'note',$5::text)) || events
      FROM quote_history q WHERE p.user_id=$1 AND p.id=$2 AND p.revision=$3
        AND q.id=p.quote_id AND q.user_id=p.user_id AND p.stage<>'cancelled'
        AND paid+$4::numeric<=q.total AND (q.snapshot->>'currency'='UF' OR trunc($4::numeric)=$4::numeric)
      RETURNING p.revision,p.events,p.paid,q.total-p.paid AS balance`,
      [...params,amount,note.trim()]);
  }else if(action==="update"){
    if(typeof name!=="string" || !name.trim() || name.length>140 || !date(starts) || !date(deadline)
      || (starts && deadline && starts>deadline) || !Number.isInteger(progress) || progress<0 || progress>100
      || !["pending","active","review","waiting","done","cancelled"].includes(stage))
      return res.status(400).json({message:"Revisa el nombre, las fechas y el avance."});
    const change={action,name:name.trim(),starts,deadline,stage,progress:stage==="done"?100:progress,note:note.trim()};
    result=await db.query(`UPDATE commercial_projects SET name=$4,starts=$5,deadline=$6,stage=$7,progress=$8,
        revision=revision+1,updated_at=now(),
        events=jsonb_build_array($9::jsonb || jsonb_build_object('at',now())) || events
      WHERE user_id=$1 AND id=$2 AND revision=$3
      AND (workflow IS NULL OR (progress=$8 AND ($7<>'done' OR progress=100)))
      RETURNING revision,events,name,stage,progress,to_char(starts,'YYYY-MM-DD') AS starts,
        to_char(deadline,'YYYY-MM-DD') AS deadline`,
      [...params,change.name,starts||null,deadline||null,stage,change.progress,change]);
  }else return res.sendStatus(400);
  if(!result.rowCount && action==="workflow")return res.status(409).json({message:"El proyecto fue modificado o cancelado. Actualiza la ficha antes de guardar el plan."});
  if(!result.rowCount)return res.status(409).json({message:"El cambio no se aplicó. Revisa el estado, el saldo o si hay una versión más reciente."});
  res.json(result.rows[0]);
});

router.get("/:id/report",async(req,res)=>{
  if(!uuid(req.params.id))return res.sendStatus(400);
  const {rows:[project]}=await db.query(`SELECT p.name,p.ref,p.workflow,p.revision,q.snapshot->>'client' AS client
    FROM commercial_projects p JOIN quote_history q ON q.id=p.quote_id AND q.user_id=p.user_id
    WHERE p.user_id=$1 AND p.id=$2`,[req.user.id,req.params.id]);
  if(!project)return res.sendStatus(404);
  if(String(project.revision)!==req.query.revision)return res.sendStatus(409);
  const parsed=parseWorkflow(project.workflow);
  if(!parsed)return res.sendStatus(422);
  const pdf=await projectReport({...project,...parsed});
  res.set({"Cache-Control":"private, no-store","Content-Disposition":"inline; filename=Informe.pdf"})
    .type("application/pdf").send(pdf);
});
router.post("/:id/report/email",(req,res,next)=>uuid(req.params.id)?next():res.sendStatus(400),reportDelivery(db,gmail));
router.post("/:id/portal",managePortal(db));
router.post("/:id/portal/email",invitePortal(db,gmail));
router.get("/:id/portal/stats",async(req,res)=>{
  if(!uuid(req.params.id))return res.sendStatus(400);
  const {rows:[row]}=await db.query(`SELECT jsonb_path_query_first(events,'$[*] ? (${portalFilter})') AS access
    FROM commercial_projects WHERE id=$1 AND user_id=$2`,[req.params.id,req.user.id]);
  if(!row)return res.sendStatus(404);
  res.set("Cache-Control","no-store").json(row.access);
});
export default router;
