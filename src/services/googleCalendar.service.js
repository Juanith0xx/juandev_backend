import { google } from "googleapis";

import db from "../config/db.js";
import crypto from "crypto";

import {
  encryptToken,
  decryptToken,
} from "../utils/tokenEncryption.js";

/* ============================================
   SCOPES
============================================ */

export const GOOGLE_CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar.freebusy",
  "https://www.googleapis.com/auth/calendar.events",
];

/* ============================================
   OAUTH CLIENT
============================================ */

export const createGoogleOAuthClient =
  () => {
    const {
      GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET,
      GOOGLE_REDIRECT_URI,
    } = process.env;

    if (
      !GOOGLE_CLIENT_ID ||
      !GOOGLE_CLIENT_SECRET ||
      !GOOGLE_REDIRECT_URI
    ) {
      throw new Error(
        "Faltan variables de entorno de Google OAuth"
      );
    }

    return new google.auth.OAuth2(
      GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET,
      GOOGLE_REDIRECT_URI
    );
  };

/* ============================================
   AUTHORIZATION URL
============================================ */

export const generateGoogleAuthUrl = ({
  state,
}) => {
  const oauth2Client =
    createGoogleOAuthClient();

  return oauth2Client.generateAuthUrl({
    access_type: "offline",

    prompt: "consent",

    include_granted_scopes: true,

    scope:
      GOOGLE_CALENDAR_SCOPES,

    state,
  });
};

/* ============================================
   EXCHANGE CODE
============================================ */

export const exchangeGoogleCode =
  async (code) => {
    const oauth2Client =
      createGoogleOAuthClient();

    const { tokens } =
      await oauth2Client.getToken(
        code
      );

    return tokens;
  };

/* ============================================
   SAVE CONNECTION
============================================ */

export const saveGoogleCalendarConnection =
  async ({
    userId,
    refreshToken,
    scope,
  }) => {
    if (!refreshToken) {
      throw new Error(
        "Google no entregó refresh_token"
      );
    }

    const encryptedRefreshToken =
      encryptToken(refreshToken);

    const calendarId =
      process.env
        .GOOGLE_CALENDAR_ID ||
      "primary";

    const result = await db.query(
      `
      INSERT INTO google_calendar_connections (
        user_id,
        calendar_id,
        refresh_token_encrypted,
        scope,
        is_active,
        connected_at
      )
      VALUES (
        $1,
        $2,
        $3,
        $4,
        TRUE,
        NOW()
      )

      ON CONFLICT (
        user_id,
        calendar_id
      )

      DO UPDATE SET
        refresh_token_encrypted =
          EXCLUDED.refresh_token_encrypted,

        scope =
          EXCLUDED.scope,

        is_active = TRUE,

        connected_at = NOW()

      RETURNING
        id,
        user_id,
        calendar_id,
        scope,
        is_active,
        connected_at
      `,
      [
        userId,
        calendarId,
        encryptedRefreshToken,
        scope || null,
      ]
    );

    return result.rows[0];
  };

/* ============================================
   GET CONNECTION
============================================ */

export const getGoogleCalendarConnection =
  async (userId) => {
    const calendarId =
      process.env
        .GOOGLE_CALENDAR_ID ||
      "primary";

    const result = await db.query(
      `
      SELECT *
      FROM google_calendar_connections
      WHERE user_id = $1
        AND calendar_id = $2
        AND is_active = TRUE
      LIMIT 1
      `,
      [
        userId,
        calendarId,
      ]
    );

    if (
      result.rows.length === 0
    ) {
      return null;
    }

    return result.rows[0];
  };

/* ============================================
   AUTHENTICATED CLIENT
============================================ */

export const getAuthenticatedGoogleClient =
  async (userId) => {
    const connection =
      await getGoogleCalendarConnection(
        userId
      );

    if (!connection) {
      throw new Error(
        "Google Calendar no está conectado"
      );
    }

    const refreshToken =
      decryptToken(
        connection.refresh_token_encrypted
      );

    const oauth2Client =
      createGoogleOAuthClient();

    oauth2Client.setCredentials({
      refresh_token: refreshToken,
    });

    return {
      oauth2Client,
      connection,
    };
  };

/* ============================================
   TEST CALENDAR CONNECTION
============================================ */

export const testGoogleCalendarConnection =
  async (userId) => {
    const {
      oauth2Client,
      connection,
    } =
      await getAuthenticatedGoogleClient(
        userId
      );

    const calendar =
      google.calendar({
        version: "v3",
        auth: oauth2Client,
      });

    const now = new Date();

    const end = new Date(
      now.getTime() +
        60 * 60 * 1000
    );

    await calendar.freebusy.query({
      requestBody: {
        timeMin:
          now.toISOString(),

        timeMax:
          end.toISOString(),

        timeZone:
          process.env
            .GOOGLE_CALENDAR_TIMEZONE ||
          "America/Santiago",

        items: [
          {
            id:
              connection.calendar_id,
          },
        ],
      },
    });

    await db.query(
      `
      UPDATE google_calendar_connections
      SET last_sync_at = NOW()
      WHERE id = $1
      `,
      [connection.id]
    );

    return true;
  };

  /* ============================================
   GET PRIMARY ACTIVE CONNECTION
============================================ */

