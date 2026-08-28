import db from "../config/db.js";

import {
  generateAvailableSlots,
} from "../services/availability.service.js";

import {
  createGoogleCalendarBookingEvent,
  deleteGoogleCalendarBookingEvent,
} from "../services/googleCalendar.service.js";

const VALID_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "REJECTED",
  "NO_SHOW",
];

/* ============================================
   BOOKING STATUS WORKFLOW
============================================ */

const BOOKING_STATUS_TRANSITIONS = {
  PENDING: [
    "CONFIRMED",
    "CANCELLED",
    "REJECTED",
  ],

  CONFIRMED: [
    "COMPLETED",
    "CANCELLED",
    "REJECTED",
    "NO_SHOW",
  ],

  CANCELLED: [
    "CONFIRMED",
  ],

  REJECTED: [
    "CONFIRMED",
  ],

  COMPLETED: [],

  NO_SHOW: [],
};

/* ============================================
   HELPERS
============================================ */

const normalizeNullable = (value) => {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return null;
  }

  return typeof value === "string"
    ? value.trim()
    : value;
};

const normalizeTime = (value) => {
  if (!value) {
    return null;
  }

  const parts = value.split(":");

  if (parts.length < 2) {
    return null;
  }

  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);

  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }

  return `${String(hours).padStart(
    2,
    "0"
  )}:${String(minutes).padStart(2, "0")}`;
};


/* ============================================
   VALIDATE STATUS TRANSITION
============================================ */

const canTransitionBookingStatus = (
  currentStatus,
  nextStatus
) => {
  const allowedTransitions =
    BOOKING_STATUS_TRANSITIONS[
      currentStatus
    ] || [];

  return allowedTransitions.includes(
    nextStatus
  );
};

/* ============================================
   PUBLIC - CREATE BOOKING
============================================ */

export const createBooking = async (
  req,
  res
) => {
  try {
    const {
      consulting_service_id,
      client_name,
      client_email,
      client_phone,
      company_name,
      booking_date,
      start_time,
      duration_minutes,
      client_message,
    } = req.body;

    /* ----------------------------------------
       BASIC VALIDATION
    ---------------------------------------- */

    if (!consulting_service_id) {
      return res.status(400).json({
        success: false,
        message:
          "Debes seleccionar una consultoría",
      });
    }

    if (!client_name?.trim()) {
      return res.status(400).json({
        success: false,
        message:
          "El nombre del cliente es obligatorio",
      });
    }

    if (!client_email?.trim()) {
      return res.status(400).json({
        success: false,
        message:
          "El email es obligatorio",
      });
    }

    const normalizedEmail = client_email
      .trim()
      .toLowerCase();

    const emailRegex =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message:
          "El email no es válido",
      });
    }

    if (!booking_date) {
      return res.status(400).json({
        success: false,
        message:
          "La fecha de la reserva es obligatoria",
      });
    }

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(
        booking_date
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "La fecha debe utilizar formato YYYY-MM-DD",
      });
    }

    const normalizedStartTime =
      normalizeTime(start_time);

    if (!normalizedStartTime) {
      return res.status(400).json({
        success: false,
        message:
          "La hora de inicio no es válida",
      });
    }

    const duration = Number(
      duration_minutes
    );

    if (!Number.isInteger(duration)) {
      return res.status(400).json({
        success: false,
        message:
          "La duración debe ser un número entero",
      });
    }

    /* ========================================
       GET REAL AVAILABILITY
    ======================================== */

    const availability =
      await generateAvailableSlots({
        consultingServiceId:
          consulting_service_id,

        date: booking_date,

        durationMinutes: duration,
      });

    /* ========================================
       CHECK SELECTED SLOT
    ======================================== */

    const selectedSlot =
      availability.slots.find(
        (slot) =>
          slot.start_time ===
          normalizedStartTime
      );

    if (!selectedSlot) {
      return res.status(409).json({
        success: false,
        message:
          "El horario seleccionado ya no está disponible",
      });
    }

    const service =
      availability.service;

    /* ========================================
       INSERT BOOKING
    ======================================== */

    const result = await db.query(
      `
      INSERT INTO bookings (
        consulting_service_id,

        client_name,
        client_email,
        client_phone,
        company_name,

        booking_date,
        start_time,
        end_time,
        timezone,
        duration_minutes,

        hourly_rate_at_booking,
        minimum_duration_minutes_at_booking,
        billing_increment_minutes_at_booking,
        currency,
        total_amount,

        status,

        client_message
      )
      VALUES (
        $1,
        $2,
        $3,
        $4,
        $5,

        $6,
        $7,
        $8,
        $9,
        $10,

        $11,
        $12,
        $13,
        $14,
        $15,

        'PENDING'::booking_status,

        $16
      )
      RETURNING
        id,
        consulting_service_id,
        client_name,
        client_email,
        client_phone,
        company_name,
        booking_date,
        start_time,
        end_time,
        timezone,
        duration_minutes,
        hourly_rate_at_booking,
        currency,
        total_amount,
        status,
        client_message,
        created_at
      `,
      [
        service.id,

        client_name.trim(),
        normalizedEmail,
        normalizeNullable(client_phone),
        normalizeNullable(company_name),

        booking_date,
        selectedSlot.start_time,
        selectedSlot.end_time,
        availability.timezone,
        duration,

        Number(service.hourly_rate),

        service.minimum_duration_minutes,

        service.billing_increment_minutes,

        service.currency,

        availability.total_amount,

        normalizeNullable(
          client_message
        ),
      ]
    );

    return res.status(201).json({
      success: true,

      message:
        "Reserva enviada correctamente. Queda pendiente de confirmación.",

      booking: {
        ...result.rows[0],

        consulting_service: {
          id: service.id,
          name: service.name,
          slug: service.slug,
        },
      },
    });
  } catch (error) {
    console.error(
      "Error createBooking:",
      error
    );

    /*
      PostgreSQL exclusion constraint:
      another active booking overlaps.
    */
    if (error.code === "23P01") {
      return res.status(409).json({
        success: false,
        message:
          "El horario seleccionado acaba de ser reservado. Selecciona otro horario.",
      });
    }

    return res
      .status(error.statusCode || 500)
      .json({
        success: false,

        message:
          error.message ||
          "Error creando reserva",
      });
  }
};

