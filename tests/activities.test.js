import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFile} from "node:fs/promises";

test("Actividades en PostgreSQL aisladas por usuario y versión",{skip:!process.env.TEST_ACTIVITIES},async()=>{
  const {default:db}=await import("../src/config/db.js");
  const {listActivities,saveActivity,activityNotices}=await import("../src/services/activities.js");
  const client=await db.connect();
  const query=db.query;
  try {
    await client.query("BEGIN");
    await client.query("CREATE TEMP TABLE users(id uuid PRIMARY KEY)");
    const sql=await readFile(new URL("../database/migrations/023_crm_activities.sql",import.meta.url),"utf8");
    await client.query(sql.replace("CREATE TABLE","CREATE TEMP TABLE"));
    db.query=client.query.bind(client);
    const a={id:randomUUID()},b={id:randomUUID()};
    await db.query("INSERT INTO users VALUES ($1),($2)",[a.id,b.id]);
    const res={set(){return this},json(data){this.value=data},sendStatus(status){this.value=status}};
    const body={id:randomUUID(),title:"Demo",type:"Llamada",date:"2025-01-01",time:"15:00",notice:"15"};
    await saveActivity({user:a,body:{...body,time:"24:00"}},res);
    assert.equal(res.value,400);
    await saveActivity({user:a,body},res);
    const saved=res.value;
    assert.ok(saved.version);
    await listActivities({user:{...a}},res);
    assert.deepEqual(res.value,[saved]);
    await listActivities({user:b},res);
    assert.deepEqual(res.value,[]);
    assert.equal((await activityNotices(a.id))[0].activityId,body.id);
    assert.equal((await activityNotices(b.id)).length,0);
    for(const [user,data] of [[a,body],[b,saved]]){
      await saveActivity({user,body:data},res);
      assert.equal(res.value,409);
    }
    await saveActivity({user:a,body:{...saved,done:true}},res);
    assert.notEqual(res.value.version,saved.version);
    assert.equal((await activityNotices(a.id)).length,0);
    await saveActivity({user:a,body:saved},res);
    assert.equal(res.value,409);
  } finally {
    db.query=query;
    await client.query("ROLLBACK");
    client.release();
    await db.end();
  }
});
