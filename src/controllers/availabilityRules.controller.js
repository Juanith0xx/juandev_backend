import db from "../config/db.js";

const VALID_SLOT_INTERVALS = [15, 30, 60];

/* ============================================
   PUBLIC - GET ACTIVE RULES
============================================ */

export const getPublicAvailabilityRules = async (
  req,
  res
) => {
  try {
    const result = await db.query(`
      SELECT
        id,
        day_of_week,
        start_time,
        end_time,
        timezone,
        slot_interval_minutes,
        effective_from,
        effective_to
      FROM availability_rules
      WHERE is_active = TRUE
      ORDER BY
        day_of_week ASC,
        start_time ASC
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      availability_rules: result.rows,
    });
  } catch (error) {
    console.error(
      "Error getPublicAvailabilityRules:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error obteniendo disponibilidad",
    });
  }
};

/* ============================================
   ADMIN - GET ALL
============================================ */

export const getAdminAvailabilityRules = async (
  req,
  res
) => {
  try {
    const result = await db.query(`
      SELECT *
      FROM availability_rules
      ORDER BY
        day_of_week ASC,
        start_time ASC
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      availability_rules: result.rows,
    });
  } catch (error) {
    console.error(
      "Error getAdminAvailabilityRules:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error obteniendo disponibilidad",
    });
  }
};

/* ============================================
   ADMIN - GET BY ID
============================================ */

export const getAdminAvailabilityRuleById = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      SELECT *
      FROM availability_rules
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Regla de disponibilidad no encontrada",
      });
    }

    return res.status(200).json({
      success: true,
      availability_rule: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error getAdminAvailabilityRuleById:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error obteniendo disponibilidad",
    });
  }
};

/* ============================================
   ADMIN - CREATE
============================================ */

export const createAvailabilityRule = async (
  req,
  res
) => {
  try {
    const {
      day_of_week,
      start_time,
      end_time,
      timezone,
      slot_interval_minutes,
      effective_from,
      effective_to,
      is_active,
    } = req.body;

    const dayOfWeek = Number(day_of_week);

    if (
      !Number.isInteger(dayOfWeek) ||
      dayOfWeek < 1 ||
      dayOfWeek > 7
    ) {
      return res.status(400).json({
        success: false,
        message:
          "El día de la semana debe estar entre 1 y 7",
      });
    }

    if (!start_time || !end_time) {
      return res.status(400).json({
        success: false,
        message:
          "La hora de inicio y término son obligatorias",
      });
    }

    if (start_time >= end_time) {
      return res.status(400).json({
        success: false,
        message:
          "La hora de inicio debe ser anterior a la hora de término",
      });
    }

    const slotInterval =
      slot_interval_minutes !== undefined
        ? Number(slot_interval_minutes)
        : 30;

    if (
      !VALID_SLOT_INTERVALS.includes(slotInterval)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "El intervalo debe ser de 15, 30 o 60 minutos",
      });
    }

    if (
      effective_from &&
      effective_to &&
      effective_to < effective_from
    ) {
      return res.status(400).json({
        success: false,
        message:
          "La fecha final no puede ser anterior a la fecha inicial",
      });
    }

    const result = await db.query(
      `
      INSERT INTO availability_rules (
        day_of_week,
        start_time,
        end_time,
        timezone,
        slot_interval_minutes,
        effective_from,
        effective_to,
        is_active
      )
      VALUES (
        $1, $2, $3, $4,
        $5, $6, $7, $8
      )
      RETURNING *
      `,
      [
        dayOfWeek,
        start_time,
        end_time,
        timezone?.trim() || "America/Santiago",
        slotInterval,
        effective_from || null,
        effective_to || null,
        is_active !== undefined
          ? Boolean(is_active)
          : true,
      ]
    );

    return res.status(201).json({
      success: true,
      message:
        "Disponibilidad creada correctamente",
      availability_rule: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error createAvailabilityRule:",
      error
    );

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "Ya existe una regla con ese día y horario",
      });
    }

    if (error.code === "23514") {
      return res.status(400).json({
        success: false,
        message:
          "Los datos de disponibilidad no cumplen las reglas permitidas",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Error creando disponibilidad",
    });
  }
};

/* ============================================
   ADMIN - UPDATE
============================================ */

export const updateAvailabilityRule = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const currentResult = await db.query(
      `
      SELECT *
      FROM availability_rules
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (currentResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Regla de disponibilidad no encontrada",
      });
    }

    const current = currentResult.rows[0];

    const dayOfWeek =
      req.body.day_of_week !== undefined
        ? Number(req.body.day_of_week)
        : current.day_of_week;

    if (
      !Number.isInteger(dayOfWeek) ||
      dayOfWeek < 1 ||
      dayOfWeek > 7
    ) {
      return res.status(400).json({
        success: false,
        message:
          "El día de la semana debe estar entre 1 y 7",
      });
    }

    const startTime =
      req.body.start_time !== undefined
        ? req.body.start_time
        : current.start_time;

    const endTime =
      req.body.end_time !== undefined
        ? req.body.end_time
        : current.end_time;

    if (startTime >= endTime) {
      return res.status(400).json({
        success: false,
        message:
          "La hora de inicio debe ser anterior a la hora de término",
      });
    }

    const slotInterval =
      req.body.slot_interval_minutes !== undefined
        ? Number(req.body.slot_interval_minutes)
        : current.slot_interval_minutes;

    if (
      !VALID_SLOT_INTERVALS.includes(slotInterval)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "El intervalo debe ser de 15, 30 o 60 minutos",
      });
    }

    const effectiveFrom =
      req.body.effective_from !== undefined
        ? req.body.effective_from || null
        : current.effective_from;

    const effectiveTo =
      req.body.effective_to !== undefined
        ? req.body.effective_to || null
        : current.effective_to;

    if (
      effectiveFrom &&
      effectiveTo &&
      effectiveTo < effectiveFrom
    ) {
      return res.status(400).json({
        success: false,
        message:
          "La fecha final no puede ser anterior a la fecha inicial",
      });
    }

    const result = await db.query(
      `
      UPDATE availability_rules
      SET
        day_of_week = $1,
        start_time = $2,
        end_time = $3,
        timezone = $4,
        slot_interval_minutes = $5,
        effective_from = $6,
        effective_to = $7,
        is_active = $8
      WHERE id = $9
      RETURNING *
      `,
      [
        dayOfWeek,
        startTime,
        endTime,

        req.body.timezone !== undefined
          ? req.body.timezone.trim()
          : current.timezone,

        slotInterval,
        effectiveFrom,
        effectiveTo,

        req.body.is_active !== undefined
          ? Boolean(req.body.is_active)
          : current.is_active,

        id,
      ]
    );

    return res.status(200).json({
      success: true,
      message:
        "Disponibilidad actualizada correctamente",
      availability_rule: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error updateAvailabilityRule:",
      error
    );

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "Ya existe una regla con ese día y horario",
      });
    }

    return res.status(500).json({
      success: false,
      message:
        "Error actualizando disponibilidad",
    });
  }
};

/* ============================================
   ADMIN - DELETE
============================================ */

export const deleteAvailabilityRule = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      DELETE FROM availability_rules
      WHERE id = $1
      RETURNING
        id,
        day_of_week,
        start_time,
        end_time
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Regla de disponibilidad no encontrada",
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "Disponibilidad eliminada correctamente",
      availability_rule: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error deleteAvailabilityRule:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error eliminando disponibilidad",
    });
  }
};