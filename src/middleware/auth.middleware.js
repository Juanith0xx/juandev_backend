import jwt from "jsonwebtoken";
import db from "../config/db.js";

export const authMiddleware = async (
  req,
  res,
  next
) => {
  try {
    const authorization =
      req.headers.authorization;

    if (!authorization) {
      return res.status(401).json({
        success: false,
        message:
          "Token de autenticación requerido",
      });
    }

    const [scheme, token] =
      authorization.split(" ");

    if (
      scheme !== "Bearer" ||
      !token
    ) {
      return res.status(401).json({
        success: false,
        message:
          "Formato de token inválido",
      });
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    if (!decoded?.id) {
      return res.status(401).json({
        success: false,
        message: "Token inválido",
      });
    }

    /*
      Validamos el usuario contra PostgreSQL en cada
      request privada. Así, si el administrador se
      desactiva o cambia de rol, un JWT antiguo no
      mantiene acceso hasta expirar.
    */
    const result = await db.query(
      `
      SELECT
        id,
        role,
        is_active
      FROM users
      WHERE id = $1
      LIMIT 1
      `,
      [decoded.id]
    );

    if (
      result.rows.length === 0
    ) {
      return res.status(401).json({
        success: false,
        message:
          "Usuario de sesión no encontrado",
      });
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message:
          "Usuario deshabilitado",
      });
    }

    req.user = {
      id: user.id,
      role: user.role,
    };

    next();
  } catch (error) {
    if (
      error.name ===
      "TokenExpiredError"
    ) {
      return res.status(401).json({
        success: false,
        message: "Token expirado",
      });
    }

    if (
      error.name ===
      "JsonWebTokenError"
    ) {
      return res.status(401).json({
        success: false,
        message: "Token inválido",
      });
    }

    console.error(
      "Error authMiddleware:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error de autenticación",
    });
  }
};
