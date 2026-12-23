import {randomUUID} from "node:crypto";

export function costEntry(input){
  const {kind,category,minutes,rate,amount,note="",day}=input;
  if(typeof day!=="string"||!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||
    new Date(day).toISOString().slice(0,10)!==day||typeof note!=="string"||note.length>400)return null;
  const base={action:"cost",id:randomUUID(),kind,day,note:note.trim()};
  if(kind==="time" && Number.isInteger(minutes)&&minutes>0&&minutes<=1440&&Number.isSafeInteger(rate)&&rate>0&&rate<=100000000){
    return {...base,minutes,rate,amount:Math.round(minutes*rate/60)};
  }
  if(kind==="expense"&&["Hosting","Licencias","Servicios externos","Otros"].includes(category)&&
     Number.isSafeInteger(amount)&&amount>0&&amount<=999999999999){
    return {...base,category,amount};
  }
  return null;
}
