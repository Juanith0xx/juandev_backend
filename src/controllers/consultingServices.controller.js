import db from "../config/db.js";

/* ============================================
   CONSTANTS
============================================ */

const VALID_MODES = [
  "ONLINE",
  "IN_PERSON",
  "HYBRID",
];

const VALID_BILLING_INCREMENTS = [
  30,
  60,
];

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

const createSlug = (text) => {
  return text
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

/* ============================================
   PUBLIC - GET ALL
============================================ */

export const getPublicConsultingServices = async (
  req,
  res
) => {
  try {
    const result = await db.query(`
      SELECT
        id,
        name,
        slug,
        short_description,
        description,
        minimum_duration_minutes,
        hourly_rate,
        currency,
        mode,
        location_text,
        icon,
        is_featured,
        display_order,
        billing_increment_minutes
      FROM consulting_services
      WHERE is_active = TRUE
      ORDER BY
        is_featured DESC,
        display_order ASC,
        name ASC
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      consulting_services: result.rows,
    });
  } catch (error) {
    console.error(
      "Error getPublicConsultingServices:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error obteniendo servicios de consultoría",
    });
  }
};

/* ============================================
   PUBLIC - GET BY SLUG
============================================ */

export const getPublicConsultingServiceBySlug = async (
  req,
  res
) => {
  try {
    const { slug } = req.params;

    const result = await db.query(
      `
      SELECT
        id,
        name,
        slug,
        short_description,
        description,
        minimum_duration_minutes,
        hourly_rate,
        currency,
        mode,
        location_text,
        icon,
        is_featured,
        display_order,
        billing_increment_minutes
      FROM consulting_services
      WHERE slug = $1
        AND is_active = TRUE
      LIMIT 1
      `,
      [slug]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Servicio de consultoría no encontrado",
      });
    }

    return res.status(200).json({
      success: true,
      consulting_service: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error getPublicConsultingServiceBySlug:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error obteniendo servicio de consultoría",
    });
  }
};

/* ============================================
   ADMIN - GET ALL
============================================ */

export const getAdminConsultingServices = async (
  req,
  res
) => {
  try {
    const result = await db.query(`
      SELECT *
      FROM consulting_services
      ORDER BY
        display_order ASC,
        created_at DESC
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      consulting_services: result.rows,
    });
  } catch (error) {
    console.error(
      "Error getAdminConsultingServices:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error obteniendo servicios de consultoría",
    });
  }
};

/* ============================================
   ADMIN - GET BY ID
============================================ */

export const getAdminConsultingServiceById = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      SELECT *
      FROM consulting_services
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Servicio de consultoría no encontrado",
      });
    }

    return res.status(200).json({
      success: true,
      consulting_service: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error getAdminConsultingServiceById:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error obteniendo servicio de consultoría",
    });
  }
};

/* ============================================
   ADMIN - CREATE
============================================ */

