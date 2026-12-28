import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";

test("Eliminar una referencia protege proyectos, otras cuentas y versiones nuevas",{skip:!process.env.TEST_QUOTES},async()=>{
  const {default:db}=await import("../src/config/db.js");
  const {deleteQuote,history}=await import("../src/services/quoteHistory.js");
  const client=await db.connect();
  const query=db.query;
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL search_path TO pg_temp");
    await client.query(`CREATE TEMP TABLE quote_history (LIKE public.quote_history INCLUDING DEFAULTS);
      CREATE TEMP TABLE commercial_projects(id uuid,user_id uuid,ref text);
      CREATE TEMP VIEW quote_versions AS SELECT *,current_date AS deadline, status AS commercial_status,
      row_number() OVER(PARTITION BY user_id,snapshot->>'ref' ORDER BY created_at DESC) AS revision_rank FROM quote_history`);
    db.query=client.query.bind(client);
    const user={id:randomUUID()}, other=randomUUID(), id=randomUUID();
    await db.query(`INSERT INTO quote_history(user_id,id,action,total,snapshot,created_at)
      VALUES ($1,$2,'saved',100,'{"ref":"DEMO"}',now()),
      ($1,gen_random_uuid(),'pdf',100,'{"ref":"DEMO"}',now()-interval '1 day'),
      ($3,gen_random_uuid(),'pdf',100,'{"ref":"DEMO"}',now())`,[user.id,id,other]);
    const res={set(){return this},status(n){this.code=n;return this},json(data){this.data=data},sendStatus(n){this.code=n}};
    await history({user,query:{}},res);
    assert.equal(res.data.rows[0].versions,2);
    const req={user,params:{id},body:{ref:"DEMO",versions:1}};
    await deleteQuote(req,res);
    assert.equal(res.code,409);
    req.body.versions=2;
    await db.query("INSERT INTO commercial_projects VALUES(gen_random_uuid(),$1,'DEMO')",[user.id]);
    await deleteQuote(req,res);
    assert.equal(res.code,409);
    await db.query("TRUNCATE pg_temp.commercial_projects");
    await deleteQuote(req,res);
    assert.equal(res.code,204);
    assert.deepEqual((await db.query("SELECT user_id FROM pg_temp.quote_history")).rows,[{user_id:other}]);
  } finally {
    db.query=query;
    await client.query("ROLLBACK");
    client.release();
    await db.end();
  }
});
