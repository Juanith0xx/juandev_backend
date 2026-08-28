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
   GET TESTIMONIOS PÚBLICOS
============================================ */

export const getPublicTestimonials = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        id,
        client_name,
        company_name,
        position,
        project_name,
        review,
        rating,
        linkedin_url,
        website_url,
        avatar_url,
        is_featured,
        approved_at
      FROM testimonials
      WHERE status = 'APPROVED'
        AND consent_to_publish = TRUE
      ORDER BY
        is_featured DESC,
        approved_at DESC NULLS LAST,
        created_at DESC
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      testimonials: result.rows,
    });
  } catch (error) {
    console.error("Error getPublicTestimonials:", error);

    return res.status(500).json({
      success: false,
      message: "Error obteniendo reseñas",
    });
  }
};

/* ============================================
   GET TESTIMONIOS ADMIN
============================================ */

export const getAdminTestimonials = async (req, res) => {
  try {
    const { status } = req.query;

    const validStatuses = [
      "PENDING",
      "APPROVED",
      "REJECTED",
      "HIDDEN",
    ];

    let query = `
      SELECT *
      FROM testimonials
    `;

    const params = [];

    if (status) {
      const normalizedStatus = status.toUpperCase();

      if (!validStatuses.includes(normalizedStatus)) {
        return res.status(400).json({
          success: false,
          message: "Estado de reseña inválido",
        });
      }

      query += `
        WHERE status = $1
      `;

      params.push(normalizedStatus);
    }

    query += `
      ORDER BY
        created_at DESC
    `;

    const result = await db.query(query, params);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      testimonials: result.rows,
    });
  } catch (error) {
    console.error("Error getAdminTestimonials:", error);

    return res.status(500).json({
      success: false,
      message: "Error obteniendo reseñas",
    });
  }
};

/* ============================================
   GET TESTIMONIO ADMIN POR ID
============================================ */

export const getAdminTestimonialById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      SELECT *
      FROM testimonials
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Reseña no encontrada",
      });
    }

    return res.status(200).json({
      success: true,
      testimonial: result.rows[0],
    });
  } catch (error) {
    console.error("Error getAdminTestimonialById:", error);

    return res.status(500).json({
      success: false,
      message: "Error obteniendo reseña",
    });
  }
};

/* ============================================
   CREAR TESTIMONIO - PÚBLICO
============================================ */

export const createTestimonial = async (req, res) => {
  try {
    const {
      client_name,
      company_name,
      position,
      project_name,
      review,
      rating,
      linkedin_url,
      website_url,
      avatar_url,
      consent_to_publish,
    } = req.body;

    if (!client_name?.trim()) {
      return res.status(400).json({
        success: false,
        message: "El nombre es obligatorio",
      });
    }

    if (!review?.trim()) {
      return res.status(400).json({
        success: false,
        message: "La reseña es obligatoria",
      });
    }

    const numericRating = Number(rating);

    if (
      !Number.isInteger(numericRating) ||
      numericRating < 1 ||
      numericRating > 5
    ) {
      return res.status(400).json({
        success: false,
        message: "La valoración debe estar entre 1 y 5",
      });
    }

    if (consent_to_publish !== true) {
      return res.status(400).json({
        success: false,
        message:
          "Debes autorizar la publicación del testimonio",
      });
    }

    const result = await db.query(
      `
      INSERT INTO testimonials (
        client_name,
        company_name,
        position,
        project_name,
        review,
        rating,
        linkedin_url,
        website_url,
        avatar_url,
        status,
        consent_to_publish,
        is_featured
      )
      VALUES (
        $1, $2, $3, $4,
        $5, $6, $7, $8,
        $9, 'PENDING', TRUE, FALSE
      )
      RETURNING
        id,
        client_name,
        company_name,
        position,
        project_name,
        review,
        rating,
        status,
        created_at
      `,
      [
        client_name.trim(),
        normalizeNullable(company_name),
        normalizeNullable(position),
        normalizeNullable(project_name),
        review.trim(),
        numericRating,
        normalizeNullable(linkedin_url),
        normalizeNullable(website_url),
        normalizeNullable(avatar_url),
      ]
    );

    return res.status(201).json({
      success: true,
      message:
        "Reseña enviada correctamente. Será revisada antes de publicarse.",
      testimonial: result.rows[0],
    });
  } catch (error) {
    console.error("Error createTestimonial:", error);

    return res.status(500).json({
      success: false,
      message: "Error enviando reseña",
    });
  }
};

