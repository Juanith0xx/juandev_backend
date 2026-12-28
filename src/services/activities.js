import db from "../config/db.js";

const uuid = value => typeof value==="string" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const text = (v,n) => typeof v==="string" && v.length<=n && !v.includes("\0");

export function parseActivity(input={}) {
  const {title,type,date,time,email="",ref="",notice="",done=false}=input || {};
  if (!text(title,120) || !title.trim() || !["Reunión","Llamada","Recordatorio"].includes(type) ||
      !text(date,10) || !/^[1-9]\d{3}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0,10)!==date || !text(time,5) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
      !text(email,255) || !text(ref,150) || !["","0","15","60"].includes(notice) || typeof done!=="boolean") return null;
  return {title:title.trim(),type,date,time,email,ref,notice,done};
}

export async function listActivities(req,res) {
  const {rows}=await db.query("SELECT id,version,details FROM crm_activities WHERE user_id=$1 ORDER BY updated_at DESC",[req.user.id]);
  res.set("Cache-Control","no-store").json(rows.map(({id,version,details})=>({...details,id,version})));
}

export async function saveActivity(req,res) {
  const details=parseActivity(req.body);
  const {id,version}=req.body || {};
  if(!details || !uuid(id) || (version!==undefined && !uuid(version))) return res.sendStatus(400);
  const args=[req.user.id,id,details];
  const {rows}=version
    ? await db.query(`UPDATE crm_activities SET details=$3,version=gen_random_uuid(),updated_at=now()
        WHERE user_id=$1 AND id=$2 AND version=$4 RETURNING version`,[...args,version])
    : await db.query(`INSERT INTO crm_activities(user_id,id,details) VALUES ($1,$2,$3)
        ON CONFLICT DO NOTHING RETURNING version`,args);
  if (!rows.length) return res.sendStatus(409);
  res.json({...details,id,version:rows[0].version});
}

export async function activityNotices(userId) {
  const {rows}=await db.query(`
    SELECT 'activity:'||id||':'||version AS id,id AS "activityId",'activity' AS kind,
      details->>'type' AS channel,details->>'title' AS name,
      to_char(due,'DD/MM/YYYY') AS date,details->>'time' AS hour,due::date<local_now::date AS overdue
    FROM crm_activities
    CROSS JOIN LATERAL (SELECT ((details->>'date')||' '||(details->>'time'))::timestamp AS due,
      now() AT TIME ZONE 'America/Santiago' AS local_now) clock
    WHERE user_id=$1 AND details->>'done'='false'
      AND due - nullif(details->>'notice','')::int * interval '1 minute' <= local_now
    ORDER BY due`,[userId]);
  return rows;
}
