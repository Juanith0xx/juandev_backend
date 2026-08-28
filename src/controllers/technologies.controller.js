import db from "../config/db.js";

/* ============================================
   HELPERS
============================================ */

const createSlug = (value = "") => {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

const normalizeNullable = (value) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  return value;
};

/* ============================================
   GET TECNOLOGÍAS PÚBLICAS
============================================ */

export const getPublicTechnologies = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        id,
        name,
        slug,
        category,
        icon_url,
        website_url,
        display_order
      FROM technologies
      WHERE is_active = TRUE
      ORDER BY
        display_order ASC,
        name ASC
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      technologies: result.rows,
    });
  } catch (error) {
    console.error("Error getPublicTechnologies:", error);

    return res.status(500).json({
      success: false,
      message: "Error obteniendo tecnologías",
    });
  }
};

/* ============================================
   GET TODAS - ADMIN
============================================ */

export const getAdminTechnologies = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT *
      FROM technologies
      ORDER BY
        display_order ASC,
        name ASC
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      technologies: result.rows,
    });
  } catch (error) {
    console.error("Error getAdminTechnologies:", error);

    return res.status(500).json({
      success: false,
      message: "Error obteniendo tecnologías",
    });
  }
};

/* ============================================
   CREAR TECNOLOGÍA
============================================ */

export const createTechnology = async (req, res) => {
  try {
    const {
      name,
      slug,
      category,
      icon_url,
      website_url,
      is_active = true,
      display_order = 0,
    } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({
        success: false,
        message: "El nombre de la tecnología es obligatorio",
      });
    }

    const finalSlug = createSlug(slug || name);

    const exists = await db.query(
      `
      SELECT id
      FROM technologies
      WHERE LOWER(name) = LOWER($1)
         OR slug = $2
      LIMIT 1
      `,
      [name.trim(), finalSlug]
    );

    if (exists.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: "La tecnología ya existe",
      });
    }

    const result = await db.query(
      `
      INSERT INTO technologies (
        name,
        slug,
        category,
        icon_url,
        website_url,
        is_active,
        display_order
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7
      )
      RETURNING *
      `,
      [
        name.trim(),
        finalSlug,
        normalizeNullable(category),
        normalizeNullable(icon_url),
        normalizeNullable(website_url),
        Boolean(is_active),
        Number(display_order) || 0,
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Tecnología creada correctamente",
      technology: result.rows[0],
    });
  } catch (error) {
    console.error("Error createTechnology:", error);

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "La tecnología ya existe",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Error creando tecnología",
    });
  }
};

/* ============================================
   ACTUALIZAR TECNOLOGÍA
============================================ */

export const updateTechnology = async (req, res) => {
  try {
    const { id } = req.params;

    const currentResult = await db.query(
      `
      SELECT *
      FROM technologies
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (currentResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Tecnología no encontrada",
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
        message: "El nombre de la tecnología es obligatorio",
      });
    }

    const slug =
      req.body.slug !== undefined
        ? createSlug(req.body.slug)
        : current.slug;

    const duplicate = await db.query(
      `
      SELECT id
      FROM technologies
      WHERE (
        LOWER(name) = LOWER($1)
        OR slug = $2
      )
      AND id <> $3
      LIMIT 1
      `,
      [name, slug, id]
    );

    if (duplicate.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Ya existe otra tecnología con ese nombre o slug",
      });
    }

    const result = await db.query(
      `
      UPDATE technologies
      SET
        name = $1,
        slug = $2,
        category = $3,
        icon_url = $4,
        website_url = $5,
        is_active = $6,
        display_order = $7
      WHERE id = $8
      RETURNING *
      `,
      [
        name,
        slug,

        req.body.category !== undefined
          ? normalizeNullable(req.body.category)
          : current.category,

        req.body.icon_url !== undefined
          ? normalizeNullable(req.body.icon_url)
          : current.icon_url,

        req.body.website_url !== undefined
          ? normalizeNullable(req.body.website_url)
          : current.website_url,

        req.body.is_active !== undefined
          ? Boolean(req.body.is_active)
          : current.is_active,

        req.body.display_order !== undefined
          ? Number(req.body.display_order) || 0
          : current.display_order,

        id,
      ]
    );

    return res.status(200).json({
      success: true,
      message: "Tecnología actualizada correctamente",
      technology: result.rows[0],
    });
  } catch (error) {
    console.error("Error updateTechnology:", error);

    return res.status(500).json({
      success: false,
      message: "Error actualizando tecnología",
    });
  }
};

/* ============================================
   ELIMINAR TECNOLOGÍA
============================================ */

export const deleteTechnology = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      DELETE FROM technologies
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
        message: "Tecnología no encontrada",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Tecnología eliminada correctamente",
      technology: result.rows[0],
    });
  } catch (error) {
    console.error("Error deleteTechnology:", error);

    return res.status(500).json({
      success: false,
      message: "Error eliminando tecnología",
    });
  }
};

export const updateProjectTechnologies = async (req, res) => {
  const client = await db.connect();

  try {
    const { id } = req.params;
    const { technology_ids } = req.body;

    if (!Array.isArray(technology_ids)) {
      return res.status(400).json({
        success: false,
        message: "technology_ids debe ser un arreglo",
      });
    }

    const uniqueTechnologyIds = [...new Set(technology_ids)];

    await client.query("BEGIN");

    /* ============================================
       VALIDAR PROYECTO
    ============================================ */

    const projectResult = await client.query(
      `
      SELECT id, title
      FROM projects
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (projectResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Proyecto no encontrado",
      });
    }

    /* ============================================
       VALIDAR TECNOLOGÍAS
    ============================================ */

    if (uniqueTechnologyIds.length > 0) {
      const technologiesResult = await client.query(
        `
        SELECT id
        FROM technologies
        WHERE id = ANY($1::uuid[])
        `,
        [uniqueTechnologyIds]
      );

      if (
        technologiesResult.rows.length !==
        uniqueTechnologyIds.length
      ) {
        await client.query("ROLLBACK");

        return res.status(400).json({
          success: false,
          message:
            "Una o más tecnologías enviadas no existen",
        });
      }
    }

    /* ============================================
       ELIMINAR RELACIONES ACTUALES
    ============================================ */

    await client.query(
      `
      DELETE FROM project_technologies
      WHERE project_id = $1
      `,
      [id]
    );

    /* ============================================
       CREAR NUEVAS RELACIONES
    ============================================ */

    for (const technologyId of uniqueTechnologyIds) {
      await client.query(
        `
        INSERT INTO project_technologies (
          project_id,
          technology_id
        )
        VALUES ($1, $2)
        `,
        [id, technologyId]
      );
    }

    /* ============================================
       OBTENER STACK ACTUALIZADO
    ============================================ */

    const result = await client.query(
      `
      SELECT
        t.id,
        t.name,
        t.slug,
        t.category,
        t.icon_url,
        t.website_url
      FROM project_technologies pt
      INNER JOIN technologies t
        ON t.id = pt.technology_id
      WHERE pt.project_id = $1
      ORDER BY
        t.display_order ASC,
        t.name ASC
      `,
      [id]
    );

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message:
        "Tecnologías del proyecto actualizadas correctamente",
      project_id: id,
      technologies: result.rows,
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error(
      "Error updateProjectTechnologies:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error actualizando tecnologías del proyecto",
    });
  } finally {
    client.release();
  }
};