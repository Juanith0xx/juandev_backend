const limits = {
  title: 95, contact: 80, site: 140, diagnosis: 1800, solution: 1400,
  scope: 1800, technologies: 400, timeline: 1100, warranty: 800, exclusions: 800,
};

export function validProposal(p) {
  return p && Object.entries(limits).every(([key, limit]) =>
    typeof p[key] === "string" && p[key].length <= limit &&
    (["contact","site"].includes(key) || p[key].trim()));
}

export function proposalPages(doc, q, drawLogo) {
  const p = q.proposal;
  const ink = "#162019", lime = "#c5f478", green = "#386019";
  const options = {width:499, lineGap:4};
  let page = 0, y;
  function start() {
    if (page++) doc.addPage();
    doc.rect(0,0,596,85).fill(ink);
    doc.save().translate(0,-13);
    drawLogo(doc,lime,ink);
    doc.restore();
    doc.font("Helvetica-Bold").fontSize(18).fillColor(lime).text("JUAN.DEV",98,28);
    doc.font("Helvetica").fontSize(10).fillColor("white").text("Juan Estay  /  Desarrollo de software",98,52);
    doc.fontSize(11).text("PROPUESTA COMERCIAL",318,37,{width:229,align:"right"});
    doc.rect(48,784,499,1).fill("#d0d9ce");
    doc.fontSize(10).fillColor(green).text(q.ref,48,799);
    doc.text(String(page).padStart(2,"0"),497,799,{width:50,align:"right"});
    y = 117;
  }
  function bodyStyle() {
    doc.font("Helvetica").fontSize(11.5).fillColor("#34453a");
  }
  function section(label, value) {
    const lines = value.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    bodyStyle();
    const height = lines.reduce((n,line)=>n+doc.heightOfString(line,options)+6,0);
    if (y+50+Math.min(height,580)>765) start();
    doc.rect(48,y,4,18).fill(green);
    doc.font("Helvetica-Bold").fontSize(17).fillColor(ink).text(label,62,y);
    y += 32;
    for (const line of lines) {
      bodyStyle();
      const h = doc.heightOfString(line,options);
      if (y+h>765) { start(); bodyStyle(); }
      doc.text(line,48,y,options);
      y += h+6;
    }
    y += 20;
  }
  start();
  doc.font("Helvetica-Bold").fontSize(32).fillColor(ink).text(p.title.trim(),48,y,options);
  y = doc.y + 16;
  doc.font("Helvetica-Bold").fontSize(14).fillColor(green).text(q.client,48,y,options);
  const info = [p.contact,p.site].filter(Boolean).join("   /   ");
  if (info) doc.font("Helvetica").fontSize(11).text(info,48,doc.y+3,options);
  y = doc.y+35;
  const audit = p.kind === "audit";
  section(audit ? "Objetivos de la auditoría" : "Diagnóstico preliminar",p.diagnosis);
  section(audit ? "Metodología e informe" : "Solución propuesta",p.solution);
  start();
  section("Alcance y entregables",p.scope);
  section(audit ? "Herramientas" : "Tecnologías",p.technologies);
  section("Cronograma estimado",p.timeline);
  section(audit ? "Seguimiento" : "Garantía",p.warranty);
  section("Exclusiones y dependencias",p.exclusions);
  doc.addPage();
}
