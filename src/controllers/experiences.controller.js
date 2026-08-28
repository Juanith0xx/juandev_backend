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

/* ============================================
   GET EXPERIENCIAS PÚBLICAS
============================================ */

export const getPublicExperiences = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        id,
        company_name,
        position,
        title,
        description,
        location,
        start_date,
        end_date,
        is_current,
        is_confidential,
        company_visible,
        display_order
      FROM experiences
      WHERE is_published = TRUE
      ORDER BY
        is_current DESC,
        display_order ASC,
        start_date DESC
    `);

    const experiences = result.rows.map((experience) => ({
      ...experience,

      company_name:
        experience.is_confidential ||
        !experience.company_visible
          ? null
          : experience.company_name,
    }));

    return res.status(200).json({
      success: true,
      total: experiences.length,
      experiences,
    });
  } catch (error) {
    console.error(
      "Error getPublicExperiences:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error obteniendo experiencia profesional",
    });
  }
};

/* ============================================
   GET EXPERIENCIAS ADMIN
============================================ */

export const getAdminExperiences = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT *
      FROM experiences
      ORDER BY
        is_current DESC,
        display_order ASC,
        start_date DESC
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      experiences: result.rows,
    });
  } catch (error) {
    console.error(
      "Error getAdminExperiences:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error obteniendo experiencia profesional",
    });
  }
};

/* ============================================
   GET EXPERIENCIA ADMIN POR ID
============================================ */

export const getAdminExperienceById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      SELECT *
      FROM experiences
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Experiencia no encontrada",
      });
    }

    return res.status(200).json({
      success: true,
      experience: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error getAdminExperienceById:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error obteniendo experiencia profesional",
    });
  }
};

/* ============================================
   CREAR EXPERIENCIA
============================================ */

export const createExperience = async (req, res) => {
  try {
    const {
      company_name,
      position,
      title,
      description,
      location,
      start_date,
      end_date,
      is_current = false,
      is_confidential = false,
      company_visible = true,
      display_order = 0,
      is_published = true,
    } = req.body;

    /* --------------------------------------------
       VALIDACIONES
    -------------------------------------------- */

    if (!position?.trim()) {
      return res.status(400).json({
        success: false,
        message:
          "El cargo o posición es obligatorio",
      });
    }

    if (!start_date) {
      return res.status(400).json({
        success: false,
        message:
          "La fecha de inicio es obligatoria",
      });
    }

    if (
      end_date &&
      new Date(end_date) <
        new Date(start_date)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "La fecha de término no puede ser anterior a la fecha de inicio",
      });
    }

    if (Boolean(is_current) && end_date) {
      return res.status(400).json({
        success: false,
        message:
          "Una experiencia actual no debe tener fecha de término",
      });
    }

    /* --------------------------------------------
       INSERT
    -------------------------------------------- */

    const result = await db.query(
      `
      INSERT INTO experiences (
        company_name,
        position,
        title,
        description,
        location,
        start_date,
        end_date,
        is_current,
        is_confidential,
        company_visible,
        display_order,
        is_published
      )
      VALUES (
        $1, $2, $3, $4,
        $5, $6, $7, $8,
        $9, $10, $11, $12
      )
      RETURNING *
      `,
      [
        normalizeNullable(company_name),
        position.trim(),
        normalizeNullable(title),
        normalizeNullable(description),
        normalizeNullable(location),
        start_date,
        Boolean(is_current)
          ? null
          : normalizeNullable(end_date),
        Boolean(is_current),
        Boolean(is_confidential),
        Boolean(company_visible),
        Number(display_order) || 0,
        Boolean(is_published),
      ]
    );

    return res.status(201).json({
      success: true,
      message:
        "Experiencia creada correctamente",
      experience: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error createExperience:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error creando experiencia profesional",
    });
  }
};

/* ============================================
   ACTUALIZAR EXPERIENCIA
============================================ */

export const updateExperience = async (req, res) => {
  try {
    const { id } = req.params;

    const currentResult = await db.query(
      `
      SELECT *
      FROM experiences
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (currentResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Experiencia no encontrada",
      });
    }

    const current = currentResult.rows[0];

    const position =
      req.body.position !== undefined
        ? req.body.position.trim()
        : current.position;

    if (!position) {
      return res.status(400).json({
        success: false,
        message:
          "El cargo o posición es obligatorio",
      });
    }

    const startDate =
      req.body.start_date !== undefined
        ? req.body.start_date
        : current.start_date;

    if (!startDate) {
      return res.status(400).json({
        success: false,
        message:
          "La fecha de inicio es obligatoria",
      });
    }

    const isCurrent =
      req.body.is_current !== undefined
        ? Boolean(req.body.is_current)
        : current.is_current;

    let endDate =
      req.body.end_date !== undefined
        ? normalizeNullable(
            req.body.end_date
          )
        : current.end_date;

    if (isCurrent) {
      endDate = null;
    }

    if (
      endDate &&
      new Date(endDate) <
        new Date(startDate)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "La fecha de término no puede ser anterior a la fecha de inicio",
      });
    }

    const result = await db.query(
      `
      UPDATE experiences
      SET
        company_name = $1,
        position = $2,
        title = $3,
        description = $4,
        location = $5,
        start_date = $6,
        end_date = $7,
        is_current = $8,
        is_confidential = $9,
        company_visible = $10,
        display_order = $11,
        is_published = $12
      WHERE id = $13
      RETURNING *
      `,
      [
        req.body.company_name !== undefined
          ? normalizeNullable(
              req.body.company_name
            )
          : current.company_name,

        position,

        req.body.title !== undefined
          ? normalizeNullable(
              req.body.title
            )
          : current.title,

        req.body.description !== undefined
          ? normalizeNullable(
              req.body.description
            )
          : current.description,

        req.body.location !== undefined
          ? normalizeNullable(
              req.body.location
            )
          : current.location,

        startDate,
        endDate,
        isCurrent,

        req.body.is_confidential !== undefined
          ? Boolean(
              req.body.is_confidential
            )
          : current.is_confidential,

        req.body.company_visible !== undefined
          ? Boolean(
              req.body.company_visible
            )
          : current.company_visible,

        req.body.display_order !== undefined
          ? Number(
              req.body.display_order
            ) || 0
          : current.display_order,

        req.body.is_published !== undefined
          ? Boolean(
              req.body.is_published
            )
          : current.is_published,

        id,
      ]
    );

    return res.status(200).json({
      success: true,
      message:
        "Experiencia actualizada correctamente",
      experience: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error updateExperience:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error actualizando experiencia profesional",
    });
  }
};

/* ============================================
   ELIMINAR EXPERIENCIA
============================================ */

export const deleteExperience = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      DELETE FROM experiences
      WHERE id = $1
      RETURNING
        id,
        company_name,
        position,
        title
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Experiencia no encontrada",
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "Experiencia eliminada correctamente",
      experience: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error deleteExperience:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error eliminando experiencia profesional",
    });
  }
};