export const getPrimaryGoogleCalendarConnection =
  async () => {
    const providerUserId =
      process.env
        .GOOGLE_CALENDAR_PROVIDER_USER_ID
        ?.trim() || null;

    const result = await db.query(
      `
      SELECT
        gcc.*
      FROM google_calendar_connections gcc

      INNER JOIN users u
        ON u.id = gcc.user_id

      WHERE gcc.is_active = TRUE
        AND u.is_active = TRUE
        AND u.role = 'ADMIN'::user_role

        AND (
          $1::uuid IS NULL
          OR gcc.user_id = $1::uuid
        )

      ORDER BY gcc.connected_at DESC
      LIMIT 1
      `,
      [providerUserId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0];
  };

/* ============================================
   AUTH CLIENT FROM CONNECTION
============================================ */

const getGoogleClientFromConnection = (
  connection
) => {
  const refreshToken =
    decryptToken(
      connection.refresh_token_encrypted
    );

  const oauth2Client =
    createGoogleOAuthClient();

  oauth2Client.setCredentials({
    refresh_token: refreshToken,
  });

  return oauth2Client;
};

/* ============================================
   GET LOCAL DAY UTC BOUNDS
============================================ */

const getDayBounds = async (
  date,
  timezone
) => {
  const result = await db.query(
    `
    SELECT
      (
        $1::date::timestamp
        AT TIME ZONE $2
      ) AS time_min,

      (
        ($1::date + 1)::timestamp
        AT TIME ZONE $2
      ) AS time_max
    `,
    [
      date,
      timezone,
    ]
  );

  return {
    timeMin:
      result.rows[0]
        .time_min
        .toISOString(),

    timeMax:
      result.rows[0]
        .time_max
        .toISOString(),
  };
};

/* ============================================
   ISO DATETIME TO LOCAL PARTS
============================================ */

const getLocalDateTimeParts = (
  isoDate,
  timezone
) => {
  const formatter =
    new Intl.DateTimeFormat(
      "en-US",
      {
        timeZone: timezone,

        year: "numeric",
        month: "2-digit",
        day: "2-digit",

        hour: "2-digit",
        minute: "2-digit",

        hourCycle: "h23",
      }
    );

  const parts =
    formatter.formatToParts(
      new Date(isoDate)
    );

  const values = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] =
        part.value;
    }
  }

  return {
    date:
      `${values.year}-${values.month}-${values.day}`,

    minutes:
      Number(values.hour) * 60 +
      Number(values.minute),
  };
};

/* ============================================
   CONVERT GOOGLE BUSY TO LOCAL MINUTES
============================================ */

const convertBusyToLocalWindow = ({
  start,
  end,
  date,
  timezone,
}) => {
  const localStart =
    getLocalDateTimeParts(
      start,
      timezone
    );

  const localEnd =
    getLocalDateTimeParts(
      end,
      timezone
    );

  let startMinutes =
    localStart.minutes;

  let endMinutes =
    localEnd.minutes;

  /*
    Event started previous day.
  */
  if (localStart.date < date) {
    startMinutes = 0;
  }

  /*
    Event ends next day.
  */
  if (localEnd.date > date) {
    endMinutes = 24 * 60;
  }

  return {
    start: startMinutes,
    end: endMinutes,
  };
};

/* ============================================
   GET GOOGLE CALENDAR BUSY WINDOWS
============================================ */

/* ============================================
   GET GOOGLE CALENDAR BUSY WINDOWS
============================================ */

