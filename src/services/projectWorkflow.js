const text=(v,max)=>typeof v==="string" && v.length<=max && v.trim().length>0;
const date=v=>v==="" || (typeof v==="string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(v)
  && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v);

function parseFinding(item){
  if(!text(item?.title,120)||!["Alta","Media","Baja"].includes(item.priority))return null;
  const {title,priority,description="",recommendation="",image=""}=item;
  if([description,recommendation].some(v=>typeof v!=="string"||v.length>1500))return null;
  if(typeof image!=="string"||image.length>400000)return null;
  if(image){
    if(!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(image))return null;
    const bytes=Buffer.from(image.slice(23),"base64");
    if(bytes.length<100||bytes.readUInt16BE(bytes.length-2)!==0xffd9)return null;
  }
  return {title:title.trim(),priority,description,recommendation,image};
}

export function parseWorkflow(value,template=false){
  if(!text(value?.name,100) || !Array.isArray(value.phases) || !value.phases.length || value.phases.length>30)return null;
  let total=0,score=0,completed=0,count=0;
  const phases=[];
  let imageSize=0,findingCount=0;
  for(const phase of value.phases){
    if(!text(phase?.name,120) || !Number.isInteger(phase.weight) || phase.weight<1 ||
      !Array.isArray(phase.tasks) || !phase.tasks.length || phase.tasks.length>30)return null;
    const tasks=[];
    for(const task of phase.tasks){
      if(!text(task?.name,160) || typeof task.done!=="boolean")return null;
      tasks.push({name:task.name.trim(),done:!template && task.done});
    }
    const {starts="",deadline="",notes="",deliverable=""}=template?{}:phase;
    if(!date(starts)||!date(deadline)||(starts && deadline && starts>deadline)||
      typeof notes!=="string"||notes.length>1000||typeof deliverable!=="string"||deliverable.length>240)return null;
    const done=tasks.filter(t=>t.done).length;
    total+=phase.weight;
    score+=phase.weight*done/tasks.length;
    completed+=done;
    count+=tasks.length;
    const entries=template || phase.findings===undefined?[]:phase.findings;
    if(!Array.isArray(entries)||entries.length>30)return null;
    findingCount+=entries.length;
    if(findingCount>100)return null;
    const findings=[];
    for(const entry of entries){
      const finding=parseFinding(entry);
      if(!finding)return null;
      imageSize+=finding.image.length;
      if(imageSize>4000000)return null;
      findings.push(finding);
    }
    phases.push({findings,name:phase.name.trim(),weight:phase.weight,tasks,starts,deadline,notes,deliverable});
  }
  if(total!==100)return null;
  const progress=completed===count?100:Math.min(99,Math.round(score));
  return {workflow:{name:value.name.trim(),phases},progress,completed,count};
}