/* ============================================
   ADMIN - GET ALL BOOKINGS
============================================ */

export const getAdminBookings = async (
  req,
  res
) => {
  try {
    const {
      status,
      date,
      consulting_service_id,
    } = req.query;

    const conditions = [];
    const params = [];

    if (status) {
      const normalizedStatus = status
        .trim()
        .toUpperCase();

      if (
        !VALID_STATUSES.includes(
          normalizedStatus
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Estado de reserva inválido",
        });
      }

      params.push(normalizedStatus);

      conditions.push(
        `b.status = $${params.length}::booking_status`
      );
    }

    if (date) {
      params.push(date);

      conditions.push(
        `b.booking_date = $${params.length}::date`
      );
    }

    if (consulting_service_id) {
      params.push(
        consulting_service_id
      );

      conditions.push(
        `b.consulting_service_id = $${params.length}`
      );
    }

    let query = `
      SELECT
        b.*,

        json_build_object(
          'id', cs.id,
          'name', cs.name,
          'slug', cs.slug,
          'mode', cs.mode
        ) AS consulting_service

      FROM bookings b

      INNER JOIN consulting_services cs
        ON cs.id =
        b.consulting_service_id
    `;

    if (conditions.length > 0) {
      query += `
        WHERE ${conditions.join(
          " AND "
        )}
      `;
    }

    query += `
      ORDER BY
        b.booking_date DESC,
        b.start_time ASC,
        b.created_at DESC
    `;

    const result = await db.query(
      query,
      params
    );

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      bookings: result.rows,
    });
  } catch (error) {
    console.error(
      "Error getAdminBookings:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error obteniendo reservas",
    });
  }
};

/* ============================================
   ADMIN - GET BOOKING BY ID
============================================ */

export const getAdminBookingById = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      SELECT
        b.*,

        json_build_object(
          'id', cs.id,
          'name', cs.name,
          'slug', cs.slug,
          'mode', cs.mode,
          'location_text',
            cs.location_text
        ) AS consulting_service

      FROM bookings b

      INNER JOIN consulting_services cs
        ON cs.id =
        b.consulting_service_id

      WHERE b.id = $1

      LIMIT 1
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Reserva no encontrada",
      });
    }

    return res.status(200).json({
      success: true,
      booking: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error getAdminBookingById:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error obteniendo reserva",
    });
  }
};

/* ============================================
   ADMIN - UPDATE NOTES
============================================ */

