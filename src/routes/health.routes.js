import { Router } from "express";
import db from "../config/db.js";

const router = Router();

router.get("/", async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        NOW() AS database_time,
        current_database() AS database_name
    `);

    return res.status(200).json({
      success: true,
      message: "Portfolio API funcionando correctamente",
      database: {
        connected: true,
        name: result.rows[0].database_name,
        time: result.rows[0].database_time,
      },
    });
  } catch (error) {
    console.error("Error health check:", error);

    return res.status(500).json({
      success: false,
      message: "Error de conexión con la base de datos",
    });
  }
});

export default router;