export const createConsultingService = async (
  req,
  res
) => {
  try {
    const {
      name,
      slug,
      short_description,
      description,
      minimum_duration_minutes,
      hourly_rate,
      currency,
      mode,
      location_text,
      icon,
      is_featured,
      is_active,
      display_order,
      billing_increment_minutes,
    } = req.body;

    /* ----------------------------------------
       NAME
    ---------------------------------------- */

    if (!name?.trim()) {
      return res.status(400).json({
        success: false,
        message:
          "El nombre de la consultoría es obligatorio",
      });
    }

    /* ----------------------------------------
       SLUG
    ---------------------------------------- */

    const generatedSlug = slug?.trim()
      ? createSlug(slug)
      : createSlug(name);

    if (!generatedSlug) {
      return res.status(400).json({
        success: false,
        message:
          "No se pudo generar un slug válido",
      });
    }

    /* ----------------------------------------
       DURATION
    ---------------------------------------- */

    const minimumDuration = Number(
      minimum_duration_minutes
    );

    if (
      !Number.isInteger(minimumDuration) ||
      minimumDuration < 30 ||
      minimumDuration > 480
    ) {
      return res.status(400).json({
        success: false,
        message:
          "La duración mínima debe estar entre 30 y 480 minutos",
      });
    }

    /* ----------------------------------------
       HOURLY RATE
    ---------------------------------------- */

    const hourlyRate = Number(hourly_rate);

    if (
      Number.isNaN(hourlyRate) ||
      hourlyRate < 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "La tarifa por hora debe ser mayor o igual a 0",
      });
    }

    /* ----------------------------------------
       BILLING INCREMENT
    ---------------------------------------- */

    const billingIncrement =
      billing_increment_minutes !== undefined
        ? Number(billing_increment_minutes)
        : 60;

    if (
      !VALID_BILLING_INCREMENTS.includes(
        billingIncrement
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "El incremento de cobro debe ser de 30 o 60 minutos",
      });
    }

    /* ----------------------------------------
       MODE
    ---------------------------------------- */

    const normalizedMode =
      mode?.trim().toUpperCase() || "ONLINE";

    if (
      !VALID_MODES.includes(normalizedMode)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Modalidad de consultoría inválida",
      });
    }

    /* ----------------------------------------
       DISPLAY ORDER
    ---------------------------------------- */

    const displayOrder =
      display_order !== undefined
        ? Number(display_order)
        : 0;

    if (!Number.isInteger(displayOrder)) {
      return res.status(400).json({
        success: false,
        message:
          "El orden debe ser un número entero",
      });
    }

    /* ----------------------------------------
       CHECK DUPLICATE
    ---------------------------------------- */

    const duplicateResult = await db.query(
      `
      SELECT id
      FROM consulting_services
      WHERE slug = $1
      LIMIT 1
      `,
      [generatedSlug]
    );

    if (duplicateResult.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message:
          "Ya existe una consultoría con ese slug",
      });
    }

    /* ----------------------------------------
       INSERT
    ---------------------------------------- */

    const result = await db.query(
      `
      INSERT INTO consulting_services (
        name,
        slug,
        short_description,
        description,
        minimum_duration_minutes,
        hourly_rate,
        currency,
        mode,
        location_text,
        icon,
        is_featured,
        is_active,
        display_order,
        billing_increment_minutes
      )
      VALUES (
        $1, $2, $3, $4,
        $5, $6, $7,
        $8::consulting_mode,
        $9, $10,
        $11, $12,
        $13, $14
      )
      RETURNING *
      `,
      [
        name.trim(),
        generatedSlug,
        normalizeNullable(short_description),
        normalizeNullable(description),
        minimumDuration,
        hourlyRate,
        currency?.trim().toUpperCase() || "CLP",
        normalizedMode,
        normalizeNullable(location_text),
        normalizeNullable(icon),
        is_featured === true,
        is_active !== undefined
          ? Boolean(is_active)
          : true,
        displayOrder,
        billingIncrement,
      ]
    );

    return res.status(201).json({
      success: true,
      message:
        "Servicio de consultoría creado correctamente",
      consulting_service: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error createConsultingService:",
      error
    );

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "Ya existe una consultoría con ese slug",
      });
    }

    return res.status(500).json({
      success: false,
      message:
        "Error creando servicio de consultoría",
    });
  }
};

/* ============================================
   ADMIN - UPDATE
============================================ */

