import db from "../config/db.js";
import { calculate } from "./quoteMath.js";

export async function archive(user, action, q, issuedAt=null) {
  const {ref,client,email,phone,days,currency,items,notes,proposal,percentages,payments,plan,costs} = q;
  const factor = currency === "UF" ? 100 : 1;
  const base = items.reduce((sum,i) => sum + Math.round(Math.round(i.rate*factor)*Math.round(i.qty*100)/100),0);
  const total = calculate(base,percentages,payments).total/factor;
  const snapshot = {ref,client,email,phone,days,currency,items,notes,proposal,percentages,payments,plan,costs};
  await db.query("INSERT INTO quote_history(user_id,action,total,snapshot,status,issued_at) VALUES ($1,$2,$3,$4,$5,$6)",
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
  const result = await db.query(`UPDATE quote_history h SET status=$3,rejection_reason=$4
    FROM quote_versions v WHERE h.id=v.id AND v.user_id=$1 AND v.id=$2 AND v.revision_rank=1`,
    [req.user.id,req.params.id,status,status==="rejected" ? reason.trim() || null : null]);
  res.sendStatus(result.rowCount ? 204 : 404);
}

export async function history(req,res) {
  const offset = Number(req.query.offset || 0);
  const status = String(req.query.status || "");
  if (!Number.isSafeInteger(offset) || offset<0 || (status && !states.includes(status))) return res.sendStatus(400);
  const search = String(req.query.search || "").trim().slice(0,100);
  const {rows} = await db.query(`WITH matches AS (
    SELECT id,created_at,action,total,snapshot,commercial_status AS status,rejection_reason,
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
