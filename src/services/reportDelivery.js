import {quoteMail} from "./quoteMail.js";
import {parseWorkflow} from "./projectWorkflow.js";
import {projectReport} from "./projectReport.js";

export function reportDelivery(pool,provider){
  return async (req,res)=>{
    const {email,subject,body,theme,revision}=req.body||{};
    if(!Number.isSafeInteger(revision)||typeof email!=="string"||email.length>100||
      !/^[\w.+%-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)||
      typeof subject!=="string"||!subject.trim()||subject.length>150||/[\r\n]/.test(subject)||
      typeof body!=="string"||!body.trim()||body.length>4000){
      return res.status(400).json({message:"Revisa el destinatario, el asunto y el mensaje."});
    }
    const token=await provider.connection(req.user.id);
    if(!token||!provider.sender())return res.status(503).json({message:"Conecta Gmail desde Cotizaciones antes de enviar."});
    const conn=await pool.connect();
    let sent=false,attempted=false;
    try{
      await conn.query("BEGIN");
      // Serialize deliveries of the same revision, including across browser tabs.
      const params=[req.user.id,req.params.id,revision];
      const {rows:[project]}=await conn.query(`SELECT p.name,p.ref,p.workflow,q.snapshot->>'client' AS client
        FROM commercial_projects p JOIN quote_history q ON q.id=p.quote_id AND q.user_id=p.user_id
        WHERE p.user_id=$1 AND p.id=$2 AND p.revision=$3 FOR UPDATE OF p`,params);
      const parsed=parseWorkflow(project?.workflow);
      if(!parsed){
        await conn.query("ROLLBACK");
        return res.status(409).json({message:"El plan no está disponible o cambió. Recarga el proyecto y revisa el informe."});
      }
      const kind=parsed.progress===100?"Informe final":"Informe parcial";
      const filename="Informe-"+project.ref+".pdf";
      const content=await projectReport({...project,...parsed});
      const mail=quoteMail({ref:"Informe-"+project.ref,subject,body,theme},kind);
      attempted=true;
      await provider.sendGmail(token,{
        from:{name:"Juan Estay",address:provider.sender()},to:email,...mail,
        attachments:[...mail.attachments,{filename,content,contentType:"application/pdf"}]
      });
      sent=true;
      const event={action:"report",kind,progress:parsed.progress,email,subject:subject.trim(),filename,revision};
      const {rows:[updated]}=await conn.query(`UPDATE commercial_projects SET
        events=jsonb_build_array($4::jsonb || jsonb_build_object('at',clock_timestamp())) || events,
        revision=revision+1,updated_at=clock_timestamp()
        WHERE user_id=$1 AND id=$2 AND revision=$3 RETURNING revision,events`,[...params,event]);
      await conn.query("COMMIT");
      return res.json({sent:true,saved:true,...updated});
    }catch{
      await conn.query("ROLLBACK").catch(()=>{});
      if(sent)return res.json({sent:true,saved:false});
      return res.status(502).json({message:attempted?
        "No se pudo confirmar el envío. Revisa Enviados en Gmail antes de reintentar.":
        "No se pudo preparar el informe. Revisa el plan y las evidencias."});
    }finally{conn.release()}
  };
}