/* ============================================
   ACTUALIZAR CONTENIDO - ADMIN
============================================ */

export const updateTestimonial = async (req, res) => {
  try {
    const { id } = req.params;

    const currentResult = await db.query(
      `
      SELECT *
      FROM testimonials
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (currentResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Reseña no encontrada",
      });
    }

    const current = currentResult.rows[0];

    const clientName =
      req.body.client_name !== undefined
        ? req.body.client_name.trim()
        : current.client_name;

    const review =
      req.body.review !== undefined
        ? req.body.review.trim()
        : current.review;

    if (!clientName) {
      return res.status(400).json({
        success: false,
        message: "El nombre es obligatorio",
      });
    }

    if (!review) {
      return res.status(400).json({
        success: false,
        message: "La reseña es obligatoria",
      });
    }

    const rating =
      req.body.rating !== undefined
        ? Number(req.body.rating)
        : current.rating;

    if (
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5
    ) {
      return res.status(400).json({
        success: false,
        message: "La valoración debe estar entre 1 y 5",
      });
    }

    const result = await db.query(
      `
      UPDATE testimonials
      SET
        client_name = $1,
        company_name = $2,
        position = $3,
        project_name = $4,
        review = $5,
        rating = $6,
        linkedin_url = $7,
        website_url = $8,
        avatar_url = $9,
        is_featured = $10
      WHERE id = $11
      RETURNING *
      `,
      [
        clientName,

        req.body.company_name !== undefined
          ? normalizeNullable(req.body.company_name)
          : current.company_name,

        req.body.position !== undefined
          ? normalizeNullable(req.body.position)
          : current.position,

        req.body.project_name !== undefined
          ? normalizeNullable(req.body.project_name)
          : current.project_name,

        review,
        rating,

        req.body.linkedin_url !== undefined
          ? normalizeNullable(req.body.linkedin_url)
          : current.linkedin_url,

        req.body.website_url !== undefined
          ? normalizeNullable(req.body.website_url)
          : current.website_url,

        req.body.avatar_url !== undefined
          ? normalizeNullable(req.body.avatar_url)
          : current.avatar_url,

        req.body.is_featured !== undefined
          ? Boolean(req.body.is_featured)
          : current.is_featured,

        id,
      ]
    );

    return res.status(200).json({
      success: true,
      message: "Reseña actualizada correctamente",
      testimonial: result.rows[0],
    });
  } catch (error) {
    console.error("Error updateTestimonial:", error);

    return res.status(500).json({
      success: false,
      message: "Error actualizando reseña",
    });
  }
};

/* ============================================
   CAMBIAR ESTADO - ADMIN
============================================ */

export const updateTestimonialStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = [
      "PENDING",
      "APPROVED",
      "REJECTED",
      "HIDDEN",
    ];

    if (!status) {
      return res.status(400).json({
        success: false,
        message: "El estado es obligatorio",
      });
    }

    const normalizedStatus = status
      .trim()
      .toUpperCase();

    if (!validStatuses.includes(normalizedStatus)) {
      return res.status(400).json({
        success: false,
        message: "Estado de reseña inválido",
      });
    }

    const result = await db.query(
      `
      UPDATE testimonials
      SET
        status = $1::testimonial_status,

        approved_at = CASE
          WHEN $1::testimonial_status = 'APPROVED'::testimonial_status
            THEN NOW()
          ELSE NULL
        END

      WHERE id = $2

      RETURNING
        id,
        client_name,
        company_name,
        position,
        project_name,
        review,
        rating,
        linkedin_url,
        website_url,
        avatar_url,
        status,
        consent_to_publish,
        is_featured,
        approved_at,
        created_at,
        updated_at
      `,
      [
        normalizedStatus,
        id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Reseña no encontrada",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Estado actualizado correctamente",
      testimonial: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error updateTestimonialStatus:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error actualizando estado de reseña",
    });
  }
};

/* ============================================
   ELIMINAR TESTIMONIO
============================================ */

export const deleteTestimonial = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      DELETE FROM testimonials
      WHERE id = $1
      RETURNING
        id,
        client_name,
        status
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Reseña no encontrada",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Reseña eliminada correctamente",
      testimonial: result.rows[0],
    });
  } catch (error) {
    console.error("Error deleteTestimonial:", error);

    return res.status(500).json({
      success: false,
      message: "Error eliminando reseña",
    });
  }
};