import {activityNotices} from "./activities.js";
import db from "../config/db.js";

export async function notifications(req,res) {
  const {rows}=await db.query(`
    WITH clock AS (SELECT now() AT TIME ZONE 'America/Santiago' AS local_now),
    alerts AS (
      SELECT 'quote:'||id AS id,'quote' AS kind,snapshot->>'client' AS name,
        snapshot->>'ref' AS ref,lower(trim(snapshot->>'email')) AS email,deadline AS due,NULL::text AS hour,
        NULL::text AS channel,NULL::text AS task
      FROM quote_versions
      WHERE user_id=$1 AND revision_rank=1 AND commercial_status='expired'
      UNION ALL
      SELECT 'followup:'||md5(email||':'||(details->>'followup')||':'||coalesce(details->>'followupTime','')||':'||coalesce(details->>'task','')||':'||coalesce(details->>'channel','')),'followup',
        details->>'name',NULL,email,NULLIF(details->>'followup','')::date,NULLIF(details->>'followupTime',''),
        details->>'channel',details->>'task'
      FROM crm_profiles,clock
      WHERE user_id=$1 AND NULLIF(details->>'followup','')::date + coalesce(NULLIF(details->>'followupTime','')::time,time '00:00')<=local_now
      UNION ALL
      SELECT 'meeting:'||id||':'||booking_date||':'||start_time,'meeting',client_name,
        NULL,lower(trim(client_email)),booking_date,to_char(start_time,'HH24:MI'),'Reunión',NULL
      FROM bookings,clock WHERE status='CONFIRMED'
        AND booking_date+end_time>local_now AND booking_date<=local_now::date+1
      UNION ALL
      SELECT 'delivery:'||p.id||':'||p.deadline,'delivery',p.name,p.ref,
        lower(trim(q.snapshot->>'email')),p.deadline,NULL,NULL,NULL
      FROM commercial_projects p JOIN quote_history q ON p.quote_id=q.id AND p.user_id=q.user_id
      CROSS JOIN clock WHERE p.user_id=$1 AND p.stage NOT IN ('done','cancelled')
        AND p.deadline<=local_now::date+3
    )
    SELECT a.id,kind,name,ref,a.email,channel,task,p.details->>'status' AS stage,to_char(due,'DD/MM/YYYY') AS date,hour,
      due<local_now::date AS overdue FROM alerts a CROSS JOIN clock
    LEFT JOIN crm_profiles p ON p.user_id=$1 AND p.email=a.email
    ORDER BY CASE kind WHEN 'followup' THEN 1 WHEN 'meeting' THEN 2 ELSE 3 END,
      CASE WHEN kind='meeting' THEN due END,hour,due DESC,id
  `,[req.user.id]);
  res.set("Cache-Control","no-store").json([...(await activityNotices(req.user.id)),...rows]);
}
