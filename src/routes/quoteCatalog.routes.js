import { Router } from "express";
import db from "../config/db.js";
import { authMiddleware } from "../middleware/auth.middleware.js";
import { adminMiddleware } from "../middleware/admin.middleware.js";

const router = Router();
// Only published packages, never private rates or individual line items.
router.get("/audit-plans", async (req, res) => {
  const {rows} = await db.query(`SELECT template_key, name, rate FROM quote_catalog
    WHERE active AND template_key IN ('audit_basic','audit_pro','audit_corporate')
    ORDER BY rate`);
  res.set("Cache-Control", "no-store").json(rows);
});

router.use(authMiddleware, adminMiddleware);

const chileDate = new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Santiago"});
let cachedUF;

router.get("/uf", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const today = chileDate.format(new Date());
  if (cachedUF?.date === today) return res.json(cachedUF);
  try {
    const response = await fetch("https://api.boostr.cl/economy/indicator/uf.json", {
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error("UF no disponible");
    const {data} = await response.json();
    const value = Number(data?.value);
    if (data?.date !== today || !Number.isFinite(value) || value <= 0) {
      throw new Error("UF inválida");
    }
    cachedUF = {date: today, value};
    res.json(cachedUF);
  } catch {
    res.status(503).json({message:"No se pudo obtener la UF de hoy."});
  }
});

router.get("/", async (req, res) => {
  const { rows } = await db.query("SELECT * FROM quote_catalog ORDER BY template_order, name");
  res.set("Cache-Control", "no-store").json(rows);
});

async function save(req, res) {
  const { name, unit, currency, rate, active } = req.body ?? {};
  const id = req.params.id;
  if ((id && !/^[1-9]\d{0,8}$/.test(id)) ||
      typeof name !== "string" || !name.trim() || name.length > 52 || /[\r\n]/.test(name) ||
      !["hour","fixed"].includes(unit) || !["CLP","UF"].includes(currency) ||
      !Number.isFinite(rate) || rate < 0 || rate > 999999999 ||
      Number(rate.toFixed(currency === "UF" ? 2 : 0)) !== rate || typeof active !== "boolean") {
    return res.status(400).json({message: "Revisa el nombre, la moneda y la tarifa."});
  }
  const values = [name.trim(), currency, unit, rate, active];
  try {
    const {rows} = id
      ? await db.query(`UPDATE quote_catalog SET name=$1,currency=$2,unit=$3,rate=$4,active=$5
          WHERE id=$6 RETURNING *`, [...values,id])
      : await db.query(`INSERT INTO quote_catalog (name,currency,unit,rate,active)
          VALUES ($1,$2,$3,$4,$5) RETURNING *`, values);
    if (!rows.length) return res.status(404).json({message:"Servicio no encontrado."});
    res.status(id ? 200 : 201).json(rows[0]);
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({message:"Ya existe esa tarifa para este servicio."});
    if (error.code === "23514") return res.status(400).json({message:"Verifica la moneda y la tarifa. Los planes públicos requieren un precio fijo positivo en UF."});
    throw error;
  }
}
router.post("/", save);
router.put("/:id", save);
export default router;
