import {google} from "googleapis";
import {randomUUID} from "node:crypto";
import nodemailer from "nodemailer";
import db from "../config/db.js";
import {encryptToken,decryptToken} from "../utils/tokenEncryption.js";

const scope = "https://www.googleapis.com/auth/gmail.send";
export const sender = () => process.env.GMAIL_FROM?.trim().toLowerCase();
const key = () => process.env.GMAIL_TOKEN_KEY;
const client = () => new google.auth.OAuth2(process.env.GMAIL_CLIENT_ID,
  process.env.GMAIL_CLIENT_SECRET,process.env.GMAIL_REDIRECT_URI);

export function ready() {
  return Boolean(sender() && process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET &&
    process.env.GMAIL_REDIRECT_URI && key() && Buffer.from(key(),"base64").length === 32);
}

export async function connection(id) {
  if (!ready()) return null;
  const {rows} = await db.query("SELECT encrypted_token FROM gmail_connections WHERE user_id=$1 AND sender=$2",[id,sender()]);
  return rows[0]?.encrypted_token;
}

export async function connect(req,res) {
  if (!ready()) return res.status(503).json({message:"Falta configurar OAuth de Gmail."});
  const state = randomUUID();
  await db.query(`INSERT INTO gmail_connections(user_id,sender,oauth_state,expires_at)
    VALUES($1,$2,$3,now()+interval '10 minutes')
    ON CONFLICT(user_id) DO UPDATE SET oauth_state=$3,expires_at=excluded.expires_at,
    sender=$2,encrypted_token=CASE WHEN gmail_connections.sender=$2 THEN gmail_connections.encrypted_token END`,
    [req.user.id,sender(),state]);
  res.set("Cache-Control","no-store").json({url:client().generateAuthUrl({
    access_type:"offline",prompt:"consent",scope:["openid","email",scope],state,login_hint:sender(),
  })});
}

export async function callback(req,res) {
  res.set("Cache-Control","no-store").type("text/plain");
  const {code,state} = req.query;
  if (!ready() || typeof code !== "string" || typeof state !== "string" || !/^[a-f0-9-]{36}$/.test(state))
    return res.status(400).send("Autorización cancelada o inválida.");
  try {
    const auth = client();
    const {tokens} = await auth.getToken(code);
    const ticket = await auth.verifyIdToken({idToken:tokens.id_token,audience:process.env.GMAIL_CLIENT_ID});
    const user = ticket.getPayload();
    if (!user.email_verified || user.email?.toLowerCase() !== sender() ||
        !tokens.scope?.split(" ").includes(scope) || !tokens.refresh_token)
      return res.status(403).send("Revisa la cuenta seleccionada y el permiso de envío.");
    const result = await db.query(`UPDATE gmail_connections SET encrypted_token=$1,oauth_state=NULL,expires_at=NULL
      WHERE oauth_state=$2 AND expires_at>now() AND sender=$3`,[encryptToken(tokens.refresh_token,key()),state,sender()]);
    if (!result.rowCount) return res.status(400).send("El enlace ya no está vigente.");
    res.send("Gmail conectado. Cierra esta pestaña y vuelve a Cotizaciones.");
  } catch {
    res.status(400).send("No se pudo completar la autorización. Vuelve a intentarlo desde Cotizaciones.");
  }
}

export async function disconnect(req,res) {
  await db.query("DELETE FROM gmail_connections WHERE user_id=$1",[req.user.id]);
  res.sendStatus(204);
}

export async function sendGmail(token,message) {
  const auth = client();
  auth.setCredentials({refresh_token:decryptToken(token,key())});
  const transport = nodemailer.createTransport({streamTransport:true,buffer:true,newline:"windows"});
  const mime = await transport.sendMail(message);
  await google.gmail({version:"v1",auth}).users.messages.send({
    userId:"me",requestBody:{raw:mime.message.toString("base64url")},
  },{retry:false});
}