export const updateConsultingService = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const currentResult = await db.query(
      `
      SELECT *
      FROM consulting_services
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (currentResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Servicio de consultoría no encontrado",
      });
    }

    const current = currentResult.rows[0];

    const name =
      req.body.name !== undefined
        ? req.body.name.trim()
        : current.name;

    if (!name) {
      return res.status(400).json({
        success: false,
        message:
          "El nombre de la consultoría es obligatorio",
      });
    }

    /* ----------------------------------------
       SLUG
    ---------------------------------------- */

    let slug = current.slug;

    if (req.body.slug !== undefined) {
      slug = createSlug(req.body.slug);

      if (!slug) {
        return res.status(400).json({
          success: false,
          message: "Slug inválido",
        });
      }
    }

    /* ----------------------------------------
       DURATION
    ---------------------------------------- */

    let minimumDuration =
      current.minimum_duration_minutes;

    if (
      req.body.minimum_duration_minutes !==
      undefined
    ) {
      minimumDuration = Number(
        req.body.minimum_duration_minutes
      );

      if (
        !Number.isInteger(minimumDuration) ||
        minimumDuration < 30 ||
        minimumDuration > 480
      ) {
        return res.status(400).json({
          success: false,
          message:
            "La duración mínima debe estar entre 30 y 480 minutos",
        });
      }
    }

    /* ----------------------------------------
       HOURLY RATE
    ---------------------------------------- */

    let hourlyRate = Number(
      current.hourly_rate
    );

    if (
      req.body.hourly_rate !== undefined
    ) {
      hourlyRate = Number(
        req.body.hourly_rate
      );

      if (
        Number.isNaN(hourlyRate) ||
        hourlyRate < 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "La tarifa por hora debe ser mayor o igual a 0",
        });
      }
    }

    /* ----------------------------------------
       BILLING INCREMENT
    ---------------------------------------- */

    let billingIncrement =
      current.billing_increment_minutes;

    if (
      req.body.billing_increment_minutes !==
      undefined
    ) {
      billingIncrement = Number(
        req.body.billing_increment_minutes
      );

      if (
        !VALID_BILLING_INCREMENTS.includes(
          billingIncrement
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "El incremento de cobro debe ser de 30 o 60 minutos",
        });
      }
    }

    /* ----------------------------------------
       MODE
    ---------------------------------------- */

    let normalizedMode = current.mode;

    if (req.body.mode !== undefined) {
      normalizedMode = req.body.mode
        .trim()
        .toUpperCase();

      if (
        !VALID_MODES.includes(normalizedMode)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Modalidad de consultoría inválida",
        });
      }
    }

    /* ----------------------------------------
       DISPLAY ORDER
    ---------------------------------------- */

    let displayOrder =
      current.display_order;

    if (req.body.display_order !== undefined) {
      displayOrder = Number(
        req.body.display_order
      );

      if (!Number.isInteger(displayOrder)) {
        return res.status(400).json({
          success: false,
          message:
            "El orden debe ser un número entero",
        });
      }
    }

    /* ----------------------------------------
       UPDATE
    ---------------------------------------- */

    const result = await db.query(
      `
      UPDATE consulting_services
      SET
        name = $1,
        slug = $2,
        short_description = $3,
        description = $4,
        minimum_duration_minutes = $5,
        hourly_rate = $6,
        currency = $7,
        mode = $8::consulting_mode,
        location_text = $9,
        icon = $10,
        is_featured = $11,
        is_active = $12,
        display_order = $13,
        billing_increment_minutes = $14
      WHERE id = $15
      RETURNING *
      `,
      [
        name,
        slug,

        req.body.short_description !== undefined
          ? normalizeNullable(
              req.body.short_description
            )
          : current.short_description,

        req.body.description !== undefined
          ? normalizeNullable(
              req.body.description
            )
          : current.description,

        minimumDuration,

        hourlyRate,

        req.body.currency !== undefined
          ? req.body.currency
              .trim()
              .toUpperCase()
          : current.currency,

        normalizedMode,

        req.body.location_text !== undefined
          ? normalizeNullable(
              req.body.location_text
            )
          : current.location_text,

        req.body.icon !== undefined
          ? normalizeNullable(req.body.icon)
          : current.icon,

        req.body.is_featured !== undefined
          ? Boolean(req.body.is_featured)
          : current.is_featured,

        req.body.is_active !== undefined
          ? Boolean(req.body.is_active)
          : current.is_active,

        displayOrder,

        billingIncrement,

        id,
      ]
    );

    return res.status(200).json({
      success: true,
      message:
        "Servicio de consultoría actualizado correctamente",
      consulting_service: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error updateConsultingService:",
      error
    );

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "Ya existe otra consultoría con ese slug",
      });
    }

    return res.status(500).json({
      success: false,
      message:
        "Error actualizando servicio de consultoría",
    });
  }
};

/* ============================================
   ADMIN - DELETE
============================================ */

export const deleteConsultingService = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      DELETE FROM consulting_services
      WHERE id = $1
      RETURNING
        id,
        name,
        slug
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Servicio de consultoría no encontrado",
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "Servicio de consultoría eliminado correctamente",
      consulting_service: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error deleteConsultingService:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error eliminando servicio de consultoría",
    });
  }
};