import db from "../config/db.js";

const VALID_TYPES = [
  "BLOCKED",
  "AVAILABLE",
];

const VALID_SLOT_INTERVALS = [
  15,
  30,
  60,
];

/* ============================================
   PUBLIC - GET BY DATE
============================================ */

export const getPublicAvailabilityExceptions = async (
  req,
  res
) => {
  try {
    const { date } = req.query;

    let query = `
      SELECT
        id,
        exception_date,
        exception_type,
        start_time,
        end_time,
        timezone,
        slot_interval_minutes,
        repeats_yearly
      FROM availability_exceptions
      WHERE is_active = TRUE
    `;

    const params = [];

    if (date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({
          success: false,
          message:
            "La fecha debe utilizar formato YYYY-MM-DD",
        });
      }

      query += `
        AND (
          exception_date = $1::date

          OR (
            repeats_yearly = TRUE

            AND EXTRACT(
              MONTH FROM exception_date
            ) =
            EXTRACT(
              MONTH FROM $1::date
            )

            AND EXTRACT(
              DAY FROM exception_date
            ) =
            EXTRACT(
              DAY FROM $1::date
            )
          )
        )
      `;

      params.push(date);
    }

    query += `
      ORDER BY
        exception_date ASC,
        start_time ASC NULLS FIRST
    `;

    const result = await db.query(
      query,
      params
    );

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      availability_exceptions: result.rows,
    });
  } catch (error) {
    console.error(
      "Error getPublicAvailabilityExceptions:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error obteniendo excepciones de disponibilidad",
    });
  }
};

/* ============================================
   ADMIN - GET ALL
============================================ */

