import crypto from "crypto";
import path from "path";

import {
  deleteStorageObject,
  getStorageStatus,
  storagePathFromPublicUrl,
  uploadStorageObject,
} from "../services/storage.service.js";

const ALLOWED_MIME_TYPES =
  new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/avif",
    "image/gif",
    "application/pdf",
  ]);

const EXTENSIONS_BY_TYPE = {
  "image/jpeg": [
    ".jpg",
    ".jpeg",
  ],
  "image/png": [
    ".png",
  ],
  "image/webp": [
    ".webp",
  ],
  "image/avif": [
    ".avif",
  ],
  "image/gif": [
    ".gif",
  ],
  "application/pdf": [
    ".pdf",
  ],
};

/* ============================================
   HELPERS
============================================ */

const sanitizeFolder = (
  value = "general"
) => {
  const folder = value
    .toString()
    .trim()
    .replace(/\\/g, "/")
    .replace(/\.{2,}/g, "")
    .replace(
      /[^a-zA-Z0-9/_-]+/g,
      "-"
    )
    .replace(
      /^\/+|\/+$/g,
      ""
    )
    .replace(
      /\/{2,}/g,
      "/"
    );

  return folder || "general";
};

const safeExtension = (
  filename,
  contentType
) => {
  const extension = path
    .extname(
      filename || ""
    )
    .toLowerCase()
    .replace(
      /[^.a-z0-9]/g,
      ""
    );

  const allowed =
    EXTENSIONS_BY_TYPE[
      contentType
    ] || [];

  if (
    extension &&
    allowed.includes(
      extension
    )
  ) {
    return extension;
  }

  return (
    allowed[0] || ""
  );
};

/* ============================================
   STATUS
============================================ */

export const getAdminStorageStatus = (
  req,
  res
) => {
  return res.status(200).json({
    success: true,
    storage:
      getStorageStatus(),
  });
};

/* ============================================
   UPLOAD
============================================ */

export const uploadAsset = async (
  req,
  res
) => {
  try {
    const contentType =
      req.headers[
        "content-type"
      ]
        ?.split(";")[0]
        .trim()
        .toLowerCase();

    if (
      !contentType ||
      !ALLOWED_MIME_TYPES.has(
        contentType
      )
    ) {
      return res
        .status(415)
        .json({
          success: false,
          message:
            "Tipo de archivo no permitido. Usa JPG, PNG, WEBP, AVIF, GIF o PDF.",
        });
    }

    if (
      !Buffer.isBuffer(
        req.body
      ) ||
      req.body.length === 0
    ) {
      return res
        .status(400)
        .json({
          success: false,
          message:
            "Debes enviar el archivo en el cuerpo de la solicitud",
        });
    }

    const originalName =
      req.headers[
        "x-file-name"
      ]
        ?.toString()
        .trim() ||
      "archivo";

    const folder =
      sanitizeFolder(
        req.headers[
          "x-folder"
        ]
      );

    const extension =
      safeExtension(
        originalName,
        contentType
      );

    const dateFolder =
      new Date()
        .toISOString()
        .slice(
          0,
          10
        );

    /*
      La ruta siempre es única.
      Así evitamos sobrescribir blobs y
      podemos utilizar caché sin problemas.
    */
    const storagePath =
      `${folder}/${dateFolder}/${crypto.randomUUID()}${extension}`;

    const uploaded =
      await uploadStorageObject({
        buffer:
          req.body,
        path:
          storagePath,
        contentType,
      });

    return res
      .status(201)
      .json({
        success: true,
        message:
          "Archivo subido correctamente",
        asset: {
          ...uploaded,
          original_name:
            originalName,
          content_type:
            contentType,
          size_bytes:
            req.body.length,
        },
      });
  } catch (error) {
    console.error(
      "Error uploadAsset:",
      error
    );

    return res
      .status(
        error.statusCode ||
        500
      )
      .json({
        success: false,
        message:
          error.message ||
          "Error subiendo archivo",
      });
  }
};

/* ============================================
   DELETE
============================================ */

export const deleteAsset = async (
  req,
  res
) => {
  try {
    const {
      path: storagePath,
      public_url,
    } = req.body;

    const finalPath =
      storagePath?.trim() ||
      storagePathFromPublicUrl(
        public_url?.trim()
      );

    if (!finalPath) {
      return res
        .status(400)
        .json({
          success: false,
          message:
            "Debes indicar path o una public_url válida de Vercel Blob",
        });
    }

    const result =
      await deleteStorageObject(
        finalPath
      );

    return res
      .status(200)
      .json({
        success: true,
        message:
          "Archivo eliminado correctamente",
        asset: result,
      });
  } catch (error) {
    console.error(
      "Error deleteAsset:",
      error
    );

    return res
      .status(
        error.statusCode ||
        500
      )
      .json({
        success: false,
        message:
          error.message ||
          "Error eliminando archivo",
      });
  }
};
