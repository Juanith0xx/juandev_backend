import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import db from "../config/db.js";

/* ============================================
   LOGIN
============================================ */

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    /* --------------------------------------------
       VALIDACIONES
    -------------------------------------------- */

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email y contraseña son obligatorios",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    /* --------------------------------------------
       BUSCAR USUARIO
    -------------------------------------------- */

    const result = await db.query(
      `
      SELECT
        id,
        first_name,
        last_name,
        email,
        password_hash,
        role,
        is_active
      FROM users
      WHERE LOWER(email) = $1
      LIMIT 1
      `,
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Credenciales incorrectas",
      });
    }

    const user = result.rows[0];

    /* --------------------------------------------
       VERIFICAR ESTADO
    -------------------------------------------- */

    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: "Usuario deshabilitado",
      });
    }

    /* --------------------------------------------
       VALIDAR PASSWORD
    -------------------------------------------- */

    const passwordIsValid = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordIsValid) {
      return res.status(401).json({
        success: false,
        message: "Credenciales incorrectas",
      });
    }

    /* --------------------------------------------
       GENERAR JWT
    -------------------------------------------- */

    const token = jwt.sign(
      {
        id: user.id,
        role: user.role,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRES_IN || "8h",
      }
    );

    /* --------------------------------------------
       ACTUALIZAR ÚLTIMO LOGIN
    -------------------------------------------- */

    await db.query(
      `
      UPDATE users
      SET last_login_at = NOW()
      WHERE id = $1
      `,
      [user.id]
    );

    /* --------------------------------------------
       RESPONSE
    -------------------------------------------- */

    return res.status(200).json({
      success: true,
      message: "Inicio de sesión correcto",
      token,
      user: {
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Error login:", error);

    return res.status(500).json({
      success: false,
      message: "Error interno del servidor",
    });
  }
};

/* ============================================
   GET CURRENT USER
============================================ */

export const getMe = async (req, res) => {
  try {
    const result = await db.query(
      `
      SELECT
        id,
        first_name,
        last_name,
        email,
        role,
        is_active,
        last_login_at,
        created_at
      FROM users
      WHERE id = $1
      LIMIT 1
      `,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Usuario no encontrado",
      });
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: "Usuario deshabilitado",
      });
    }

    return res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    console.error("Error getMe:", error);

    return res.status(500).json({
      success: false,
      message: "Error interno del servidor",
    });
  }
};