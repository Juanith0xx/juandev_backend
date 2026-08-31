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
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return null;
  }

  return value;
};

const isValidUuid = (value) => {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
};

/* ============================================
   GET PROYECTOS PÚBLICOS
============================================ */

export const getPublicProjects = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        p.id,
        p.title,
        p.slug,
        p.short_description,
        p.description,
        p.project_type,

        CASE
          WHEN p.is_confidential = TRUE
            OR p.client_visible = FALSE
          THEN NULL
          ELSE p.client_name
        END AS client_name,

        p.is_confidential,
        p.client_visible,

        CASE
          WHEN p.is_confidential = TRUE
          THEN NULL
          ELSE p.cover_image_url
        END AS cover_image_url,

        CASE
          WHEN p.is_confidential = TRUE
          THEN NULL
          ELSE p.demo_url
        END AS demo_url,

        CASE
          WHEN p.is_confidential = TRUE
          THEN NULL
          ELSE p.github_url
        END AS github_url,
        p.start_date,
        p.end_date,
        p.is_featured,
        p.display_order,
        p.created_at,
        p.updated_at,

        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', t.id,
                'name', t.name,
                'slug', t.slug,
                'category', t.category,
                'icon_url', t.icon_url,
                'website_url', t.website_url,
                'display_order', t.display_order
              )
              ORDER BY
                t.display_order ASC,
                t.name ASC
            )
            FROM project_technologies pt
            INNER JOIN technologies t
              ON t.id = pt.technology_id
            WHERE pt.project_id = p.id
              AND t.is_active = TRUE
          ),
          '[]'::json
        ) AS technologies

      FROM projects p

      WHERE p.is_published = TRUE

      ORDER BY
        p.is_featured DESC,
        p.display_order ASC,
        p.created_at DESC
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      projects: result.rows,
    });
  } catch (error) {
    console.error(
      "Error getPublicProjects:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error obteniendo proyectos",
    });
  }
};

/* ============================================
   GET PROYECTO PÚBLICO POR SLUG
============================================ */

export const getPublicProjectBySlug = async (req, res) => {
  try {
    const { slug } = req.params;

    const result = await db.query(
      `
      SELECT
        p.id,
        p.title,
        p.slug,
        p.short_description,
        p.description,
        p.project_type,

        CASE
          WHEN p.is_confidential = TRUE
            OR p.client_visible = FALSE
          THEN NULL
          ELSE p.client_name
        END AS client_name,

        p.is_confidential,
        p.client_visible,

        CASE
          WHEN p.is_confidential = TRUE
          THEN NULL
          ELSE p.cover_image_url
        END AS cover_image_url,

        CASE
          WHEN p.is_confidential = TRUE
          THEN NULL
          ELSE p.demo_url
        END AS demo_url,

        CASE
          WHEN p.is_confidential = TRUE
          THEN NULL
          ELSE p.github_url
        END AS github_url,
        p.start_date,
        p.end_date,
        p.is_featured,
        p.display_order,
        p.created_at,
        p.updated_at,

        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', t.id,
                'name', t.name,
                'slug', t.slug,
                'category', t.category,
                'icon_url', t.icon_url,
                'website_url', t.website_url,
                'display_order', t.display_order
              )
              ORDER BY
                t.display_order ASC,
                t.name ASC
            )
            FROM project_technologies pt
            INNER JOIN technologies t
              ON t.id = pt.technology_id
            WHERE pt.project_id = p.id
              AND t.is_active = TRUE
          ),
          '[]'::json
        ) AS technologies,

        CASE
          WHEN p.is_confidential = TRUE
          THEN '[]'::json
          ELSE COALESCE(
            (
              SELECT json_agg(
                json_build_object(
                  'id', pi.id,
                  'image_url', pi.image_url,
                  'alt_text', pi.alt_text,
                  'is_cover', pi.is_cover,
                  'display_order', pi.display_order,
                  'created_at', pi.created_at
                )
                ORDER BY
                  pi.is_cover DESC,
                  pi.display_order ASC,
                  pi.created_at ASC
              )
              FROM project_images pi
              WHERE pi.project_id = p.id
            ),
            '[]'::json
          )
        END AS images

      FROM projects p

      WHERE p.slug = $1
        AND p.is_published = TRUE

      LIMIT 1
      `,
      [slug]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Proyecto no encontrado",
      });
    }

    return res.status(200).json({
      success: true,
      project: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error getPublicProjectBySlug:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error obteniendo proyecto",
    });
  }
};

