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
   GET CERTIFICACIONES PÚBLICAS
============================================ */

export const getPublicCertifications = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        id,
        title,
        institution,
        description,
        issued_date,
        expiration_date,
        credential_id,
        credential_url,
        certificate_url,
        logo_url,
        is_featured,
        display_order
      FROM certifications
      WHERE is_published = TRUE
      ORDER BY
        is_featured DESC,
        display_order ASC,
        issued_date DESC NULLS LAST
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      certifications: result.rows,
    });
  } catch (error) {
    console.error(
      "Error getPublicCertifications:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error obteniendo certificaciones",
    });
  }
};

/* ============================================
   GET CERTIFICACIONES ADMIN
============================================ */

export const getAdminCertifications = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT *
      FROM certifications
      ORDER BY
        is_featured DESC,
        display_order ASC,
        issued_date DESC NULLS LAST
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      certifications: result.rows,
    });
  } catch (error) {
    console.error(
      "Error getAdminCertifications:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error obteniendo certificaciones",
    });
  }
};

/* ============================================
   CREAR CERTIFICACIÓN
============================================ */

export const createCertification = async (req, res) => {
  try {
    const {
      title,
      institution,
      description,
      issued_date,
      expiration_date,
      credential_id,
      credential_url,
      certificate_url,
      logo_url,
      is_featured = false,
      is_published = true,
      display_order = 0,
    } = req.body;

    if (!title?.trim()) {
      return res.status(400).json({
        success: false,
        message: "El título de la certificación es obligatorio",
      });
    }

    if (!institution?.trim()) {
      return res.status(400).json({
        success: false,
        message: "La institución es obligatoria",
      });
    }

    if (
      issued_date &&
      expiration_date &&
      new Date(expiration_date) < new Date(issued_date)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "La fecha de expiración no puede ser anterior a la fecha de emisión",
      });
    }

    const result = await db.query(
      `
      INSERT INTO certifications (
        title,
        institution,
        description,
        issued_date,
        expiration_date,
        credential_id,
        credential_url,
        certificate_url,
        logo_url,
        is_featured,
        is_published,
        display_order
      )
      VALUES (
        $1, $2, $3, $4,
        $5, $6, $7, $8,
        $9, $10, $11, $12
      )
      RETURNING *
      `,
      [
        title.trim(),
        institution.trim(),
        normalizeNullable(description),
        normalizeNullable(issued_date),
        normalizeNullable(expiration_date),
        normalizeNullable(credential_id),
        normalizeNullable(credential_url),
        normalizeNullable(certificate_url),
        normalizeNullable(logo_url),
        Boolean(is_featured),
        Boolean(is_published),
        Number(display_order) || 0,
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Certificación creada correctamente",
      certification: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error createCertification:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error creando certificación",
    });
  }
};

/* ============================================
   ACTUALIZAR CERTIFICACIÓN
============================================ */

export const updateCertification = async (req, res) => {
  try {
    const { id } = req.params;

    const currentResult = await db.query(
      `
      SELECT *
      FROM certifications
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (currentResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Certificación no encontrada",
      });
    }

    const current = currentResult.rows[0];

    const title =
      req.body.title !== undefined
        ? req.body.title.trim()
        : current.title;

    const institution =
      req.body.institution !== undefined
        ? req.body.institution.trim()
        : current.institution;

    if (!title) {
      return res.status(400).json({
        success: false,
        message: "El título de la certificación es obligatorio",
      });
    }

    if (!institution) {
      return res.status(400).json({
        success: false,
        message: "La institución es obligatoria",
      });
    }

    const issuedDate =
      req.body.issued_date !== undefined
        ? normalizeNullable(req.body.issued_date)
        : current.issued_date;

    const expirationDate =
      req.body.expiration_date !== undefined
        ? normalizeNullable(req.body.expiration_date)
        : current.expiration_date;

    if (
      issuedDate &&
      expirationDate &&
      new Date(expirationDate) < new Date(issuedDate)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "La fecha de expiración no puede ser anterior a la fecha de emisión",
      });
    }

    const result = await db.query(
      `
      UPDATE certifications
      SET
        title = $1,
        institution = $2,
        description = $3,
        issued_date = $4,
        expiration_date = $5,
        credential_id = $6,
        credential_url = $7,
        certificate_url = $8,
        logo_url = $9,
        is_featured = $10,
        is_published = $11,
        display_order = $12
      WHERE id = $13
      RETURNING *
      `,
      [
        title,
        institution,

        req.body.description !== undefined
          ? normalizeNullable(req.body.description)
          : current.description,

        issuedDate,
        expirationDate,

        req.body.credential_id !== undefined
          ? normalizeNullable(req.body.credential_id)
          : current.credential_id,

        req.body.credential_url !== undefined
          ? normalizeNullable(req.body.credential_url)
          : current.credential_url,

        req.body.certificate_url !== undefined
          ? normalizeNullable(req.body.certificate_url)
          : current.certificate_url,

        req.body.logo_url !== undefined
          ? normalizeNullable(req.body.logo_url)
          : current.logo_url,

        req.body.is_featured !== undefined
          ? Boolean(req.body.is_featured)
          : current.is_featured,

        req.body.is_published !== undefined
          ? Boolean(req.body.is_published)
          : current.is_published,

        req.body.display_order !== undefined
          ? Number(req.body.display_order) || 0
          : current.display_order,

        id,
      ]
    );

    return res.status(200).json({
      success: true,
      message: "Certificación actualizada correctamente",
      certification: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error updateCertification:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error actualizando certificación",
    });
  }
};

/* ============================================
   ELIMINAR CERTIFICACIÓN
============================================ */

export const deleteCertification = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      DELETE FROM certifications
      WHERE id = $1
      RETURNING
        id,
        title,
        institution
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Certificación no encontrada",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Certificación eliminada correctamente",
      certification: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error deleteCertification:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error eliminando certificación",
    });
  }
};