import jwt from "jsonwebtoken";

import {
  generateGoogleAuthUrl,
  exchangeGoogleCode,
  saveGoogleCalendarConnection,
  getGoogleCalendarConnection,
  testGoogleCalendarConnection,
  disconnectGoogleCalendar,
} from "../services/googleCalendar.service.js";

/* ============================================
   GENERATE OAUTH URL
============================================ */

export const getGoogleOAuthUrl = async (
  req,
  res
) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({
        success: false,
        message:
          "Usuario no autenticado",
      });
    }

    const state = jwt.sign(
      {
        userId: req.user.id,
        purpose:
          "google_calendar_oauth",
      },

      process.env.JWT_SECRET,

      {
        expiresIn: "10m",
      }
    );

    const url =
      generateGoogleAuthUrl({
        state,
      });

    return res.status(200).json({
      success: true,
      authorization_url: url,
    });
  } catch (error) {
    console.error(
      "Error getGoogleOAuthUrl:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error generando autorización de Google",
    });
  }
};

/* ============================================
   OAUTH CALLBACK
============================================ */

export const googleOAuthCallback = async (
  req,
  res
) => {
  try {
    const {
      code,
      state,
      error: googleError,
    } = req.query;

    if (googleError) {
      return res
        .status(400)
        .send(`
          <h2>Autorización cancelada</h2>
          <p>Google no autorizó la conexión con Calendar.</p>
        `);
    }

    if (!code || !state) {
      return res
        .status(400)
        .send(`
          <h2>Error</h2>
          <p>Faltan parámetros OAuth.</p>
        `);
    }

    let payload;

    try {
      payload = jwt.verify(
        state,
        process.env.JWT_SECRET
      );
    } catch {
      return res
        .status(400)
        .send(`
          <h2>Error</h2>
          <p>El estado OAuth es inválido o expiró.</p>
        `);
    }

    if (
      payload.purpose !==
      "google_calendar_oauth"
    ) {
      return res
        .status(400)
        .send(`
          <h2>Error</h2>
          <p>Estado OAuth inválido.</p>
        `);
    }

    const tokens =
      await exchangeGoogleCode(
        code
      );

    if (!tokens.refresh_token) {
      return res
        .status(400)
        .send(`
          <h2>No se recibió refresh token</h2>
          <p>
            Vuelve a iniciar la conexión
            con Google Calendar.
          </p>
        `);
    }

    await saveGoogleCalendarConnection({
      userId:
        payload.userId,

      refreshToken:
        tokens.refresh_token,

      scope:
        tokens.scope,
    });

    await testGoogleCalendarConnection(
      payload.userId
    );

    return res
      .status(200)
      .send(`
        <!DOCTYPE html>
        <html lang="es">
          <head>
            <meta charset="UTF-8" />
            <title>Google Calendar conectado</title>
          </head>
          <body>
            <h2>
              Google Calendar conectado correctamente
            </h2>
            <p>
              Ya puedes cerrar esta ventana.
            </p>
          </body>
        </html>
      `);
  } catch (error) {
    console.error(
      "Error googleOAuthCallback:",
      error
    );

    return res
      .status(500)
      .send(`
        <h2>Error conectando Google Calendar</h2>
        <p>
          Revisa la consola del backend.
        </p>
      `);
  }
};

/* ============================================
   STATUS
============================================ */

export const getGoogleCalendarStatus =
  async (req, res) => {
    try {
      const connection =
        await getGoogleCalendarConnection(
          req.user.id
        );

      if (!connection) {
        return res.status(200).json({
          success: true,
          connected: false,
        });
      }

      return res.status(200).json({
        success: true,

        connected: true,

        calendar_id:
          connection.calendar_id,

        scope:
          connection.scope,

        connected_at:
          connection.connected_at,

        last_sync_at:
          connection.last_sync_at,
      });
    } catch (error) {
      console.error(
        "Error getGoogleCalendarStatus:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Error obteniendo estado de Google Calendar",
      });
    }
  };

/* ============================================
   TEST CONNECTION
============================================ */

export const testGoogleCalendar = async (
  req,
  res
) => {
  try {
    await testGoogleCalendarConnection(
      req.user.id
    );

    return res.status(200).json({
      success: true,
      message:
        "Conexión con Google Calendar correcta",
    });
  } catch (error) {
    console.error(
      "Error testGoogleCalendar:",
      error
    );

    return res
      .status(
        error.statusCode || 500
      )
      .json({
        success: false,
        message:
          error.message ||
          "Error probando Google Calendar",
      });
  }
};

/* ============================================
   DISCONNECT
============================================ */

export const disconnectGoogleCalendarController =
  async (req, res) => {
    try {
      const result =
        await disconnectGoogleCalendar(
          req.user.id
        );

      return res.status(200).json({
        success: true,
        message:
          result.already_disconnected
            ? "Google Calendar ya se encontraba desconectado"
            : "Google Calendar desconectado correctamente",
        ...result,
      });
    } catch (error) {
      console.error(
        "Error disconnectGoogleCalendarController:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Error desconectando Google Calendar",
      });
    }
  };
