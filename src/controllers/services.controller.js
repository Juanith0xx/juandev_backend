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
   GET SERVICIOS PUBLICOS
============================================ */

export const getPublicServices = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        id,
        name,
        slug,
        short_description,
        description,
        icon,
        starting_price,
        currency,
        is_featured,
        display_order
      FROM services
      WHERE is_active = TRUE
      ORDER BY
        is_featured DESC,
        display_order ASC,
        name ASC
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      services: result.rows,
    });
  } catch (error) {
    console.error("Error getPublicServices:", error);

    return res.status(500).json({
      success: false,
      message: "Error obteniendo servicios",
    });
  }
};

/* ============================================
   GET SERVICIO PUBLICO POR SLUG
============================================ */

export const getPublicServiceBySlug = async (req, res) => {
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
        icon,
        starting_price,
        currency,
        is_featured,
        display_order
      FROM services
      WHERE slug = $1
        AND is_active = TRUE
      LIMIT 1
      `,
      [slug]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Servicio no encontrado",
      });
    }

    return res.status(200).json({
      success: true,
      service: result.rows[0],
    });
  } catch (error) {
    console.error("Error getPublicServiceBySlug:", error);

    return res.status(500).json({
      success: false,
      message: "Error obteniendo servicio",
    });
  }
};

/* ============================================
   GET SERVICIOS ADMIN
============================================ */

export const getAdminServices = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT *
      FROM services
      ORDER BY
        display_order ASC,
        created_at DESC
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      services: result.rows,
    });
  } catch (error) {
    console.error("Error getAdminServices:", error);

    return res.status(500).json({
      success: false,
      message: "Error obteniendo servicios",
    });
  }
};

/* ============================================
   GET SERVICIO ADMIN POR ID
============================================ */

export const getAdminServiceById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      SELECT *
      FROM services
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Servicio no encontrado",
      });
    }

    return res.status(200).json({
      success: true,
      service: result.rows[0],
    });
  } catch (error) {
    console.error("Error getAdminServiceById:", error);

    return res.status(500).json({
      success: false,
      message: "Error obteniendo servicio",
    });
  }
};

/* ============================================
   CREAR SERVICIO - ADMIN
============================================ */

export const createService = async (req, res) => {
  try {
    const {
      name,
      slug,
      short_description,
      description,
      icon,
      starting_price,
      currency,
      is_featured,
      is_active,
      display_order,
    } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({
        success: false,
        message: "El nombre del servicio es obligatorio",
      });
    }

    const generatedSlug = slug?.trim()
      ? createSlug(slug)
      : createSlug(name);

    if (!generatedSlug) {
      return res.status(400).json({
        success: false,
        message: "No se pudo generar un slug válido",
      });
    }

    let normalizedPrice = null;

    if (
      starting_price !== undefined &&
      starting_price !== null &&
      starting_price !== ""
    ) {
      normalizedPrice = Number(starting_price);

      if (
        Number.isNaN(normalizedPrice) ||
        normalizedPrice < 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "El precio inicial debe ser un número mayor o igual a 0",
        });
      }
    }

    const normalizedOrder =
      display_order !== undefined
        ? Number(display_order)
        : 0;

    if (!Number.isInteger(normalizedOrder)) {
      return res.status(400).json({
        success: false,
        message:
          "El orden de visualización debe ser un número entero",
      });
    }

    const duplicateResult = await db.query(
      `
      SELECT id
      FROM services
      WHERE slug = $1
      LIMIT 1
      `,
      [generatedSlug]
    );

    if (duplicateResult.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message:
          "Ya existe un servicio con ese nombre o slug",
      });
    }

    const result = await db.query(
      `
      INSERT INTO services (
        name,
        slug,
        short_description,
        description,
        icon,
        starting_price,
        currency,
        is_featured,
        is_active,
        display_order
      )
      VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9, $10
      )
      RETURNING *
      `,
      [
        name.trim(),
        generatedSlug,
        normalizeNullable(short_description),
        normalizeNullable(description),
        normalizeNullable(icon),
        normalizedPrice,
        currency?.trim().toUpperCase() || "CLP",
        is_featured === true,
        is_active !== undefined
          ? Boolean(is_active)
          : true,
        normalizedOrder,
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Servicio creado correctamente",
      service: result.rows[0],
    });
  } catch (error) {
    console.error("Error createService:", error);

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "Ya existe un servicio con ese slug",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Error creando servicio",
    });
  }
};

/* ============================================
   ACTUALIZAR SERVICIO - ADMIN
============================================ */

export const updateService = async (req, res) => {
  try {
    const { id } = req.params;

    const currentResult = await db.query(
      `
      SELECT *
      FROM services
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (currentResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Servicio no encontrado",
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
        message: "El nombre del servicio es obligatorio",
      });
    }

    let slug = current.slug;

    if (req.body.slug !== undefined) {
      slug = createSlug(req.body.slug);

      if (!slug) {
        return res.status(400).json({
          success: false,
          message: "El slug no es válido",
        });
      }
    }

    let startingPrice = current.starting_price;

    if (req.body.starting_price !== undefined) {
      if (
        req.body.starting_price === null ||
        req.body.starting_price === ""
      ) {
        startingPrice = null;
      } else {
        startingPrice = Number(
          req.body.starting_price
        );

        if (
          Number.isNaN(startingPrice) ||
          startingPrice < 0
        ) {
          return res.status(400).json({
            success: false,
            message:
              "El precio inicial debe ser mayor o igual a 0",
          });
        }
      }
    }

    let displayOrder = current.display_order;

    if (req.body.display_order !== undefined) {
      displayOrder = Number(
        req.body.display_order
      );

      if (!Number.isInteger(displayOrder)) {
        return res.status(400).json({
          success: false,
          message:
            "El orden de visualización debe ser un número entero",
        });
      }
    }

    const result = await db.query(
      `
      UPDATE services
      SET
        name = $1,
        slug = $2,
        short_description = $3,
        description = $4,
        icon = $5,
        starting_price = $6,
        currency = $7,
        is_featured = $8,
        is_active = $9,
        display_order = $10
      WHERE id = $11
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

        req.body.icon !== undefined
          ? normalizeNullable(req.body.icon)
          : current.icon,

        startingPrice,

        req.body.currency !== undefined
          ? req.body.currency.trim().toUpperCase()
          : current.currency,

        req.body.is_featured !== undefined
          ? Boolean(req.body.is_featured)
          : current.is_featured,

        req.body.is_active !== undefined
          ? Boolean(req.body.is_active)
          : current.is_active,

        displayOrder,

        id,
      ]
    );

    return res.status(200).json({
      success: true,
      message: "Servicio actualizado correctamente",
      service: result.rows[0],
    });
  } catch (error) {
    console.error("Error updateService:", error);

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "Ya existe otro servicio con ese slug",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Error actualizando servicio",
    });
  }
};

/* ============================================
   ELIMINAR SERVICIO - ADMIN
============================================ */

export const deleteService = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      DELETE FROM services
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
        message: "Servicio no encontrado",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Servicio eliminado correctamente",
      service: result.rows[0],
    });
  } catch (error) {
    console.error("Error deleteService:", error);

    return res.status(500).json({
      success: false,
      message: "Error eliminando servicio",
    });
  }
};