import {listActivities,saveActivity} from "../services/activities.js";
import { notifications } from "../services/crmNotifications.js";
import { Router } from "express";
import db from "../config/db.js";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { adminMiddleware } from "../middleware/admin.middleware.js";

const stages = ["NEW","CONTACTED","MEETING","QUOTATION","WON","LOST"];
const router = Router();
router.use(authMiddleware,adminMiddleware);
router.get("/activities",listActivities);
router.post("/activities",saveActivity);
router.get("/notifications",notifications);
router.get("/", async (req,res)=>{
  const [profiles,leads,quotes,bookings] = await Promise.all([
    db.query("SELECT email,details,updated_at FROM crm_profiles WHERE user_id=$1",[req.user.id]),
    db.query(`SELECT lower(trim(email)) email,name,company,phone,service_type AS service,
      status,message,created_at FROM leads ORDER BY created_at DESC`),
    db.query(`SELECT lower(trim(snapshot->>'email')) email,snapshot->>'client' AS name,
      snapshot->>'phone' phone,snapshot->>'ref' ref,snapshot->>'currency' currency,
      snapshot->'items'->0->>'name' AS service, to_char(deadline,'DD/MM/YYYY') AS deadline,
      total,action,commercial_status AS status,created_at FROM quote_versions
      WHERE user_id=$1 AND revision_rank=1 AND trim(snapshot->>'email')<>''
      ORDER BY created_at DESC`,[req.user.id]),
    db.query(`SELECT lower(trim(client_email)) AS email,client_name AS name,
      company_name AS company,client_phone AS phone,coalesce(confirmed_at,created_at) AS confirmed,
      to_char(booking_date+start_time,'DD/MM/YYYY HH24:MI') AS schedule
      FROM bookings WHERE status='CONFIRMED'
        AND booking_date+end_time >= (now() AT TIME ZONE 'America/Santiago')
      ORDER BY booking_date,start_time`)
  ]);
  const contacts = new Map();
  function get(email,date) {
    if (!contacts.has(email)) contacts.set(email,{email,requests:[],quotes:[],updated:date});
    const row = contacts.get(email);
    if (date>row.updated) row.updated=date;
    return row;
  }
  for (const lead of leads.rows) {
    const row = get(lead.email,lead.created_at);
    if (!row.requests.length) Object.assign(row,{name:lead.name,company:lead.company,phone:lead.phone,
      service:lead.service,status:lead.status,source:"Portafolio"});
    row.requests.push({date:lead.created_at,service:lead.service,message:lead.message});
  }
  for (const q of quotes.rows) {
    const row = get(q.email,q.created_at);
    row.name ||= q.name;
    row.phone ||= q.phone;
    row.source ||= "Cotización";
    if (q.status==="accepted") row.status="WON";
    else if (row.status!=="WON" && (q.action==="sent" || ["sent","expired"].includes(q.status))) row.status="QUOTATION";
    row.status ||= "NEW";
    row.quotes.push(q);
  }
  const overrides = new Map();
  for (const profile of profiles.rows) {
    const row=get(profile.email,profile.updated_at);
    Object.assign(row,profile.details);
    overrides.set(profile.email,profile.updated_at);
  }
  for (const booking of bookings.rows) {
    const row=get(booking.email,booking.confirmed);
    row.name ||= booking.name;
    row.phone ||= booking.phone;
    row.company ||= booking.company;
    row.source ||= "Reserva";
    row.meeting ||= booking.schedule;
    if (["WON","LOST"].includes(row.status)) continue;
    const lastStage=overrides.get(row.email) || row.quotes.find(q=>q.status!=="draft")?.created_at;
    if (!lastStage || booking.confirmed>lastStage) row.status="MEETING";
  }
  for (const [email,row] of contacts) {
    if (!row.name) { contacts.delete(email); continue; }
    row.expired=row.quotes.filter(q=>q.status==="expired").length;
  }
  res.set("Cache-Control","no-store").json([...contacts.values()].sort((a,b)=>b.updated-a.updated));
});

