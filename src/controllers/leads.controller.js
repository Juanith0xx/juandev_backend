import db from "../config/db.js";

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

  return value;
};

const VALID_STATUSES = [
  "NEW",
  "CONTACTED",
  "MEETING",
  "QUOTATION",
  "WON",
  "LOST",
];

/* ============================================
   CREAR LEAD - PUBLICO
============================================ */

export const createLead = async (req, res) => {
  try {
    const {
      name,
      company,
      email,
      phone,
      service_type,
      budget_range,
      message,
    } = req.body;

    /* --------------------------------------------
       VALIDACIONES
    -------------------------------------------- */

    if (!name?.trim()) {
      return res.status(400).json({
        success: false,
        message: "El nombre es obligatorio",
      });
    }

    if (!email?.trim()) {
      return res.status(400).json({
        success: false,
        message: "El email es obligatorio",
      });
    }

    if (!message?.trim()) {
      return res.status(400).json({
        success: false,
        message: "La descripción del proyecto es obligatoria",
      });
    }

    const normalizedEmail = email
      .trim()
      .toLowerCase();

    const emailRegex =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "El email no es válido",
      });
    }

    /* --------------------------------------------
       INSERT
    -------------------------------------------- */

    const result = await db.query(
      `
      INSERT INTO leads (
        name,
        company,
        email,
        phone,
        service_type,
        budget_range,
        message,
        status
      )
      VALUES (
        $1, $2, $3, $4,
        $5, $6, $7,
        'NEW'
      )
      RETURNING
        id,
        name,
        company,
        email,
        phone,
        service_type,
        budget_range,
        message,
        status,
        created_at
      `,
      [
        name.trim(),
        normalizeNullable(company),
        normalizedEmail,
        normalizeNullable(phone),
        normalizeNullable(service_type),
        normalizeNullable(budget_range),
        message.trim(),
      ]
    );

    return res.status(201).json({
      success: true,
      message:
        "Solicitud enviada correctamente. Me pondré en contacto contigo.",
      lead: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error createLead:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error enviando solicitud de contacto",
    });
  }
};

/* ============================================
   GET LEADS - ADMIN
============================================ */

export const getAdminLeads = async (req, res) => {
  try {
    const { status } = req.query;

    let query = `
      SELECT *
      FROM leads
    `;

    const params = [];

    if (status) {
      const normalizedStatus =
        status.trim().toUpperCase();

      if (
        !VALID_STATUSES.includes(
          normalizedStatus
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Estado de lead inválido",
        });
      }

      query += `
        WHERE status = $1::lead_status
      `;

      params.push(normalizedStatus);
    }

    query += `
      ORDER BY
        CASE status
          WHEN 'NEW' THEN 1
          WHEN 'CONTACTED' THEN 2
          WHEN 'MEETING' THEN 3
          WHEN 'QUOTATION' THEN 4
          WHEN 'WON' THEN 5
          WHEN 'LOST' THEN 6
        END,
        created_at DESC
    `;

    const result = await db.query(
      query,
      params
    );

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      leads: result.rows,
    });
  } catch (error) {
    console.error(
      "Error getAdminLeads:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error obteniendo leads",
    });
  }
};

/* ============================================
   GET LEAD POR ID - ADMIN
============================================ */

export const getAdminLeadById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      SELECT *
      FROM leads
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Lead no encontrado",
      });
    }

    return res.status(200).json({
      success: true,
      lead: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error getAdminLeadById:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error obteniendo lead",
    });
  }
};

/* ============================================
   ACTUALIZAR LEAD - ADMIN
============================================ */

export const updateLead = async (req, res) => {
  try {
    const { id } = req.params;

    const currentResult = await db.query(
      `
      SELECT *
      FROM leads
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
        message: "Lead no encontrado",
      });
    }

    const current =
      currentResult.rows[0];

    const result = await db.query(
      `
      UPDATE leads
      SET
        name = $1,
        company = $2,
        email = $3,
        phone = $4,
        service_type = $5,
        budget_range = $6,
        message = $7,
        notes = $8
      WHERE id = $9
      RETURNING *
      `,
      [
        req.body.name !== undefined
          ? req.body.name.trim()
          : current.name,

        req.body.company !== undefined
          ? normalizeNullable(
              req.body.company
            )
          : current.company,

        req.body.email !== undefined
          ? req.body.email
              .trim()
              .toLowerCase()
          : current.email,

        req.body.phone !== undefined
          ? normalizeNullable(
              req.body.phone
            )
          : current.phone,

        req.body.service_type !== undefined
          ? normalizeNullable(
              req.body.service_type
            )
          : current.service_type,

        req.body.budget_range !== undefined
          ? normalizeNullable(
              req.body.budget_range
            )
          : current.budget_range,

        req.body.message !== undefined
          ? req.body.message.trim()
          : current.message,

        req.body.notes !== undefined
          ? normalizeNullable(
              req.body.notes
            )
          : current.notes,

        id,
      ]
    );

    return res.status(200).json({
      success: true,
      message:
        "Lead actualizado correctamente",
      lead: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error updateLead:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error actualizando lead",
    });
  }
};

/* ============================================
   CAMBIAR ESTADO - ADMIN
============================================ */

export const updateLeadStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({
        success: false,
        message: "El estado es obligatorio",
      });
    }

    const normalizedStatus =
      status.trim().toUpperCase();

    if (
      !VALID_STATUSES.includes(
        normalizedStatus
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Estado de lead inválido",
      });
    }

    const result = await db.query(
      `
      UPDATE leads
      SET
        status = $1::lead_status,

        contacted_at = CASE
          WHEN $1::lead_status = 'CONTACTED'::lead_status
            AND contacted_at IS NULL
          THEN NOW()
          ELSE contacted_at
        END,

        meeting_at = CASE
          WHEN $1::lead_status = 'MEETING'::lead_status
            AND meeting_at IS NULL
          THEN NOW()
          ELSE meeting_at
        END,

        quotation_at = CASE
          WHEN $1::lead_status = 'QUOTATION'::lead_status
            AND quotation_at IS NULL
          THEN NOW()
          ELSE quotation_at
        END,

        closed_at = CASE
          WHEN $1::lead_status IN (
            'WON'::lead_status,
            'LOST'::lead_status
          )
          THEN NOW()

          WHEN $1::lead_status NOT IN (
            'WON'::lead_status,
            'LOST'::lead_status
          )
          THEN NULL

          ELSE closed_at
        END

      WHERE id = $2

      RETURNING *
      `,
      [
        normalizedStatus,
        id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Lead no encontrado",
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "Estado del lead actualizado correctamente",
      lead: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error updateLeadStatus:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error actualizando estado del lead",
    });
  }
};

/* ============================================
   ELIMINAR LEAD - ADMIN
============================================ */

export const deleteLead = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      DELETE FROM leads
      WHERE id = $1
      RETURNING
        id,
        name,
        email,
        status
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Lead no encontrado",
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "Lead eliminado correctamente",
      lead: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error deleteLead:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error eliminando lead",
    });
  }
};