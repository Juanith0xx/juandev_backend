const text=(v,max)=>typeof v==="string" && v.length<=max && v.trim().length>0;
const date=v=>v==="" || (typeof v==="string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(v)
  && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v);

export function parseWorkflow(value,template=false){
  if(!text(value?.name,100) || !Array.isArray(value.phases) || !value.phases.length || value.phases.length>30)return null;
  let total=0,score=0,completed=0,count=0;
  const phases=[];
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
    phases.push({name:phase.name.trim(),weight:phase.weight,tasks,starts,deadline,notes,deliverable});
  }
  if(total!==100)return null;
  const progress=completed===count?100:Math.min(99,Math.round(score));
  return {workflow:{name:value.name.trim(),phases},progress,completed,count};
}