router.patch("/stage",async(req,res)=>{
  const {email,status}=req.body || {};
  if (typeof email!=="string" || !email || !stages.includes(status)) return res.sendStatus(400);
  // Store only the override so future contact updates remain visible.
  const {rows}=await db.query(`INSERT INTO crm_profiles(user_id,email,details)
    SELECT $1::uuid,$2::text,jsonb_build_object('status',$3::text)
    WHERE EXISTS(SELECT FROM crm_profiles WHERE user_id=$1 AND email=$2)
       OR EXISTS(SELECT FROM leads WHERE lower(trim(email))=$2)
       OR EXISTS(SELECT FROM bookings WHERE lower(trim(client_email))=$2 AND status='CONFIRMED')
       OR EXISTS(SELECT FROM quote_versions WHERE user_id=$1 AND revision_rank=1
         AND lower(trim(snapshot->>'email'))=$2)
    ON CONFLICT(user_id,email) DO UPDATE
      SET details=crm_profiles.details || excluded.details,updated_at=now()
    RETURNING updated_at AS updated`,[req.user.id,email,status]);
  if (!rows.length) return res.sendStatus(404);
  res.json(rows[0]);
});

router.post("/complete",async(req,res)=>{
  const {email,followup,followupTime="",task="",channel="",result=""}=req.body || {};
  if (![email,followup,followupTime,task,channel,result].every(v=>typeof v==="string") ||
      !followup || result.length>500) return res.sendStatus(400);
  const saved=await db.query(`UPDATE crm_profiles SET updated_at=now(),
    details=(details - 'followup' - 'followupTime' - 'task' - 'channel') ||
      jsonb_build_object('activities',jsonb_build_array(jsonb_build_object(
        'date',now(),'channel',details->>'channel','task',details->>'task',
        'result',$3::text,'scheduled',details->>'followup','hour',details->>'followupTime'
      )) || coalesce(details->'activities','[]'::jsonb))
    WHERE user_id=$1 AND email=$2 AND details->>'followup'=$4
      AND coalesce(details->>'followupTime','')=$5 AND coalesce(details->>'task','')=$6
      AND coalesce(details->>'channel','')=$7`,
    [req.user.id,email,result.trim(),followup,followupTime,task,channel]);
  res.sendStatus(saved.rowCount ? 204 : 409);
});

router.put("/",async(req,res)=>{
  const data=req.body || {};
  const details={};
  const limits={name:150,company:200,phone:50,rut:20,website:300,source:80,service:120,notes:4000,status:20,followup:10,followupTime:5,channel:20,task:240};
  for (const [key,max] of Object.entries(limits)) {
    const value=data[key] ?? "";
    if (typeof value!=="string" || value.length>max) return res.sendStatus(400);
    details[key]=value.trim();
  }
  const email=typeof data.email==="string" ? data.email.trim().toLowerCase() : "";
  const date=details.followup;
  if (!date) Object.assign(details,{followupTime:"",channel:"",task:""});
  if (details.followupTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(details.followupTime)) return res.sendStatus(400);
  if (details.channel && !["Llamada","WhatsApp","Correo","Reunión","Otro"].includes(details.channel)) return res.sendStatus(400);
  if (!details.name || !details.source || email.length>255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !stages.includes(details.status) ||
      (date && (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0,10)!==date))) return res.sendStatus(400);
  if (details.website) {
    try { if (!["https:","http:"].includes(new URL(details.website).protocol)) return res.sendStatus(400); }
    catch { return res.sendStatus(400); }
  }
  const result=await db.query(`INSERT INTO crm_profiles(user_id,email,details) VALUES ($1,$2,$3)
    ON CONFLICT (user_id,email) DO UPDATE SET details=crm_profiles.details || excluded.details,updated_at=now()
    WHERE $4::boolean`,[req.user.id,email,details,data.edit===true]);
  res.sendStatus(result.rowCount ? 204 : 409);
});
export default router;
