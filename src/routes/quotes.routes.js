import {validTax,taxSummary} from "../services/quoteTax.js";
import { archive, history, deleteQuote, changeStatus, findVersion } from "../services/quoteHistory.js";
import { quoteMail, signature } from "../services/quoteMail.js";
import * as gmail from "../services/gmail.js";
import { proposalPages, validProposal } from "../services/proposal.js";
import {calculate} from "../services/quoteMath.js";
import { Router } from "express";
import PDFDocument from "pdfkit";
import nodemailer from "nodemailer";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { adminMiddleware } from "../middleware/admin.middleware.js";

const router = Router();
router.get("/gmail/callback",gmail.callback);
router.use(authMiddleware, adminMiddleware);
router.get("/history",history);
router.patch("/history/:id",changeStatus);
router.delete("/history/:id",deleteQuote);
router.post("/gmail/connect",gmail.connect);
router.delete("/gmail",gmail.disconnect);

const text = (s, max) => typeof s === "string" && s.trim() && s.length <= max && !/[\r\n]/.test(s);
const email = s => text(s, 100) && /^[\w.+%-]+@[\w.-]+\.[a-z]{2,}$/i.test(s);
const configured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER &&
  process.env.SMTP_PASS && email(process.env.SMTP_FROM));

router.get("/status", async (req,res) => {
  const connected = Boolean(await gmail.connection(req.user.id));
  res.set("Cache-Control","no-store").json({mail:gmail.sender() ? connected : configured(),
     signature, sender:gmail.sender(), ready:gmail.ready(), connected});
});

// Vector paths from public/juan-dev.svg, using the dark header palette.
function drawLogo(doc, lime, ink) {
  doc.save().translate(40, 33.5).scale(1.1);
  doc.roundedRect(0, 0, 19, 19, 4).fill(lime);
  doc.roundedRect(21, 21, 19, 19, 4).fill(lime);
  doc.path("M9.5 2.4C7.8 5 4.8 7 4.8 10.2c0 2.3 1.6 4 3.9 4.8V9l.8-2 .8 2v6c2.3-.8 3.9-2.5 3.9-4.8 0-3.2-3-5.2-4.7-7.8Z").fill(ink);
  doc.lineWidth(2.4).path("M29 25v8a2.5 2.5 0 0 1-5 0M37 27.7c-1-2.7-5.1-2.1-5.1.5 0 2.8 5.1 1.6 5.1 4.8 0 2.8-4.3 3.3-5.6.5").stroke(ink);
  doc.lineCap("round").lineJoin("round").path("M27.5 4.5 23 9.5l4.5 5m6-10 4.5 5-4.5 5").stroke(lime);
  for (const y of [6, 9.5, 13]) doc.circle(30.5, y, 1.1).fill(lime);
  doc.translate(9.5, 30.5).lineWidth(1.55);
  for (const angle of [0, 60, -60]) {
    doc.save().rotate(angle).ellipse(0, 0, 8.5, 3.35).stroke(lime).restore();
  }
  doc.circle(0, 0, 1.5).fill(lime);
  doc.restore();
}

