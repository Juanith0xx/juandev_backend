// Basis points. https://www.sii.cl/destacados/boletas_honorarios/
export const rates = {2026:1525,2027:1600,2028:1700};
export function validTax(tax,currency,count) {
  if (tax===undefined) return true;
  if (!tax || currency!=="CLP") return false;
  if (["iva","exempt"].includes(tax.kind)) return true;
  return tax.kind==="fees" && ["net","gross"].includes(tax.mode) &&
    Array.isArray(tax.years) && tax.years.length===Math.max(count,1) &&
    tax.years.every(y=>Number.isInteger(y)&&Object.hasOwn(rates,y));
}

export function taxSummary({total,milestones},tax) {
  if(!tax)return null;
  const fees=tax.kind==="fees";
  const bills=milestones.length?milestones:[{name:"Pago único",amount:total}];
  const parts=bills.map(({name,amount},i)=>{
    const year=fees?tax.years[i]:null;
    const rate=fees?rates[year]:tax.kind==="iva"?1900:0;
    const gross=fees && tax.mode==="net"?Math.round(amount/(1-rate/10000)):amount;
    const charge=Math.round(gross*rate/10000);
    const net=fees?gross-charge:amount;
    return {year,name,rate,charge,net,gross:fees?gross:amount+charge};
  });
  const sum=key=>parts.reduce((n,p)=>n+p[key],0);
  return {fees,parts,net:sum("net"),gross:sum("gross"),charge:sum("charge"),
    label:fees?"Honorarios líquidos":tax.kind==="iva"?"Neto sin IVA":"Total exento",
    taxLabel:fees?"Retención referencial":"IVA (19 %)",
    grossLabel:fees?"Bruto referencial":"Total con IVA"};
}
