import db from "../config/db.js";

import {
  deleteStorageObject,
  getStorageStatus,
  storagePathFromPublicUrl,
} from "../services/storage.service.js";


const cleanupStoredAsset = async (
  imageUrl
) => {
  try {
    if (
      !getStorageStatus()
        .configured
    ) {
      return {
        attempted: false,
        deleted: false,
      };
    }

    const storagePath =
      storagePathFromPublicUrl(
        imageUrl
      );

    if (!storagePath) {
      return {
        attempted: false,
        deleted: false,
      };
    }

    await deleteStorageObject(
      storagePath
    );

    return {
      attempted: true,
      deleted: true,
    };
  } catch (error) {
    console.error(
      "Error limpiando archivo de Vercel Blob:",
      error
    );

    return {
      attempted: true,
      deleted: false,
    };
  }
};

/* ============================================
   OBTENER IMÁGENES DE PROYECTO
============================================ */

export const getProjectImages = async (req, res) => {
  try {
    const { projectId } = req.params;

    const projectResult = await db.query(
      `
      SELECT
        id,
        title,
        is_published,
        is_confidential
      FROM projects
      WHERE id = $1
      LIMIT 1
      `,
      [projectId]
    );

    if (projectResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Proyecto no encontrado",
      });
    }

    const project =
      projectResult.rows[0];

    if (
      !project.is_published ||
      project.is_confidential
    ) {
      return res.status(404).json({
        success: false,
        message: "Proyecto no encontrado",
      });
    }

    const result = await db.query(
      `
      SELECT
        id,
        project_id,
        image_url,
        alt_text,
        is_cover,
        display_order,
        created_at
      FROM project_images
      WHERE project_id = $1
      ORDER BY
        is_cover DESC,
        display_order ASC,
        created_at ASC
      `,
      [projectId]
    );

    return res.status(200).json({
      success: true,
      total: result.rows.length,
      images: result.rows,
    });
  } catch (error) {
    console.error("Error getProjectImages:", error);

    return res.status(500).json({
      success: false,
      message: "Error obteniendo imágenes del proyecto",
    });
  }
};


/* ============================================
   OBTENER IMÁGENES DE PROYECTO - ADMIN
============================================ */

export const getAdminProjectImages = async (req, res) => {
  try {
    const { projectId } = req.params;

    const projectResult = await db.query(
      `
      SELECT
        id,
        title,
        is_published,
        is_confidential
      FROM projects
      WHERE id = $1
      LIMIT 1
      `,
      [projectId]
    );

    if (projectResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Proyecto no encontrado",
      });
    }

    const result = await db.query(
      `
      SELECT
        id,
        project_id,
        image_url,
        alt_text,
        is_cover,
        display_order,
        created_at
      FROM project_images
      WHERE project_id = $1
      ORDER BY
        is_cover DESC,
        display_order ASC,
        created_at ASC
      `,
      [projectId]
    );

    return res.status(200).json({
      success: true,
      project: projectResult.rows[0],
      total: result.rows.length,
      images: result.rows,
    });
  } catch (error) {
    console.error("Error getAdminProjectImages:", error);

    return res.status(500).json({
      success: false,
      message: "Error obteniendo imágenes del proyecto",
    });
  }
};

/* ============================================
   CREAR IMAGEN
============================================ */

export const createProjectImage = async (req, res) => {
  const client = await db.connect();

  let transactionStarted = false;

  try {
    const { projectId } = req.params;

    const {
      image_url,
      alt_text,
      is_cover = false,
      display_order = 0,
    } = req.body;

    if (!image_url?.trim()) {
      return res.status(400).json({
        success: false,
        message: "La URL de la imagen es obligatoria",
      });
    }

    await client.query("BEGIN");

    transactionStarted = true;

    /* ============================================
       VALIDAR PROYECTO
    ============================================ */

    const projectResult = await client.query(
      `
      SELECT
        id,
        title,
        is_confidential
      FROM projects
      WHERE id = $1
      LIMIT 1
      `,
      [projectId]
    );

    if (projectResult.rows.length === 0) {
      await client.query("ROLLBACK");

      transactionStarted = false;

      return res.status(404).json({
        success: false,
        message: "Proyecto no encontrado",
      });
    }

    /*
      Si el proyecto es confidencial dejamos bloqueada
      la carga de imágenes reales por seguridad.
    */

    if (projectResult.rows[0].is_confidential) {
      await client.query("ROLLBACK");

      transactionStarted = false;

      return res.status(403).json({
        success: false,
        message:
          "No se pueden agregar imágenes a un proyecto confidencial",
      });
    }

    /* ============================================
       SI ES COVER, QUITAR COVER ANTERIOR
    ============================================ */

    if (Boolean(is_cover)) {
      await client.query(
        `
        UPDATE project_images
        SET is_cover = FALSE
        WHERE project_id = $1
        `,
        [projectId]
      );
    }

    /* ============================================
       INSERTAR IMAGEN
    ============================================ */

    const result = await client.query(
      `
      INSERT INTO project_images (
        project_id,
        image_url,
        alt_text,
        is_cover,
        display_order
      )
      VALUES (
        $1, $2, $3, $4, $5
      )
      RETURNING *
      `,
      [
        projectId,
        image_url.trim(),
        alt_text?.trim() || null,
        Boolean(is_cover),
        Number(display_order) || 0,
      ]
    );

    if (Boolean(is_cover)) {
      await client.query(
        `
        UPDATE projects
        SET cover_image_url = $1
        WHERE id = $2
        `,
        [
          result.rows[0].image_url,
          projectId,
        ]
      );
    }

    await client.query("COMMIT");

    transactionStarted = false;

    return res.status(201).json({
      success: true,
      message: "Imagen agregada correctamente",
      image: result.rows[0],
    });
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error(
          "Error realizando rollback:",
          rollbackError
        );
      }
    }

    console.error("Error createProjectImage:", error);

    return res.status(500).json({
      success: false,
      message: "Error agregando imagen",
    });
  } finally {
    client.release();
  }
};