export function quotePDF(q, issuedAt = new Date()) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 0 });
    const chunks = [];
    doc.on("data", chunk => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    const ink = "#162019", green = "#386019", lime = "#c5f478";
    function write(value, x, y, width, size = 11, color = ink, bold = false, align = "left") {
      doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size);
      while (doc.widthOfString(value) > width && size > 8) doc.fontSize(--size);
      if (doc.widthOfString(value) > width) throw new RangeError("Acorta el texto para que quepa en la cotización.");
      doc.fillColor(color).text(value, x, y, { width, align, lineBreak: false });
    }
    const money = n => n.toLocaleString("es-CL", { minimumFractionDigits: q.currency === "UF" ? 2 : 0 });
    if (q.proposal) proposalPages(doc, q, drawLogo);
    doc.rect(0, 0, 596, 111).fill(ink);
    drawLogo(doc, lime, ink);
    write("JUAN.DEV", 98, 34, 180, 21, lime, true);
    write("Juan Estay  /  Desarrollo de software", 98, 66, 210, 10, "white");
    write(q.proposal ? "Inversión" : "Cotización", 310, 30, 245, 26, "white", true, "right");
    write(q.ref, 310, 67, 245, 11, lime, false, "right");
    write("CLIENTE", 40, 140, 280, 9, green, true);
    write(q.client, 40, 159, 310, 16, ink, true);
    write(q.email || "", 40, 184, 310);
    write("Emisión: " + issuedAt.toLocaleDateString("es-CL", {timeZone:"America/Santiago"}), 360, 154, 195, 11, ink, false, "right");
    write("Vigencia: " + q.days + " días", 360, 176, 195, 11, ink, false, "right");
    doc.rect(40, 224, 515, 32).fill("#e7ebe4");
    const columns = [[50,232],[288,52],[346,90],[442,103]];
    function row(values, y, header = false) {
      values.forEach((v,i) => write(v, columns[i][0], y, columns[i][1], header ? 9 : 11,
        header ? green : ink, header || i === 3, i ? "right" : "left"));
    }
    row(["SERVICIO", "CANT.", "UNITARIO", "IMPORTE (" + q.currency + ")"], 236, true);
    const factor = q.currency === "UF" ? 100 : 1;
    let base = 0, y = 256;
    for (const item of q.items) {

      const subtotal = Math.round(Math.round(item.rate * factor) * Math.round(item.qty * 100) / 100);
      base += subtotal;
      row([item.name, item.qty.toLocaleString("es-CL") + (item.unit === "hour" ? " h" : ""), money(item.rate), money(subtotal / factor)], y + 9);
      y += 28;
      doc.rect(40, y, 515, 1).fill("#d0d9ce");
    }
    const {total, adjustments, milestones} = calculate(base, q.percentages, q.payments);
    y += 10;
    function detail(label, amount) {
      write(label, 50, y, 285, 10, green);
      write(money(amount / factor) + " " + q.currency, 340, y, 205, 10, ink, false, "right");
      y += 17;
    }
    if (adjustments.some(a => a.percent)) detail("Subtotal", base);
    for (const a of adjustments) {
      if (a.percent) detail(a.label + " (" + a.percent.toLocaleString("es-CL") + "%)", a.amount);
    }
    const tax=taxSummary({total,milestones},q.tax);
    if(tax?.fees){
      const height=132+tax.parts.length*21;
      if(y+height>780){
        doc.addPage();
        write("JUAN.DEV · "+q.ref,40,44,515,12,green,true);
        y=76;
      }
      doc.roundedRect(40,y,515,height-10,8).fill("#eff4eb");
      doc.roundedRect(40,y,515,34,8).fill(ink);
      doc.rect(40,y+22,515,12).fill(ink);
      write("Boleta de honorarios",53,y+9,235,15,lime,true);
      write("Valores "+(q.tax.mode==="net"?"líquidos":"brutos")+" en CLP",290,y+11,252,10,"white",false,"right");
      doc.rect(376,y+34,179,52).fill(lime);
      const totals=[[tax.label,tax.net],[tax.taxLabel,tax.charge],[tax.grossLabel,tax.gross]];
      totals.forEach(([label,value],i)=>{
        const x=53+i*168;
        write(label,x,y+43,151,10,green,true);
        write("$"+money(value),x,y+58,151,16,ink,true);
      });
      y+=86;
      const cells=[[53,157],[215,40],[260,55],[320,70],[395,70],[470,72]];
      function paymentRow(values,header=false){
        values.forEach((value,i)=>{
          const [x,w]=cells[i];
          write(value,x,y+6,w,header?9:10,header?green:ink,header||i===0,i?"right":"left");
        });
        y+=21;
      }
      paymentRow(["Pago","Año","Tasa","Líquido","Retención","Bruto"],true);
      tax.parts.forEach((m,i)=>{
        doc.rect(40,y,515,20).fill("white");
        const pct=milestones[i]?.percent;
        paymentRow([m.name+(pct?" ("+pct.toLocaleString("es-CL")+" %)":""),String(m.year),
          (m.rate/100).toLocaleString("es-CL")+" %",money(m.net),money(m.charge),money(m.gross)]);
      });
      write("La retención se ajustará a la tasa vigente en cada pago.",53,y+3,490,9,green);
      y+=25;
    } else if(tax){
      write(q.tax.kind==="iva"?"Factura afecta · Valores netos":"Factura exenta · Valores exentos",50,y,490,11,green,true);
      y+=19;
      if(q.tax.kind!=="exempt"){
        detail(tax.label,tax.net);
        detail(tax.taxLabel,tax.charge);
      }
      doc.rect(40,y,515,32).fill(lime);
      write(q.tax.kind==="exempt"?tax.label:tax.grossLabel,50,y+9,255,13,ink,true);
      write(money(tax.gross)+" CLP",310,y+8,235,14,ink,true,"right");
      y+=40;
      for(const [i,m] of tax.parts.entries()){
        const pct=milestones[i]?.percent;
        const title=m.name+(pct?" ("+pct.toLocaleString("es-CL")+" %)":"");
        const breakdown="Total $"+money(m.gross);
        write(title,50,y,184,10,ink,true);
        write(breakdown,240,y,305,10,ink,false,"right");
        y+=16;
      }
    } else {
    doc.rect(40, y, 515, 48).fill(lime);
    write("Total", 54, y+16, 120, 15, ink, true);
    write(money(total / (q.currency === "UF" ? 100 : 1)) + " " + q.currency, 180, y+14, 360, 18, ink, true, "right");
    y += 60;
    for (const m of milestones) detail(m.name + " (" + m.percent.toLocaleString("es-CL") + "%)", m.amount);
    }
    if (q.notes) {
      if(tax && doc.font("Helvetica").fontSize(10).heightOfString(q.notes,{width:515,lineGap:1})>760-y){
        doc.addPage(); y=90;
        write("JUAN.DEV · "+q.ref,40,44,515,12,green,true);
      }
      write("CONDICIONES", 40, y+4, 515, 9, green, true);
      doc.font("Helvetica").fontSize(10).fillColor(ink);
      const options = { width: 515, lineGap: 1 };
      if (doc.heightOfString(q.notes, options) > Math.min(98, 781 - y - 21)) throw new RangeError("Acorta las condiciones.");
      doc.text(q.notes, 40, y+21, options);
    }
    doc.rect(40, 789, 515, 1).fill("#d0d9ce");
    write(gmail.sender() || process.env.SMTP_FROM || "JUAN.DEV", 40, 803, 515, 10, green, true);
    doc.end();
  });
}

