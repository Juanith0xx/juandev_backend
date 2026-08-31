import {
  del,
  put,
} from "@vercel/blob";

/* ============================================
   CONFIGURACIÓN
============================================ */

const getStorageToken = () => {
  const token =
    process.env
      .BLOB_READ_WRITE_TOKEN
      ?.trim();

  if (!token) {
    const error = new Error(
      "Vercel Blob no está configurado"
    );

    error.statusCode = 503;

    throw error;
  }

  return token;
};

/* ============================================
   ESTADO DEL STORAGE
============================================ */

export const getStorageStatus = () => {
  const configured = Boolean(
    process.env
      .BLOB_READ_WRITE_TOKEN
      ?.trim()
  );

  return {
    configured,
    provider: "vercel_blob",
    access: "public",
  };
};

/* ============================================
   SUBIR ARCHIVO
============================================ */

export const uploadStorageObject =
  async ({
    buffer,
    path,
    contentType,
  }) => {
    const token =
      getStorageToken();

    try {
      const blob = await put(
        path,
        buffer,
        {
          access: "public",
          token,
          contentType,
          addRandomSuffix: false,
          allowOverwrite: false,
          cacheControlMaxAge: 3600,
        }
      );

      return {
        path: blob.pathname,
        public_url: blob.url,
        download_url:
          blob.downloadUrl || null,
        content_type:
          blob.contentType ||
          contentType ||
          null,
        etag:
          blob.etag || null,
        provider:
          "vercel_blob",
      };
    } catch (cause) {
      console.error(
        "Error Vercel Blob put:",
        cause
      );

      const error = new Error(
        `Error subiendo archivo a Vercel Blob: ${
          cause?.message ||
          "error desconocido"
        }`
      );

      error.statusCode =
        cause?.statusCode ||
        cause?.status ||
        502;

      throw error;
    }
  };

/* ============================================
   ELIMINAR ARCHIVO
============================================ */

export const deleteStorageObject =
  async (urlOrPathname) => {
    const token =
      getStorageToken();

    if (
      !urlOrPathname ||
      !String(
        urlOrPathname
      ).trim()
    ) {
      const error = new Error(
        "Debes indicar el archivo que deseas eliminar"
      );

      error.statusCode = 400;

      throw error;
    }

    const target =
      String(
        urlOrPathname
      ).trim();

    try {
      await del(
        target,
        {
          token,
        }
      );

      return {
        deleted: true,
        path: target,
        provider:
          "vercel_blob",
      };
    } catch (cause) {
      console.error(
        "Error Vercel Blob del:",
        cause
      );

      const error = new Error(
        `Error eliminando archivo de Vercel Blob: ${
          cause?.message ||
          "error desconocido"
        }`
      );

      error.statusCode =
        cause?.statusCode ||
        cause?.status ||
        502;

      throw error;
    }
  };

/* ============================================
   VALIDAR URL PÚBLICA DE VERCEL BLOB

   Mantenemos este nombre para no romper
   projectImages.controller.js.

   Retornamos la URL completa porque del()
   acepta URL o pathname.
============================================ */

export const storagePathFromPublicUrl = (
  publicUrl
) => {
  if (
    !publicUrl ||
    typeof publicUrl !== "string"
  ) {
    return null;
  }

  try {
    const url =
      new URL(
        publicUrl.trim()
      );

    const isVercelBlob =
      url.protocol === "https:" &&
      url.hostname.endsWith(
        ".blob.vercel-storage.com"
      );

    if (!isVercelBlob) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
};