/* ============================================
   ACTUALIZAR IMAGEN
============================================ */

export const updateProjectImage = async (req, res) => {
  const client = await db.connect();

  let transactionStarted = false;

  try {
    const { id } = req.params;

    await client.query("BEGIN");

    transactionStarted = true;

    const currentResult = await client.query(
      `
      SELECT *
      FROM project_images
      WHERE id = $1
      LIMIT 1
      `,
      [id]
    );

    if (currentResult.rows.length === 0) {
      await client.query("ROLLBACK");

      transactionStarted = false;

      return res.status(404).json({
        success: false,
        message: "Imagen no encontrada",
      });
    }

    const current = currentResult.rows[0];

    const imageUrl =
      req.body.image_url !== undefined
        ? req.body.image_url.trim()
        : current.image_url;

    if (!imageUrl) {
      await client.query("ROLLBACK");

      transactionStarted = false;

      return res.status(400).json({
        success: false,
        message: "La URL de la imagen es obligatoria",
      });
    }

    const isCover =
      req.body.is_cover !== undefined
        ? Boolean(req.body.is_cover)
        : current.is_cover;

    if (isCover) {
      await client.query(
        `
        UPDATE project_images
        SET is_cover = FALSE
        WHERE project_id = $1
          AND id <> $2
        `,
        [current.project_id, id]
      );
    }

    const result = await client.query(
      `
      UPDATE project_images
      SET
        image_url = $1,
        alt_text = $2,
        is_cover = $3,
        display_order = $4
      WHERE id = $5
      RETURNING *
      `,
      [
        imageUrl,

        req.body.alt_text !== undefined
          ? req.body.alt_text?.trim() || null
          : current.alt_text,

        isCover,

        req.body.display_order !== undefined
          ? Number(req.body.display_order) || 0
          : current.display_order,

        id,
      ]
    );

    if (isCover) {
      await client.query(
        `
        UPDATE projects
        SET cover_image_url = $1
        WHERE id = $2
        `,
        [
          result.rows[0].image_url,
          current.project_id,
        ]
      );
    } else if (
      current.is_cover &&
      !isCover
    ) {
      await client.query(
        `
        UPDATE projects
        SET cover_image_url = NULL
        WHERE id = $1
        `,
        [current.project_id]
      );
    }

    await client.query("COMMIT");

    transactionStarted = false;

    let storageCleanup = {
      attempted: false,
      deleted: false,
    };

    if (
      imageUrl !==
      current.image_url
    ) {
      storageCleanup =
        await cleanupStoredAsset(
          current.image_url
        );
    }

    return res.status(200).json({
      success: true,
      message: "Imagen actualizada correctamente",
      image: result.rows[0],
      storage_cleanup:
        storageCleanup,
    });
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error(
          "Error realizando rollback:",
          rollbackError
        );
      }
    }

    console.error("Error updateProjectImage:", error);

    return res.status(500).json({
      success: false,
      message: "Error actualizando imagen",
    });
  } finally {
    client.release();
  }
};

/* ============================================
   ELIMINAR IMAGEN
============================================ */

export const deleteProjectImage = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `
      DELETE FROM project_images
      WHERE id = $1
      RETURNING
        id,
        project_id,
        image_url,
        is_cover
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Imagen no encontrada",
      });
    }

    if (result.rows[0].is_cover) {
      await db.query(
        `
        UPDATE projects
        SET cover_image_url = NULL
        WHERE id = $1
        `,
        [
          result.rows[0]
            .project_id,
        ]
      );
    }

    const storageCleanup =
      await cleanupStoredAsset(
        result.rows[0].image_url
      );

    return res.status(200).json({
      success: true,
      message: "Imagen eliminada correctamente",
      image: result.rows[0],
      storage_cleanup:
        storageCleanup,
    });
  } catch (error) {
    console.error("Error deleteProjectImage:", error);

    return res.status(500).json({
      success: false,
      message: "Error eliminando imagen",
    });
  }
};