export const getGoogleBusyWindows =
  async ({
    date,
    timezone =
      process.env
        .GOOGLE_CALENDAR_TIMEZONE ||
      "America/Santiago",
  }) => {
    const connection =
      await getPrimaryGoogleCalendarConnection();

    /*
      Google Calendar no configurado.
      La disponibilidad local puede seguir
      funcionando normalmente.
    */
    if (!connection) {
      return [];
    }

    try {
      const oauth2Client =
        getGoogleClientFromConnection(
          connection
        );

      const calendar =
        google.calendar({
          version: "v3",
          auth: oauth2Client,
        });

      const {
        timeMin,
        timeMax,
      } = await getDayBounds(
        date,
        timezone
      );

      const response =
        await calendar.freebusy.query({
          requestBody: {
            timeMin,
            timeMax,

            timeZone: timezone,

            items: [
              {
                id:
                  connection.calendar_id,
              },
            ],
          },
        });

      /* ======================================
         GOOGLE CALENDARS RESPONSE
      ====================================== */

      const calendars =
        response.data.calendars || {};

      const calendarKeys =
        Object.keys(calendars);

      /*
        Google puede devolver el calendario
        utilizando un identificador diferente
        del alias "primary".

        Primero intentamos el ID solicitado.
        Si no existe, utilizamos el primer
        calendario devuelto.
      */

      const calendarData =
        calendars[
          connection.calendar_id
        ] ||
        Object.values(calendars)[0] ||
        null;

      /* ======================================
         DEBUG DEVELOPMENT
      ====================================== */

      if (
        process.env.NODE_ENV ===
        "development"
      ) {
        console.log(
          "📅 GOOGLE FREEBUSY"
        );

        console.log(
          "Requested calendar:",
          connection.calendar_id
        );

        console.log(
          "Returned calendars:",
          calendarKeys
        );

        console.log(
          "Date:",
          date
        );

        console.log(
          "TimeMin:",
          timeMin
        );

        console.log(
          "TimeMax:",
          timeMax
        );

        console.log(
          "Calendar response:",
          calendarData
        );
      }

      /* ======================================
         NO CALENDAR DATA
      ====================================== */

      if (!calendarData) {
        console.warn(
          "Google Calendar no devolvió información FreeBusy"
        );

        return [];
      }

      /* ======================================
         GOOGLE ERRORS
      ====================================== */

      if (
        Array.isArray(
          calendarData.errors
        ) &&
        calendarData.errors.length > 0
      ) {
        console.error(
          "Google FreeBusy errors:",
          calendarData.errors
        );

        throw new Error(
          "Google Calendar devolvió un error consultando disponibilidad"
        );
      }

      /* ======================================
         BUSY PERIODS
      ====================================== */

      const busy =
        Array.isArray(
          calendarData.busy
        )
          ? calendarData.busy
          : [];

      if (
        process.env.NODE_ENV ===
        "development"
      ) {
        console.log(
          "Busy periods:",
          busy
        );
      }

      /* ======================================
         UPDATE LAST SYNC
      ====================================== */

      await db.query(
        `
        UPDATE google_calendar_connections
        SET last_sync_at = NOW()
        WHERE id = $1
        `,
        [connection.id]
      );

      /* ======================================
         CONVERT TO LOCAL MINUTES
      ====================================== */

      return busy
        .map((item) =>
          convertBusyToLocalWindow({
            start: item.start,
            end: item.end,
            date,
            timezone,
          })
        )
        .filter(
          (window) =>
            window.start <
            window.end
        );
    } catch (error) {
      console.error(
        "Error getGoogleBusyWindows:",
        error
      );

      /*
        Calendar ya está conectado.

        Si Google falla, es más seguro
        no ofrecer horas potencialmente
        ocupadas.
      */

      const calendarError =
        new Error(
          "No fue posible verificar Google Calendar en este momento"
        );

      calendarError.statusCode =
        503;

      throw calendarError;
    }
  };

  /* ============================================
   CREATE BOOKING EVENT + GOOGLE MEET
============================================ */

