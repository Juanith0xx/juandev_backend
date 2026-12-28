import {taxSummary} from "./quoteTax.js";
import db from "../config/db.js";
import { calculate } from "./quoteMath.js";

// Persist the quote and its stage in one statement, scoped to the same administrator.
const track = `, contact AS (
  SELECT user_id,lower(trim(snapshot->>'email')) AS email,stage FROM changed
), moved AS (
  INSERT INTO crm_profiles(user_id,email,details)
  SELECT user_id,email,jsonb_build_object('status',stage) FROM contact c
  WHERE email<>'' AND stage IS NOT NULL AND (
    stage='WON' OR NOT EXISTS (
      SELECT 1 FROM quote_versions q WHERE q.user_id=c.user_id AND q.revision_rank=1
        AND lower(trim(q.snapshot->>'email'))=c.email AND q.status='accepted'
    ) AND NOT EXISTS (SELECT 1 FROM leads l WHERE lower(trim(l.email))=c.email AND l.status='WON')
  )
  ON CONFLICT(user_id,email) DO UPDATE SET
    details=crm_profiles.details || excluded.details,updated_at=clock_timestamp()
  WHERE crm_profiles.details->>'status' IS DISTINCT FROM 'WON' OR excluded.details->>'status'='WON'
  RETURNING details->>'status' AS stage
)
SELECT (SELECT stage FROM moved) AS stage FROM changed`;

export async function archive(user, action, q, issuedAt=null) {
  const {ref,client,email,phone,days,currency,items,notes,proposal,percentages,payments,plan,costs} = q;
  const factor = currency === "UF" ? 100 : 1;
  const base = items.reduce((sum,i) => sum + Math.round(Math.round(i.rate*factor)*Math.round(i.qty*100)/100),0);
  const result = calculate(base,percentages,payments);
  const breakdown = taxSummary(result,q.tax);
  const total = breakdown ? breakdown.net : result.total/factor;
  const snapshot = {tax:q.tax,breakdown,ref,client,email,phone,days,currency,items,notes,proposal,percentages,payments,plan,costs};
  await db.query(`WITH changed AS (
    INSERT INTO quote_history(user_id,action,total,snapshot,status,issued_at) VALUES ($1,$2,$3,$4,$5,$6)
    RETURNING user_id,snapshot,CASE WHEN status='sent' THEN 'QUOTATION' END AS stage
  )`+track,
    [user,action,total,snapshot,action==="sent" ? "sent" : "draft",issuedAt]);
}

const states = ["draft","sent","accepted","rejected","expired"];
const isId = id => typeof id === "string" && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id);

export async function findVersion(user,id) {
  if (!isId(id)) return null;
  const {rows} = await db.query(`SELECT *, deadline < (now() AT TIME ZONE 'America/Santiago')::date AS outdated
    FROM quote_versions WHERE user_id=$1 AND id=$2`,[user,id]);
  return rows[0];
}

export async function changeStatus(req,res) {
  const {status,reason=""} = req.body || {};
  if (!isId(req.params.id) || !states.slice(0,4).includes(status) ||
      typeof reason !== "string" || reason.length>300) return res.sendStatus(400);
  const stage = status==="accepted" ? "WON" : status==="sent" ? "QUOTATION" :
    status==="rejected" && req.body.markLost===true ? "LOST" : null;
  const result = await db.query(`WITH changed AS (
    UPDATE quote_history h SET status=$3,rejection_reason=$4
    FROM quote_versions v WHERE h.id=v.id AND v.user_id=$1 AND v.id=$2 AND v.revision_rank=1
    RETURNING h.user_id,h.snapshot,$5::text AS stage
  )`+track,
    [req.user.id,req.params.id,status,status==="rejected" ? reason.trim() || null : null,stage]);
  if (!result.rowCount) return res.sendStatus(404);
  res.json(result.rows[0]);
}

export async function history(req,res) {
  const offset = Number(req.query.offset || 0);
  const status = String(req.query.status || "");
  if (!Number.isSafeInteger(offset) || offset<0 || (status && !states.includes(status))) return res.sendStatus(400);
  const search = String(req.query.search || "").trim().slice(0,100);
  const {rows} = await db.query(`WITH matches AS (
    SELECT id,created_at,action,total,snapshot,
      (SELECT count(*)::int FROM quote_history h WHERE h.user_id=$1 AND h.snapshot->>'ref'=quote_versions.snapshot->>'ref') AS versions,
      (SELECT p.id FROM commercial_projects p WHERE p.user_id=$1 AND p.ref=quote_versions.snapshot->>'ref') AS project_id,
      commercial_status AS status,rejection_reason,
      to_char(deadline,'DD/MM/YYYY') AS deadline,
      deadline < (now() AT TIME ZONE 'America/Santiago')::date AS outdated, revision_rank=1 AS current
    FROM quote_versions WHERE user_id=$1 AND strpos(lower(concat_ws(' ',snapshot->>'client',
      snapshot->>'email',snapshot->>'ref')),lower($2::text))>0
    )
    SELECT count(*) FILTER(WHERE current AND status='sent')::int AS pending,
      count(*) FILTER(WHERE current AND status='accepted')::int AS accepted,
      (SELECT json_agg(m) FROM (SELECT * FROM matches WHERE (current OR $4::boolean)
       AND ($5='' OR status=$5) ORDER BY created_at DESC,id DESC LIMIT 11 OFFSET $3) m) AS entries
    FROM matches`,[req.user.id,search,offset,req.query.versions==="true",status]);
  const {pending,accepted,entries=[]} = rows[0];
  res.set("Cache-Control","no-store").json({pending,accepted,rows:entries?.slice(0,10) || [],more:entries?.length>10});
}

export async function deleteQuote(req,res) {
  const {id}=req.params;
  const {ref,versions}=req.body || {};
  if (!isId(id) || typeof ref!=="string" || !ref || !Number.isSafeInteger(versions) || versions<1)
    return res.sendStatus(400);
  try {
    const result=await db.query(`
      DELETE FROM quote_history h
      WHERE h.user_id=$1 AND h.snapshot->>'ref'=$3
        AND EXISTS (SELECT 1 FROM quote_versions v WHERE v.user_id=$1 AND v.id=$2
          AND v.snapshot->>'ref'=$3 AND v.revision_rank=1)
        AND (SELECT count(*) FROM quote_history WHERE user_id=$1 AND snapshot->>'ref'=$3)=$4
        AND NOT EXISTS (SELECT 1 FROM commercial_projects WHERE user_id=$1 AND ref=$3)
    `,[req.user.id,id,ref,versions]);
    if(result.rowCount) return res.sendStatus(204);
  } catch(error) {
    if(error.code!=="23503") throw error;
  }
  return res.status(409).json({message:"La cotización cambió, ya no existe o tiene un proyecto asociado. Actualiza el historial."});
}
