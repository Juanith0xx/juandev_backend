import {readFileSync} from "node:fs";

export const signature = {
  name: "Juan Estay Rodriguez",
  role: "Full Stack Developer | MIT xPRO Certified",
  email: "juan.estay.rodriguez@gmail.com",
  phone: "+56 9 5371 0480",
  github: "https://github.com/Juanith0xx",
  portfolio: "https://juandev-rodriguez.vercel.app/",
  linkedin: "https://www.linkedin.com/in/juan-estay-rodriguez-dev/",
};
const themes = {
  dark: {bg:"#101211",card:"#1c201e",ink:"#f2f4ef",accent:"#c5f478"},
  light: {bg:"#f2f4ef",card:"#ffffff",ink:"#162019",accent:"#386019"},
};

export function quoteMail(q, type = q.proposal ? "Propuesta comercial" : "Cotización", portalUrl=null) {
  const mode = q.theme === "dark" ? "dark" : "light";
  const {bg,card,ink,accent} = themes[mode];
  const {name,role,email,phone,linkedin,github,portfolio} = signature;
  const subject = q.subject?.trim() || type + " " + q.ref + " | JUAN.DEV";
  const body = q.body?.trim() || `Hola,\n\nAdjunto la ${type.toLowerCase()} para ${q.client}. Si tienes alguna consulta, puedes responder a este correo.\n\nSaludos cordiales,`;
  const text = [body,...(portalUrl?["",portalUrl]:[]),"",name,role,email,phone,linkedin,github,portfolio].join("\n");
  const safe = body.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replace(/\r?\n/g,"<br>");
  const link = (icon,href,label) => `<div style="margin-top:5px"><b style="color:${accent}">${icon}</b>&nbsp; <a style="color:${ink}" href="${href}">${label}</a></div>`;
  const profiles = [["LinkedIn",linkedin,"linkedin"],["GitHub",github,"github"]];
  const html = `<!doctype html><html lang="es"><head><style>@media(max-width:460px){.sig-row{display:flex!important;flex-wrap:wrap;align-items:center}.sig-logo{width:19%!important}.sig-qr{width:100%!important;margin-top:12px}.sig-data{flex:1}.sig-data{font-size:12px!important;padding-left:6px!important}}</style></head><body style="margin:0;background:${bg};padding:20px 6px">
    <table role="presentation" width="100%" align="center" cellpadding="0" cellspacing="0" style="max-width:580px;margin:auto;background:${card};color:${ink};font:16px Arial,sans-serif;border-radius:16px">
      <tr><td style="padding:24px 16px;line-height:1.6">${safe}${portalUrl?`<p><a href="${portalUrl}" style="display:inline-block;background:${accent};color:${bg};padding:12px 18px;border-radius:7px;font-weight:bold">Abrir portal del cliente</a></p>`:""}</td></tr>
      <tr><td style="padding:0 12px 24px">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;color:${ink};font:13px/1.5 Arial,sans-serif">
          <tr class="sig-row"><td class="sig-logo" width="23%" valign="middle"><img src="cid:brand@juan.dev" width="104" alt="JUAN.DEV" style="width:88%;max-width:104px;height:auto;display:block"></td>
          <td class="sig-data" style="border-left:2px solid ${accent};padding-left:12px;overflow-wrap:anywhere;word-break:break-word">
            <div style="font-size:19px;font-weight:bold;border-bottom:1px solid ${accent};padding-bottom:4px;margin-bottom:7px">${name}</div>
            ${role}
            ${link("✉","mailto:"+email,email)}
            ${link("☎","tel:"+phone.replaceAll(" ",""),phone)}
            <div style="margin-top:9px;font-size:12px;font-weight:bold;color:${accent}">
              ${profiles.map(([label,url,id]) =>
                `<a style="display:inline-block;color:${accent};text-decoration:none;white-space:nowrap;margin:3px 10px 3px 0" href="${url}"><img src="cid:${id}@juan.dev" width="16" height="16" alt="" style="vertical-align:middle">&nbsp;${label}</a>`
              ).join(" ")}
            </div>
          </td>
          <td class="sig-qr" width="118" align="center" valign="middle">
            <a href="${portfolio}" style="color:${accent};font-weight:bold;font-size:12px;text-decoration:none">
              <img src="cid:portfolio@juan.dev" width="111" alt="QR del portafolio" style="display:block;width:100%;max-width:111px;height:auto;margin-bottom:4px">Ver portafolio
            </a>
          </td></tr>
        </table>
      </td></tr>
      <tr><td style="padding:0 16px 20px;color:${accent};font-size:13px">${type} · ${q.ref}${portalUrl?"":".pdf"}</td></tr>
    </table></body></html>`;
  const attachments = ["brand", ...profiles.map(([, , id]) => id)].map(id => ({
    cid: id + "@juan.dev",
    content: readFileSync(new URL(`../assets/${id === "brand" ? "mark" : id}-${mode}.png`,import.meta.url)),
    contentType: "image/png",
    contentDisposition: "inline",
  }));
  attachments.push({
    cid:"portfolio@juan.dev", contentType:"image/png", contentDisposition:"inline",
    content:readFileSync(new URL("../assets/portfolio-qr.png",import.meta.url)),
  });
  return {subject,text,html,attachments};
}