export const createGoogleCalendarBookingEvent =
  async ({
    userId,
    booking,
  }) => {
    if (!userId) {
      throw new Error(
        "No se pudo identificar al usuario de Google Calendar"
      );
    }

    if (!booking?.id) {
      throw new Error(
        "La reserva no es válida"
      );
    }

    const {
      oauth2Client,
      connection,
    } =
      await getAuthenticatedGoogleClient(
        userId
      );

    const calendar =
      google.calendar({
        version: "v3",
        auth: oauth2Client,
      });

    const timezone =
      booking.timezone ||
      process.env
        .GOOGLE_CALENDAR_TIMEZONE ||
      "America/Santiago";

    const bookingDate =
      booking.booking_date;

    const startTime =
      booking.start_time
        .toString()
        .slice(0, 5);

    const endTime =
      booking.end_time
        .toString()
        .slice(0, 5);

    /* ========================================
       DESCRIPTION
    ======================================== */

    const description = [
      `Servicio: ${
        booking.consulting_service_name ||
        "Asesoría"
      }`,

      `Cliente: ${booking.client_name}`,

      `Email: ${booking.client_email}`,

      booking.client_phone
        ? `Teléfono: ${booking.client_phone}`
        : null,

      booking.company_name
        ? `Empresa: ${booking.company_name}`
        : null,

      booking.duration_minutes
        ? `Duración: ${booking.duration_minutes} minutos`
        : null,

      booking.total_amount !== null &&
      booking.total_amount !== undefined
        ? `Monto: ${booking.currency} ${booking.total_amount}`
        : null,

      booking.client_message
        ? `Mensaje del cliente: ${booking.client_message}`
        : null,

      `Reserva ID: ${booking.id}`,
    ]
      .filter(Boolean)
      .join("\n");

    /* ========================================
       EVENT
    ======================================== */

    const requestBody = {
      summary: `${
        booking.consulting_service_name ||
        "Asesoría"
      } - ${booking.client_name}`,

      description,

      start: {
        dateTime:
          `${bookingDate}T${startTime}:00`,
        timeZone: timezone,
      },

      end: {
        dateTime:
          `${bookingDate}T${endTime}:00`,
        timeZone: timezone,
      },

      attendees: [
        {
          email:
            booking.client_email,
        },
      ],

      conferenceData: {
        createRequest: {
          requestId:
            crypto.randomUUID(),

          conferenceSolutionKey: {
            type: "hangoutsMeet",
          },
        },
      },
    };

    /* ========================================
       CREATE GOOGLE EVENT
    ======================================== */

    const response =
      await calendar.events.insert({
        calendarId:
          connection.calendar_id,

        conferenceDataVersion: 1,

        sendUpdates: "all",

        requestBody,
      });

    const event =
      response.data;

    const meetUrl =
      event.hangoutLink ||
      event.conferenceData?.entryPoints?.find(
        (entryPoint) =>
          entryPoint.entryPointType ===
          "video"
      )?.uri ||
      null;

    if (!event.id) {
      throw new Error(
        "Google Calendar no devolvió el ID del evento"
      );
    }

    /* ========================================
       LAST SYNC
    ======================================== */

    await db.query(
      `
      UPDATE google_calendar_connections
      SET last_sync_at = NOW()
      WHERE id = $1
      `,
      [connection.id]
    );

    return {
      event_id: event.id,

      meet_url: meetUrl,

      html_link:
        event.htmlLink || null,

      status:
        event.status || null,
    };
  };

  /* ============================================
   DELETE BOOKING EVENT
============================================ */

export const deleteGoogleCalendarBookingEvent =
  async ({
    userId,
    eventId,
  }) => {
    if (!userId) {
      throw new Error(
        "No se pudo identificar al usuario de Google Calendar"
      );
    }

    /*
      If the booking never reached Calendar,
      there is nothing to delete.
    */
    if (!eventId) {
      return {
        deleted: false,
        already_missing: true,
      };
    }

    const {
      oauth2Client,
      connection,
    } =
      await getAuthenticatedGoogleClient(
        userId
      );

    const calendar =
      google.calendar({
        version: "v3",
        auth: oauth2Client,
      });

    try {
      await calendar.events.delete({
        calendarId:
          connection.calendar_id,

        eventId,

        /*
          Notify attendees that the
          appointment was cancelled.
        */
        sendUpdates: "all",
      });
    } catch (error) {
      /*
        If somebody manually deleted the
        event from Google Calendar before
        the booking was cancelled here,
        Google may return 404.

        Locally we can consider it already
        deleted and continue.
      */

      const statusCode =
        error?.response?.status ||
        error?.code;

      if (
        Number(statusCode) !== 404
      ) {
        console.error(
          "Error deleting Google Calendar event:",
          error
        );

        const calendarError =
          new Error(
            "No fue posible eliminar el evento de Google Calendar"
          );

        calendarError.statusCode =
          503;

        throw calendarError;
      }
    }

    /* ========================================
       UPDATE CONNECTION SYNC
    ======================================== */

    await db.query(
      `
      UPDATE google_calendar_connections
      SET last_sync_at = NOW()
      WHERE id = $1
      `,
      [connection.id]
    );

    return {
      deleted: true,
      already_missing: false,
    };
  };

/* ============================================
   DISCONNECT GOOGLE CALENDAR
============================================ */

export const disconnectGoogleCalendar =
  async (userId) => {
    const connection =
      await getGoogleCalendarConnection(
        userId
      );

    if (!connection) {
      return {
        disconnected: false,
        revoked: false,
        already_disconnected: true,
      };
    }

    let revoked = false;

    try {
      const refreshToken =
        decryptToken(
          connection.refresh_token_encrypted
        );

      const oauth2Client =
        createGoogleOAuthClient();

      await oauth2Client.revokeToken(
        refreshToken
      );

      revoked = true;
    } catch (error) {
      /*
        La desconexión local no debe quedar
        bloqueada si Google ya revocó/invalidó
        el token o si la revocación remota falla.

        Eliminamos igualmente la conexión local
        para evitar que el backend siga usando
        credenciales que el administrador decidió
        desconectar.
      */
      console.error(
        "Error revocando token de Google Calendar:",
        error?.message || error
      );
    }

    await db.query(
      `
      DELETE FROM google_calendar_connections
      WHERE id = $1
      `,
      [connection.id]
    );

    return {
      disconnected: true,
      revoked,
      already_disconnected: false,
    };
  };