export const getAdminAvailabilityExceptions = async (
  req,
  res
) => {
  try {
    const result = await db.query(`
      SELECT *
      FROM availability_exceptions
      ORDER BY
        exception_date DESC,
        start_time ASC NULLS FIRST
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      availability_exceptions: result.rows,
    });
  } catch (error) {
    console.error(
      "Error getAdminAvailabilityExceptions:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error obteniendo excepciones de disponibilidad",
    });
  }
};

/* ============================================
   ADMIN - GET BY ID
============================================ */

export const getAdminAvailabilityExceptionById = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      SELECT *
      FROM availability_exceptions
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Excepción de disponibilidad no encontrada",
      });
    }

    return res.status(200).json({
      success: true,
      availability_exception:
        result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error getAdminAvailabilityExceptionById:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error obteniendo excepción de disponibilidad",
    });
  }
};

/* ============================================
   ADMIN - CREATE
============================================ */

export const createAvailabilityException = async (
  req,
  res
) => {
  try {
    const {
      exception_date,
      exception_type,
      start_time,
      end_time,
      timezone,
      slot_interval_minutes,
      reason,
      is_active,
      repeats_yearly,
    } = req.body;

    if (!exception_date) {
      return res.status(400).json({
        success: false,
        message:
          "La fecha de la excepción es obligatoria",
      });
    }

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(
        exception_date
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "La fecha debe utilizar formato YYYY-MM-DD",
      });
    }

    if (!exception_type) {
      return res.status(400).json({
        success: false,
        message:
          "El tipo de excepción es obligatorio",
      });
    }

    const normalizedType =
      exception_type.trim().toUpperCase();

    if (
      !VALID_TYPES.includes(
        normalizedType
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Tipo de excepción inválido",
      });
    }

    const slotInterval =
      slot_interval_minutes !== undefined
        ? Number(slot_interval_minutes)
        : 30;

    if (
      !VALID_SLOT_INTERVALS.includes(
        slotInterval
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "El intervalo debe ser de 15, 30 o 60 minutos",
      });
    }

    /* ========================================
       VALIDATE TIMES
    ======================================== */

    if (normalizedType === "AVAILABLE") {
      if (!start_time || !end_time) {
        return res.status(400).json({
          success: false,
          message:
            "Una disponibilidad excepcional requiere hora de inicio y término",
        });
      }
    }

    const hasStart = Boolean(start_time);
    const hasEnd = Boolean(end_time);

    if (hasStart !== hasEnd) {
      return res.status(400).json({
        success: false,
        message:
          "Debes indicar ambas horas o ninguna",
      });
    }

    if (
      hasStart &&
      start_time >= end_time
    ) {
      return res.status(400).json({
        success: false,
        message:
          "La hora de inicio debe ser anterior a la hora de término",
      });
    }

    const result = await db.query(
      `
      INSERT INTO availability_exceptions (
        exception_date,
        exception_type,
        start_time,
        end_time,
        timezone,
        slot_interval_minutes,
        reason,
        is_active,
        repeats_yearly
      )
      VALUES (
        $1,
        $2::availability_exception_type,
        $3,
        $4,
        $5,
        $6,
        $7,
        $8,
        $9
      )
      RETURNING *
      `,
      [
        exception_date,
        normalizedType,
        start_time || null,
        end_time || null,
        timezone?.trim() ||
          "America/Santiago",
        slotInterval,
        reason?.trim() || null,
        is_active !== undefined
          ? Boolean(is_active)
          : true,

        repeats_yearly !== undefined
          ? Boolean(repeats_yearly)
          : false,
      ]
    );

    return res.status(201).json({
      success: true,
      message:
        "Excepción de disponibilidad creada correctamente",
      availability_exception:
        result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error createAvailabilityException:",
      error
    );

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "Ya existe una excepción idéntica para esa fecha",
      });
    }

    if (error.code === "23514") {
      return res.status(400).json({
        success: false,
        message:
          "La excepción no cumple las reglas de disponibilidad",
      });
    }

    return res.status(500).json({
      success: false,
      message:
        "Error creando excepción de disponibilidad",
    });
  }
};

/* ============================================
   ADMIN - UPDATE
============================================ */

export const updateAvailabilityException = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const currentResult = await db.query(
      `
      SELECT *
      FROM availability_exceptions
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (currentResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Excepción de disponibilidad no encontrada",
      });
    }

    const current = currentResult.rows[0];

    const exceptionDate =
      req.body.exception_date !== undefined
        ? req.body.exception_date
        : current.exception_date;

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(
        exceptionDate
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "La fecha debe utilizar formato YYYY-MM-DD",
      });
    }

    const exceptionType =
      req.body.exception_type !== undefined
        ? req.body.exception_type
            .trim()
            .toUpperCase()
        : current.exception_type;

    if (
      !VALID_TYPES.includes(
        exceptionType
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Tipo de excepción inválido",
      });
    }

    const startTime =
      req.body.start_time !== undefined
        ? req.body.start_time || null
        : current.start_time;

    const endTime =
      req.body.end_time !== undefined
        ? req.body.end_time || null
        : current.end_time;

    if (
      exceptionType === "AVAILABLE" &&
      (!startTime || !endTime)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Una disponibilidad excepcional requiere hora de inicio y término",
      });
    }

    const hasStart = Boolean(startTime);
    const hasEnd = Boolean(endTime);

    if (hasStart !== hasEnd) {
      return res.status(400).json({
        success: false,
        message:
          "Debes indicar ambas horas o ninguna",
      });
    }

    if (
      hasStart &&
      startTime >= endTime
    ) {
      return res.status(400).json({
        success: false,
        message:
          "La hora de inicio debe ser anterior a la hora de término",
      });
    }

    const slotInterval =
      req.body.slot_interval_minutes !==
      undefined
        ? Number(
            req.body.slot_interval_minutes
          )
        : current.slot_interval_minutes;

    if (
      !VALID_SLOT_INTERVALS.includes(
        slotInterval
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "El intervalo debe ser de 15, 30 o 60 minutos",
      });
    }

    const result = await db.query(
      `
      UPDATE availability_exceptions
      SET
        exception_date = $1,
        exception_type =
          $2::availability_exception_type,
        start_time = $3,
        end_time = $4,
        timezone = $5,
        slot_interval_minutes = $6,
        reason = $7,
        is_active = $8,
        repeats_yearly = $9
      WHERE id = $10
      RETURNING *
      `,
      [
        exceptionDate,
        exceptionType,
        startTime,
        endTime,

        req.body.timezone !== undefined
          ? req.body.timezone.trim()
          : current.timezone,

        slotInterval,

        req.body.reason !== undefined
          ? req.body.reason?.trim() || null
          : current.reason,

        req.body.is_active !== undefined
          ? Boolean(req.body.is_active)
          : current.is_active,

        req.body.repeats_yearly !== undefined
          ? Boolean(req.body.repeats_yearly)
          : current.repeats_yearly,

        id,
      ]
    );

    return res.status(200).json({
      success: true,
      message:
        "Excepción actualizada correctamente",
      availability_exception:
        result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error updateAvailabilityException:",
      error
    );

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "Ya existe una excepción idéntica",
      });
    }

    if (error.code === "23514") {
      return res.status(400).json({
        success: false,
        message:
          "La excepción no cumple las reglas de disponibilidad",
      });
    }

    return res.status(500).json({
      success: false,
      message:
        "Error actualizando excepción de disponibilidad",
    });
  }
};

/* ============================================
   ADMIN - DELETE
============================================ */

export const deleteAvailabilityException = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      DELETE FROM availability_exceptions
      WHERE id = $1
      RETURNING
        id,
        exception_date,
        exception_type,
        start_time,
        end_time,
        repeats_yearly
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Excepción de disponibilidad no encontrada",
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "Excepción eliminada correctamente",
      availability_exception:
        result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error deleteAvailabilityException:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error eliminando excepción de disponibilidad",
    });
  }
};