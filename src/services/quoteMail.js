export function quoteMail(q) {
  const type = q.proposal ? "Propuesta comercial" : "Cotización";
  const subject = q.subject?.trim() || type + " " + q.ref + " | JUAN.DEV";
  const text = q.body?.trim() || `Hola,\n\nAdjunto la ${type.toLowerCase()} para ${q.client}. Si tienes alguna consulta, puedes responder a este correo.\n\nSaludos,\nJuan Estay`;
  const safe = text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replace(/\r?\n/g,"<br>");
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f2f4ef;padding:24px 10px">
    <table role="presentation" width="100%" align="center" cellpadding="0" cellspacing="0" style="max-width:580px;margin:auto;background:white;color:#162019;font:16px Arial,sans-serif;border-radius:16px">
      <tr><td style="background:#162019;color:white;padding:22px 28px;border-radius:16px 16px 0 0;font-size:20px;font-weight:bold">JUAN<span style="color:#c5f478">.DEV</span></td></tr>
      <tr><td style="padding:28px;line-height:1.65">${safe}</td></tr>
      <tr><td style="padding:0 28px 24px;color:#386019;font-size:14px">${type} · ${q.ref}.pdf</td></tr>
    </table></body></html>`;
  return { subject, text, html };
}
