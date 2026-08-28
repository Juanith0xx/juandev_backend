const getStorageConfig = () => {
  const supabaseUrl =
    process.env.SUPABASE_URL
      ?.trim()
      .replace(/\/$/, "");

  const serviceRoleKey =
    process.env
      .SUPABASE_SERVICE_ROLE_KEY
      ?.trim();

  const bucket =
    process.env
      .SUPABASE_STORAGE_BUCKET
      ?.trim();

  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    !bucket
  ) {
    const error = new Error(
      "Supabase Storage no está configurado"
    );

    error.statusCode = 503;

    throw error;
  }

  return {
    supabaseUrl,
    serviceRoleKey,
    bucket,
  };
};

const encodeStoragePath = (
  value
) => {
  return value
    .split("/")
    .filter(Boolean)
    .map(encodeURIComponent)
    .join("/");
};

const readErrorResponse = async (
  response
) => {
  const text =
    await response.text();

  if (!text) {
    return `HTTP ${response.status}`;
  }

  try {
    const parsed = JSON.parse(text);

    return (
      parsed.message ||
      parsed.error ||
      text
    );
  } catch {
    return text;
  }
};

export const getStorageStatus = () => {
  const configured = Boolean(
    process.env.SUPABASE_URL?.trim() &&
      process.env
        .SUPABASE_SERVICE_ROLE_KEY
        ?.trim() &&
      process.env
        .SUPABASE_STORAGE_BUCKET
        ?.trim()
  );

  return {
    configured,
    bucket:
      configured
        ? process.env
            .SUPABASE_STORAGE_BUCKET
        : null,
  };
};

export const uploadStorageObject =
  async ({
    buffer,
    path,
    contentType,
  }) => {
    const {
      supabaseUrl,
      serviceRoleKey,
      bucket,
    } = getStorageConfig();

    const encodedPath =
      encodeStoragePath(path);

    const response = await fetch(
      `${supabaseUrl}/storage/v1/object/${encodeURIComponent(
        bucket
      )}/${encodedPath}`,
      {
        method: "POST",
        headers: {
          apikey: serviceRoleKey,
          Authorization:
            `Bearer ${serviceRoleKey}`,
          "Content-Type": contentType,
          "x-upsert": "false",
          "cache-control":
            "3600",
        },
        body: buffer,
      }
    );

    if (!response.ok) {
      const detail =
        await readErrorResponse(
          response
        );

      const error = new Error(
        `Error subiendo archivo a Supabase Storage: ${detail}`
      );

      error.statusCode =
        response.status >= 400 &&
        response.status < 500
          ? 400
          : 502;

      throw error;
    }

    return {
      path,
      bucket,
      public_url:
        `${supabaseUrl}/storage/v1/object/public/${encodeURIComponent(
          bucket
        )}/${encodedPath}`,
    };
  };

export const deleteStorageObject =
  async (path) => {
    const {
      supabaseUrl,
      serviceRoleKey,
      bucket,
    } = getStorageConfig();

    const encodedPath =
      encodeStoragePath(path);

    const response = await fetch(
      `${supabaseUrl}/storage/v1/object/${encodeURIComponent(
        bucket
      )}/${encodedPath}`,
      {
        method: "DELETE",
        headers: {
          apikey: serviceRoleKey,
          Authorization:
            `Bearer ${serviceRoleKey}`,
        },
      }
    );

    if (
      !response.ok &&
      response.status !== 404
    ) {
      const detail =
        await readErrorResponse(
          response
        );

      const error = new Error(
        `Error eliminando archivo de Supabase Storage: ${detail}`
      );

      error.statusCode =
        response.status >= 400 &&
        response.status < 500
          ? 400
          : 502;

      throw error;
    }

    return {
      deleted: true,
      path,
    };
  };

export const storagePathFromPublicUrl = (
  publicUrl
) => {
  const {
    supabaseUrl,
    bucket,
  } = getStorageConfig();

  const prefix =
    `${supabaseUrl}/storage/v1/object/public/${encodeURIComponent(
      bucket
    )}/`;

  if (
    !publicUrl?.startsWith(
      prefix
    )
  ) {
    return null;
  }

  const encodedPath =
    publicUrl.slice(
      prefix.length
    );

  return encodedPath
    .split("/")
    .map((part) =>
      decodeURIComponent(part)
    )
    .join("/");
};