/* ============================================
   GET TODOS LOS PROYECTOS - ADMIN
============================================ */

export const getAdminProjects = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        p.*,

        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', t.id,
                'name', t.name,
                'slug', t.slug,
                'category', t.category,
                'icon_url', t.icon_url,
                'website_url', t.website_url,
                'is_active', t.is_active,
                'display_order', t.display_order
              )
              ORDER BY
                t.display_order ASC,
                t.name ASC
            )
            FROM project_technologies pt
            INNER JOIN technologies t
              ON t.id = pt.technology_id
            WHERE pt.project_id = p.id
          ),
          '[]'::json
        ) AS technologies

      FROM projects p

      ORDER BY
        p.display_order ASC,
        p.created_at DESC
    `);

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      projects: result.rows,
    });
  } catch (error) {
    console.error(
      "Error getAdminProjects:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Error obteniendo proyectos",
    });
  }
};

/* ============================================
   CREAR PROYECTO
============================================ */

export const createProject = async (req, res) => {
  try {
    const {
      title,
      slug,
      short_description,
      description,
      project_type = "PERSONAL",
      client_name,
      is_confidential = false,
      client_visible = true,
      cover_image_url,
      demo_url,
      github_url,
      start_date,
      end_date,
      is_featured = false,
      is_published = false,
      display_order = 0,
    } = req.body;

    /* --------------------------------------------
       VALIDAR TÍTULO
    -------------------------------------------- */

    if (!title?.trim()) {
      return res.status(400).json({
        success: false,
        message:
          "El título del proyecto es obligatorio",
      });
    }

    /* --------------------------------------------
       GENERAR SLUG
    -------------------------------------------- */

    const finalSlug = createSlug(
      slug || title
    );

    if (!finalSlug) {
      return res.status(400).json({
        success: false,
        message:
          "No fue posible generar el slug del proyecto",
      });
    }

    /* --------------------------------------------
       VALIDAR TIPO
    -------------------------------------------- */

    const validProjectTypes = [
      "PERSONAL",
      "PROFESSIONAL",
      "FREELANCE",
      "CONFIDENTIAL",
    ];

    if (
      !validProjectTypes.includes(
        project_type
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Tipo de proyecto inválido",
      });
    }

    /* --------------------------------------------
       VALIDAR FECHAS
    -------------------------------------------- */

    if (
      start_date &&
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

    /* --------------------------------------------
       VALIDAR SLUG DUPLICADO
    -------------------------------------------- */

    const slugExists = await db.query(
      `
      SELECT id
      FROM projects
      WHERE slug = $1
      LIMIT 1
      `,
      [finalSlug]
    );

    if (slugExists.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message:
          "Ya existe un proyecto con ese slug",
      });
    }

    /* --------------------------------------------
       INSERT
    -------------------------------------------- */

    const result = await db.query(
      `
      INSERT INTO projects (
        title,
        slug,
        short_description,
        description,
        project_type,
        client_name,
        is_confidential,
        client_visible,
        cover_image_url,
        demo_url,
        github_url,
        start_date,
        end_date,
        is_featured,
        is_published,
        display_order
      )
      VALUES (
        $1, $2, $3, $4,
        $5, $6, $7, $8,
        $9, $10, $11, $12,
        $13, $14, $15, $16
      )
      RETURNING *
      `,
      [
        title.trim(),
        finalSlug,
        normalizeNullable(
          short_description
        ),
        normalizeNullable(description),
        project_type,
        normalizeNullable(client_name),
        Boolean(is_confidential),
        Boolean(client_visible),
        normalizeNullable(
          cover_image_url
        ),
        normalizeNullable(demo_url),
        normalizeNullable(github_url),
        normalizeNullable(start_date),
        normalizeNullable(end_date),
        Boolean(is_featured),
        Boolean(is_published),
        Number(display_order) || 0,
      ]
    );

    return res.status(201).json({
      success: true,
      message:
        "Proyecto creado correctamente",
      project: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error createProject:",
      error
    );

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message:
          "Ya existe un proyecto con esos datos",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Error creando proyecto",
    });
  }
};

/* ============================================
   ACTUALIZAR PROYECTO
============================================ */

export const updateProject = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    /* --------------------------------------------
       BUSCAR PROYECTO
    -------------------------------------------- */

    const currentResult =
      await db.query(
        `
        SELECT *
        FROM projects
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
        message: "Proyecto no encontrado",
      });
    }

    const current =
      currentResult.rows[0];

    /* --------------------------------------------
       TÍTULO
    -------------------------------------------- */

    const title =
      req.body.title !== undefined
        ? req.body.title.trim()
        : current.title;

    if (!title) {
      return res.status(400).json({
        success: false,
        message:
          "El título del proyecto es obligatorio",
      });
    }

    /* --------------------------------------------
       SLUG
    -------------------------------------------- */

    const slug =
      req.body.slug !== undefined
        ? createSlug(req.body.slug)
        : current.slug;

    if (!slug) {
      return res.status(400).json({
        success: false,
        message:
          "El slug del proyecto no es válido",
      });
    }

    /* --------------------------------------------
       TIPO PROYECTO
    -------------------------------------------- */

    const projectType =
      req.body.project_type !==
      undefined
        ? req.body.project_type
        : current.project_type;

    const validProjectTypes = [
      "PERSONAL",
      "PROFESSIONAL",
      "FREELANCE",
      "CONFIDENTIAL",
    ];

    if (
      !validProjectTypes.includes(
        projectType
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Tipo de proyecto inválido",
      });
    }

    /* --------------------------------------------
       FECHAS
    -------------------------------------------- */

    const startDate =
      req.body.start_date !== undefined
        ? normalizeNullable(
            req.body.start_date
          )
        : current.start_date;

    const endDate =
      req.body.end_date !== undefined
        ? normalizeNullable(
            req.body.end_date
          )
        : current.end_date;

    if (
      startDate &&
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

    /* --------------------------------------------
       VALIDAR SLUG DUPLICADO
    -------------------------------------------- */

    const slugExists = await db.query(
      `
      SELECT id
      FROM projects
      WHERE slug = $1
        AND id <> $2
      LIMIT 1
      `,
      [slug, id]
    );

    if (slugExists.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message:
          "Ya existe otro proyecto con ese slug",
      });
    }

    /* --------------------------------------------
       UPDATE
    -------------------------------------------- */

    const result = await db.query(
      `
      UPDATE projects
      SET
        title = $1,
        slug = $2,
        short_description = $3,
        description = $4,
        project_type = $5,
        client_name = $6,
        is_confidential = $7,
        client_visible = $8,
        cover_image_url = $9,
        demo_url = $10,
        github_url = $11,
        start_date = $12,
        end_date = $13,
        is_featured = $14,
        is_published = $15,
        display_order = $16
      WHERE id = $17
      RETURNING *
      `,
      [
        title,
        slug,

        req.body
          .short_description !==
        undefined
          ? normalizeNullable(
              req.body
                .short_description
            )
          : current.short_description,

        req.body.description !==
        undefined
          ? normalizeNullable(
              req.body.description
            )
          : current.description,

        projectType,

        req.body.client_name !==
        undefined
          ? normalizeNullable(
              req.body.client_name
            )
          : current.client_name,

        req.body
          .is_confidential !==
        undefined
          ? Boolean(
              req.body
                .is_confidential
            )
          : current.is_confidential,

        req.body.client_visible !==
        undefined
          ? Boolean(
              req.body.client_visible
            )
          : current.client_visible,

        req.body
          .cover_image_url !==
        undefined
          ? normalizeNullable(
              req.body
                .cover_image_url
            )
          : current.cover_image_url,

        req.body.demo_url !==
        undefined
          ? normalizeNullable(
              req.body.demo_url
            )
          : current.demo_url,

        req.body.github_url !==
        undefined
          ? normalizeNullable(
              req.body.github_url
            )
          : current.github_url,

        startDate,
        endDate,

        req.body.is_featured !==
        undefined
          ? Boolean(
              req.body.is_featured
            )
          : current.is_featured,

        req.body.is_published !==
        undefined
          ? Boolean(
              req.body.is_published
            )
          : current.is_published,

        req.body.display_order !==
        undefined
          ? Number(
              req.body.display_order
            ) || 0
          : current.display_order,

        id,
      ]
    );

    return res.status(200).json({
      success: true,
      message:
        "Proyecto actualizado correctamente",
      project: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error updateProject:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error actualizando proyecto",
    });
  }
};

