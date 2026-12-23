import PDFDocument from "pdfkit";
import {fileURLToPath} from "node:url";
import {signature} from "./quoteMail.js";

const asset=name=>fileURLToPath(new URL("../assets/"+name+".png",import.meta.url));
const ink="#162019", muted="#516159", green="#386019", lime="#c5f478", pale="#eff4ec";
const colors={Alta:"#ab3832",Media:"#905500",Baja:green};
const priorities=Object.keys(colors);
const line=s=>s.replace(/\s+/g," ").trim();

export function projectReport(project,issued=new Date()){
  return new Promise((resolve,reject)=>{
    const {workflow,client,ref,name,progress}=project;
    const phases=workflow.phases;
    const findings=phases.flatMap(p=>p.findings.map(f=>({...f,phase:p.name})))
      .sort((a,b)=>priorities.indexOf(a.priority)-priorities.indexOf(b.priority));
    const tasks=phases.flatMap(p=>p.tasks);
    const completed=tasks.filter(t=>t.done).length;
    const kind=progress===100?"Informe final":"Informe parcial";
    const date=issued.toLocaleDateString("es-CL",{timeZone:"America/Santiago"});
    const doc=new PDFDocument({size:"A4",margin:0,autoFirstPage:false,info:{Title:kind+" - "+name,Author:"Juan Estay"}});
    const chunks=[];
    doc.on("data",chunk=>chunks.push(chunk)).on("end",()=>resolve(Buffer.concat(chunks))).on("error",reject);
    let y,page=0;
    function text(value,x,top,size=11,color=ink,bold=false,options={}){
      doc.font(bold?"Helvetica-Bold":"Helvetica").fontSize(size).fillColor(color)
        .text(String(value),x,top,{lineBreak:false,...options});
    }
    function box(x,top,w,h,color,r=8){doc.roundedRect(x,top,w,h,r).fill(color)}
    function next(){
      doc.addPage();
      page++;
      doc.image(asset("mark-light"),42,30,{fit:[34,34]});
      text("JUAN.DEV",84,40,14,ink,true);
      text(kind.toUpperCase()+"    /    "+date,287,42,9,green,true,{width:266,align:"right"});
      box(42,783,511,1,"#cedacb",0);
      text(ref,42,799,9,muted);
      text("JUAN.DEV     /     "+String(page).padStart(2,"0"),414,799,9,muted,true,{width:139,align:"right"});
      y=90;
    }
    function room(h){if(y+h>760)next()}
    function paragraph(value,size=11,color=ink,bold=false,indent=0){
      // Wrap each line before painting to keep long observations clear of the footer.
      doc.font(bold?"Helvetica-Bold":"Helvetica").fontSize(size);
      const lines=[];
      for(const raw of value.trim().split(/\r?\n/)){
        let row="";
        for(const word of raw.trim().split(/\s+/)){
          if(row && doc.widthOfString(row+" "+word)>510-indent){lines.push(row);row=""}
          if(doc.widthOfString(word)>510-indent){
            for(const ch of word){
              if(doc.widthOfString(row+ch)>510-indent){lines.push(row);row=""}
              row+=ch;
            }
          }else row+=(row?" ":"")+word;
        }
        lines.push(row);
      }
      for(const row of lines){
        room(size+6);
        text(row,42+indent,y,size,color,bold);
        y+=size+6;
      }
      y+=6;
    }
    next();
    box(42,y,511,177,ink,14);
    text(kind.toUpperCase(),63,116,11,lime,true);
    text(line(name),63,146,22,"white",true,{width:469,height:50,lineBreak:true,ellipsis:true});
    text(line(client),63,200,14,"white",true,{width:469,height:36,lineBreak:true,ellipsis:true});
    text(ref,63,245,10,lime);
    y=287;
    paragraph("Resumen ejecutivo",20,ink,true);
    paragraph("Tareas completadas: "+completed+" de "+tasks.length+" en el plan «"+line(workflow.name)+"». "+
      (progress===100?"Se completaron todas las etapas.":"El informe cubre el trabajo registrado hasta la fecha. Las etapas pendientes quedan fuera de la evaluación."));
    box(42,y,511,78,pale);
    for(const [i,label] of ["Avance ponderado",...priorities.map(p=>"Prioridad "+p.toLowerCase())].entries()){
      const priority=priorities[i-1];
      text(label,55+i*127,y+15,10,muted);
      text(i?findings.filter(f=>f.priority===priority).length:progress+" %",55+i*127,y+36,20,colors[priority]||green,true);
    }
    y+=94;
    paragraph("Alcance y avance por etapa",16,ink,true);
    phases.forEach((p,i)=>{
      room(25+doc.font("Helvetica-Bold").fontSize(11).heightOfString((i+1)+". "+line(p.name),{width:315}));
      const done=p.tasks.filter(t=>t.done).length;
      const status=done===p.tasks.length?"Completada":done?"En curso":"Pendiente";
      text(status+"   /   "+done+" de "+p.tasks.length,366,y,10,green,true,{width:187,align:"right"});
      text((i+1)+". "+line(p.name),42,y,11,ink,true,{width:315,lineBreak:true});
      y=Math.max(y+16,doc.y+3);
      text("Peso "+p.weight+" %    /    Hallazgos: "+p.findings.length,42,y,9,muted);
      box(366,y+3,187,4,pale,2);
      if(done)box(366,y+3,187*done/p.tasks.length,4,green,2);
      y+=19;
    });
    room(findings.length?500:155);
    paragraph("Hallazgos y plan de acción",19,ink,true);
    paragraph(findings.length?"Las acciones se presentan en orden de prioridad, comenzando por las de mayor urgencia.":"A la fecha de emisión no se han registrado hallazgos.",11,muted);
    findings.forEach((f,i)=>{
      room(155);
      box(42,y,511,28,pale);
      text("H"+String(i+1).padStart(2,"0")+"    /    PRIORIDAD "+f.priority.toUpperCase(),54,y+9,10,colors[f.priority],true);
      y+=40;
      paragraph(line(f.phase),10,green,true);
      paragraph(line(f.title),15,ink,true);
      if(f.description.trim())paragraph(f.description);
      room(48);
      paragraph("Acción recomendada",11,green,true);
      paragraph(f.recommendation.trim()||"Recomendación pendiente de definir.");
      if(f.image){
        const img=doc.openImage(Buffer.from(f.image.split(",")[1],"base64"));
        const scale=Math.min(511/img.width,278/img.height,1);
        const h=img.height*scale;
        room(h+55);
        paragraph("Evidencia "+(i+1)+" · "+line(f.title),9,muted,true);
        room(h);
        doc.image(img,42,y,{width:img.width*scale});
        y+=h+12;
      }
      y+=15;
    });
    room(129);
    box(42,y,511,125,pale,12);
    text(signature.name,60,y+19,15,ink,true);
    text(signature.role,60,y+43,10,muted);
    text(signature.email,60,y+65,11,green,true,{link:"mailto:"+signature.email});
    text(signature.phone,60,y+86,11,ink);
    doc.image(asset("portfolio-qr"),442,y+11,{width:85});
    doc.link(442,y+11,85,100,signature.portfolio);
    text("Ver portafolio",452,y+101,10,green,true);
    doc.end();
  });
}