router.post("/:action", async (req, res) => {
  let q = req.body;
  let issuedAt;
  if (q?.historyId) {
    const version = await findVersion(req.user.id,q.historyId);
    if (!version) return res.sendStatus(404);
    if (req.params.action === "email" && (version.revision_rank !== "1" ||
        version.outdated || !["draft","sent"].includes(version.status))) {
      return res.status(409).json({message:"Esta versión ya no está vigente. Duplica la cotización para enviarla de nuevo."});
    }
    issuedAt = version.issued_at || version.created_at;
    const {email,subject,body,theme} = q;
    q = {...version.snapshot,subject,body,theme};
    if (req.params.action === "email") q.email = email;
  }
  const send = req.params.action === "email";
  const save = req.params.action === "save";
  if (!save && !send && req.params.action !== "pdf") return res.sendStatus(404);
  if (q?.proposal !== undefined && !validProposal(q.proposal)) return res.status(400).json({message:"Completa los apartados de la propuesta."});
  if (!q || (q.phone !== undefined && (typeof q.phone !== "string" || !/^[0-9+() .-]{0,30}$/.test(q.phone))) || !text(q.client, 60) || !text(q.ref, 30) || !/^[A-Za-z0-9-]+$/.test(q.ref) ||
      !["UF","CLP"].includes(q.currency) || !Number.isInteger(q.days) || q.days < 1 || q.days > 365 ||
      typeof q.notes !== "string" || q.notes.length > 300 || ((send || q.email) && !email(q.email)) ||
      !Array.isArray(q.items) || !q.items.length || q.items.length > 8 ||
      !q.items.every(i => text(i?.name, 52) && [undefined, "fixed", "hour"].includes(i.unit) && Number.isFinite(i.qty) && i.qty > 0 && i.qty <= 9999 &&
        Number(i.qty.toFixed(2)) === i.qty && Number.isFinite(i.rate) && i.rate >= 0 && i.rate <= 999999999 &&
        Number(i.rate.toFixed(q.currency === "UF" ? 2 : 0)) === i.rate)) {
    return res.status(400).json({ message: "Revisa el cliente, correo, cantidades y tarifas." });
  }
  const validPercent = n => Number.isFinite(n) && n >= 0 && n <= 100 && Number(n.toFixed(2)) === n;
  const {percentages = [0,0,0,0], payments = []} = q;
  if (!Array.isArray(percentages) || percentages.length !== 4 || !percentages.every(validPercent) ||
      !Array.isArray(payments) || payments.length > 3 ||
      !payments.every(m => text(m?.name, 32) && validPercent(m.percent) && m.percent > 0) ||
      (payments.length && payments.reduce((sum,m) => sum + Math.round(m.percent * 100),0) !== 10000)) {
    return res.status(400).json({message:"Revisa los ajustes y el reparto de pagos."});
  }
  if (!validTax(q.tax,q.currency,payments.length)) return res.status(400).json({message:"Revisa el documento tributario y los años de pago."});
  if (send && ((q.subject !== undefined && !text(q.subject, 150)) ||
      (q.body !== undefined && (typeof q.body !== "string" || !q.body.trim() || q.body.length > 4000)))) {
    return res.status(400).json({message:"Revisa el asunto y el mensaje."});
  }
  if ((q.costs !== undefined && (!Array.isArray(q.costs) || q.costs.length !== 4 ||
      !q.costs.every(v => ["string","number"].includes(typeof v) && Number.isFinite(Number(v)) && Number(v)>=0))) ||
      (q.plan !== undefined && !text(q.plan,40))) return res.status(400).json({message:"Revisa los costos y el plan."});
  if (save) {
    await archive(req.user.id,"saved",q);
    return res.status(201).json({saved:true});
  }
  const token = send && await gmail.connection(req.user.id);
  if (send && gmail.sender() && !token) return res.status(503).json({message:"Conecta Gmail para enviar."});
  if (send && !token && !configured()) return res.status(503).json({message:"Falta configurar SMTP en el servidor."});
  try {
    const content = await quotePDF(q,issuedAt);
    const filename = q.ref + ".pdf";
    if (!send && q.archive === true) {
      const saved = await archive(req.user.id,"pdf",q).then(()=>true,()=>false);
      res.set("X-Quote-Saved",String(saved)).set("Access-Control-Expose-Headers","X-Quote-Saved");
    }
    if (!send) return res.attachment(filename).set("Cache-Control","no-store").send(content);
    const mail = quoteMail(q);
    const message = {
      from: { name: "Juan Estay", address: gmail.sender() || process.env.SMTP_FROM },
      to: q.email,
      ...mail,
      attachments: [...mail.attachments, { filename, content, contentType:"application/pdf" }],
    };
    if (token) await gmail.sendGmail(token,message);
    else {
      const port = Number(process.env.SMTP_PORT || 587);
      const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST, port, secure: port === 465, requireTLS: true,
        auth: {user: process.env.SMTP_USER, pass: process.env.SMTP_PASS},
      });
      await transport.sendMail(message);
    }
    const saved = await archive(req.user.id,"sent",q,issuedAt).then(()=>true,()=>false);
    res.json({sent:true,saved});
  } catch (error) {
    if (error instanceof RangeError) return res.status(400).json({message:error.message});
    res.status(502).json({message: send ? "No se pudo enviar. Revisa la conexión del correo y los permisos de envío." : "Error al generar el PDF."});
  }
});
export default router;