/* ============================================
   ACTUALIZAR TECNOLOGÍAS DE UN PROYECTO
============================================ */

export const updateProjectTechnologies =
  async (req, res) => {
    const client = await db.connect();

    let transactionStarted = false;

    try {
      const { id } = req.params;
      const { technology_ids } =
        req.body;

      /* --------------------------------------------
         VALIDAR PROJECT ID
      -------------------------------------------- */

      if (!isValidUuid(id)) {
        return res.status(400).json({
          success: false,
          message:
            "ID de proyecto inválido",
        });
      }

      /* --------------------------------------------
         VALIDAR BODY
      -------------------------------------------- */

      if (
        !Array.isArray(
          technology_ids
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "technology_ids debe ser un arreglo",
        });
      }

      /* --------------------------------------------
         ELIMINAR IDS DUPLICADOS
      -------------------------------------------- */

      const uniqueTechnologyIds = [
        ...new Set(technology_ids),
      ];

      /* --------------------------------------------
         VALIDAR UUIDS
      -------------------------------------------- */

      const invalidTechnologyId =
        uniqueTechnologyIds.find(
          (technologyId) =>
            !isValidUuid(
              technologyId
            )
        );

      if (invalidTechnologyId) {
        return res.status(400).json({
          success: false,
          message:
            "Uno o más IDs de tecnologías no son válidos",
        });
      }

      /* --------------------------------------------
         INICIAR TRANSACCIÓN
      -------------------------------------------- */

      await client.query("BEGIN");

      transactionStarted = true;

      /* --------------------------------------------
         VALIDAR PROYECTO
      -------------------------------------------- */

      const projectResult =
        await client.query(
          `
          SELECT
            id,
            title
          FROM projects
          WHERE id = $1
          LIMIT 1
          `,
          [id]
        );

      if (
        projectResult.rows.length ===
        0
      ) {
        await client.query(
          "ROLLBACK"
        );

        transactionStarted = false;

        return res.status(404).json({
          success: false,
          message:
            "Proyecto no encontrado",
        });
      }

      /* --------------------------------------------
         VALIDAR TECNOLOGÍAS
      -------------------------------------------- */

      if (
        uniqueTechnologyIds.length >
        0
      ) {
        const technologiesResult =
          await client.query(
            `
            SELECT id
            FROM technologies
            WHERE id = ANY($1::uuid[])
            `,
            [uniqueTechnologyIds]
          );

        if (
          technologiesResult.rows
            .length !==
          uniqueTechnologyIds.length
        ) {
          await client.query(
            "ROLLBACK"
          );

          transactionStarted = false;

          return res
            .status(400)
            .json({
              success: false,
              message:
                "Una o más tecnologías enviadas no existen",
            });
        }
      }

      /* --------------------------------------------
         ELIMINAR RELACIONES ACTUALES
      -------------------------------------------- */

      await client.query(
        `
        DELETE FROM project_technologies
        WHERE project_id = $1
        `,
        [id]
      );

      /* --------------------------------------------
         CREAR NUEVAS RELACIONES
      -------------------------------------------- */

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

      /* --------------------------------------------
         OBTENER TECNOLOGÍAS ACTUALIZADAS
      -------------------------------------------- */

      const technologiesResult =
        await client.query(
          `
          SELECT
            t.id,
            t.name,
            t.slug,
            t.category,
            t.icon_url,
            t.website_url,
            t.is_active,
            t.display_order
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

      /* --------------------------------------------
         COMMIT
      -------------------------------------------- */

      await client.query("COMMIT");

      transactionStarted = false;

      return res.status(200).json({
        success: true,
        message:
          "Tecnologías del proyecto actualizadas correctamente",

        project: {
          id: projectResult.rows[0]
            .id,
          title:
            projectResult.rows[0]
              .title,
        },

        total:
          technologiesResult.rows
            .length,

        technologies:
          technologiesResult.rows,
      });
    } catch (error) {
      if (transactionStarted) {
        try {
          await client.query(
            "ROLLBACK"
          );
        } catch (rollbackError) {
          console.error(
            "Error realizando rollback:",
            rollbackError
          );
        }
      }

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

/* ============================================
   ELIMINAR PROYECTO
============================================ */

export const deleteProject = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    if (!isValidUuid(id)) {
      return res.status(400).json({
        success: false,
        message:
          "ID de proyecto inválido",
      });
    }

    const result = await db.query(
      `
      DELETE FROM projects
      WHERE id = $1
      RETURNING
        id,
        title,
        slug
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Proyecto no encontrado",
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "Proyecto eliminado correctamente",
      project: result.rows[0],
    });
  } catch (error) {
    console.error(
      "Error deleteProject:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Error eliminando proyecto",
    });
  }
};