export const updateBooking = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const currentResult = await db.query(
      `
      SELECT *
      FROM bookings
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (
      currentResult.rows.length === 0
    ) {
      return res.status(404).json({
        success: false,
        message:
          "Reserva no encontrada",
      });
    }

    const current =
      currentResult.rows[0];

    const result = await db.query(
      `
      UPDATE bookings
      SET
        admin_notes = $1
      WHERE id = $2
      RETURNING *
      `,
      [
        req.body.admin_notes !==
        undefined
          ? normalizeNullable(
              req.body.admin_notes
            )
          : current.admin_notes,

        id,
      ]
    );

    return res.status(200).json({
      success: true,
      message:
        "Reserva actualizada correctamente",
      booking: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error updateBooking:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error actualizando reserva",
    });
  }
};

export const updateBookingStatus = async (
  req,
  res
) => {
  let client = null;

  try {
    const { id } = req.params;
    const { status } = req.body;

    /* ========================================
       VALIDATION
    ======================================== */

    if (!status) {
      return res.status(400).json({
        success: false,
        message:
          "El estado es obligatorio",
      });
    }

    const normalizedStatus = status
      .trim()
      .toUpperCase();

    if (
      !VALID_STATUSES.includes(
        normalizedStatus
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Estado de reserva inválido",
      });
    }

    /* ========================================
       TRANSACTION
    ======================================== */

    client =
      await db.connect();

    await client.query(
      "BEGIN"
    );

    /* ========================================
       GET CURRENT BOOKING + LOCK
    ======================================== */

    const currentResult =
      await client.query(
        `
        SELECT
          b.*,

          cs.name
            AS consulting_service_name,

          cs.slug
            AS consulting_service_slug,

          cs.mode
            AS consulting_service_mode,

          cs.location_text
            AS consulting_service_location

        FROM bookings b

        INNER JOIN consulting_services cs
          ON cs.id =
          b.consulting_service_id

        WHERE b.id = $1

        LIMIT 1

        FOR UPDATE OF b
        `,
        [id]
      );

    /* ========================================
       NOT FOUND
    ======================================== */

    if (
      currentResult.rows.length === 0
    ) {
      await client.query(
        "ROLLBACK"
      );

      client.release();
      client = null;

      return res.status(404).json({
        success: false,
        message:
          "Reserva no encontrada",
      });
    }

    const current =
      currentResult.rows[0];

    /* ========================================
       SAME STATUS

       Avoid unnecessary Google operations.
    ======================================== */

    if (
      current.status ===
      normalizedStatus
    ) {
      await client.query(
        "ROLLBACK"
      );

      client.release();
      client = null;

      return res.status(200).json({
        success: true,

        message:
          "La reserva ya se encuentra en ese estado",

        booking: current,
      });
    }


    /* ========================================
       VALIDATE STATUS WORKFLOW
    ======================================== */

    const transitionAllowed =
      canTransitionBookingStatus(
        current.status,
        normalizedStatus
      );

    if (!transitionAllowed) {
      await client.query(
        "ROLLBACK"
      );

      client.release();
      client = null;

      return res.status(409).json({
        success: false,

        message:
          `No se permite cambiar una reserva de ${current.status} a ${normalizedStatus}`,

        current_status:
          current.status,

        requested_status:
          normalizedStatus,

        allowed_transitions:
          BOOKING_STATUS_TRANSITIONS[
            current.status
          ] || [],
      });
    }

    /* ========================================
       REMOVE GOOGLE CALENDAR EVENT

       CANCELLED and REJECTED bookings
       must no longer occupy Google Calendar.

       If Google fails, the transaction
       will rollback and the booking
       remains in its previous state.
    ======================================== */

    const shouldRemoveGoogleEvent =
      [
        "CANCELLED",
        "REJECTED",
      ].includes(
        normalizedStatus
      );

    if (
      shouldRemoveGoogleEvent &&
      current.google_calendar_event_id
    ) {
      await deleteGoogleCalendarBookingEvent(
        {
          userId:
            req.user.id,

          eventId:
            current.google_calendar_event_id,
        }
      );
    }

    /* ========================================
       UPDATE STATUS
    ======================================== */

    const statusResult =
      await client.query(
        `
        UPDATE bookings
        SET
          status =
            $1::booking_status,

          confirmed_at = CASE
            WHEN
              $1::booking_status =
              'CONFIRMED'::booking_status
              AND confirmed_at IS NULL
            THEN NOW()
            ELSE confirmed_at
          END,

          cancelled_at = CASE
            WHEN
              $1::booking_status =
              'CANCELLED'::booking_status
              AND cancelled_at IS NULL
            THEN NOW()
            ELSE cancelled_at
          END,

          completed_at = CASE
            WHEN
              $1::booking_status =
              'COMPLETED'::booking_status
              AND completed_at IS NULL
            THEN NOW()
            ELSE completed_at
          END,

          rejected_at = CASE
            WHEN
              $1::booking_status =
              'REJECTED'::booking_status
              AND rejected_at IS NULL
            THEN NOW()
            ELSE rejected_at
          END,

          no_show_at = CASE
            WHEN
              $1::booking_status =
              'NO_SHOW'::booking_status
              AND no_show_at IS NULL
            THEN NOW()
            ELSE no_show_at
          END

        WHERE id = $2

        RETURNING *
        `,
        [
          normalizedStatus,
          id,
        ]
      );

    let booking =
      statusResult.rows[0];

    /* ========================================
       CLEAR GOOGLE DATA

       When a booking is CANCELLED or
       REJECTED and had a Google event,
       clear the local Google references.
    ======================================== */

    if (
      shouldRemoveGoogleEvent &&
      current.google_calendar_event_id
    ) {
      const clearGoogleResult =
        await client.query(
          `
          UPDATE bookings
          SET
            google_calendar_event_id =
              NULL,

            google_meet_url =
              NULL,

            calendar_synced_at =
              NOW()

          WHERE id = $1

          RETURNING *
          `,
          [id]
        );

      booking =
        clearGoogleResult.rows[0];
    }

    /* ========================================
       GOOGLE CALENDAR + GOOGLE MEET

       Only for CONFIRMED bookings that
       do not already have an event.
    ======================================== */

    if (
      normalizedStatus ===
        "CONFIRMED" &&
      !current.google_calendar_event_id
    ) {
      const googleEvent =
        await createGoogleCalendarBookingEvent(
          {
            userId:
              req.user.id,

            booking: {
              ...booking,

              consulting_service_name:
                current.consulting_service_name,

              consulting_service_slug:
                current.consulting_service_slug,

              consulting_service_mode:
                current.consulting_service_mode,

              consulting_service_location:
                current.consulting_service_location,
            },
          }
        );

      /* ======================================
         SAVE GOOGLE DATA
      ====================================== */

      const calendarResult =
        await client.query(
          `
          UPDATE bookings
          SET
            google_calendar_event_id =
              $1,

            google_meet_url =
              $2,

            calendar_synced_at =
              NOW()

          WHERE id = $3

          RETURNING *
          `,
          [
            googleEvent.event_id,
            googleEvent.meet_url,
            id,
          ]
        );

      booking =
        calendarResult.rows[0];
    }

    /* ========================================
       COMMIT
    ======================================== */

    await client.query(
      "COMMIT"
    );

    client.release();
    client = null;

    /* ========================================
       RESPONSE MESSAGE
    ======================================== */

    let message =
      "Estado de la reserva actualizado correctamente";

    if (
      normalizedStatus ===
      "CONFIRMED"
    ) {
      if (
        booking.google_calendar_event_id
      ) {
        message =
          "Reserva confirmada y sincronizada con Google Calendar correctamente";
      } else {
        message =
          "Reserva confirmada correctamente";
      }
    }

    if (
      normalizedStatus ===
      "CANCELLED"
    ) {
      if (
        current.google_calendar_event_id
      ) {
        message =
          "Reserva cancelada y eliminada de Google Calendar correctamente";
      } else {
        message =
          "Reserva cancelada correctamente";
      }
    }

    if (
      normalizedStatus ===
      "REJECTED"
    ) {
      if (
        current.google_calendar_event_id
      ) {
        message =
          "Reserva rechazada y eliminada de Google Calendar correctamente";
      } else {
        message =
          "Reserva rechazada correctamente";
      }
    }

    if (
      normalizedStatus ===
      "COMPLETED"
    ) {
      message =
        "Reserva marcada como completada correctamente";
    }

    if (
      normalizedStatus ===
      "NO_SHOW"
    ) {
      message =
        "Reserva marcada como no asistida correctamente";
    }

    return res.status(200).json({
      success: true,

      message,

      booking,
    });
  } catch (error) {
    /* ========================================
       ROLLBACK
    ======================================== */

    if (client) {
      try {
        await client.query(
          "ROLLBACK"
        );
      } catch (rollbackError) {
        console.error(
          "Error rollback updateBookingStatus:",
          rollbackError
        );
      }

      client.release();
      client = null;
    }

    console.error(
      "Error updateBookingStatus:",
      error
    );

    /* ========================================
       BOOKING OVERLAP
    ======================================== */

    if (error.code === "23P01") {
      return res.status(409).json({
        success: false,

        message:
          "No se puede activar esta reserva porque el horario ya está ocupado.",
      });
    }

    /* ========================================
       GOOGLE CALENDAR ERROR
    ======================================== */

    if (
      error.statusCode === 503
    ) {
      return res.status(503).json({
        success: false,

        message:
          error.message ||
          "No fue posible sincronizar la reserva con Google Calendar",
      });
    }

    /* ========================================
       GENERIC ERROR
    ======================================== */

    return res.status(500).json({
      success: false,

      message:
        error.message ||
        "Error actualizando estado de reserva",
    });
  }
};