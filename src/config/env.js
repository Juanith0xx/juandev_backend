const required = (
  name,
  errors
) => {
  if (!process.env[name]?.trim()) {
    errors.push(
      `${name} no está definida`
    );
  }
};

export const validateEnvironment = () => {
  const errors = [];

  required(
    "DATABASE_URL",
    errors
  );

  required(
    "JWT_SECRET",
    errors
  );

  if (
    process.env.NODE_ENV ===
      "production" &&
    !process.env.FRONTEND_URL?.trim()
  ) {
    errors.push(
      "FRONTEND_URL es obligatoria en producción"
    );
  }

  if (
    process.env.NODE_ENV ===
      "production" &&
    process.env.JWT_SECRET &&
    process.env.JWT_SECRET.length < 32
  ) {
    errors.push(
      "JWT_SECRET debe tener al menos 32 caracteres en producción"
    );
  }

  /* ============================================
     GOOGLE CALENDAR
  ============================================ */

  const googleKeys = [
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "GOOGLE_REDIRECT_URI",
    "GOOGLE_TOKEN_ENCRYPTION_KEY",
  ];

  const googleConfigured =
    googleKeys.some(
      (key) =>
        Boolean(
          process.env[key]?.trim()
        )
    );

  if (googleConfigured) {
    for (
      const key of
      googleKeys
    ) {
      required(
        key,
        errors
      );
    }

    if (
      process.env
        .GOOGLE_TOKEN_ENCRYPTION_KEY
    ) {
      try {
        const key =
          Buffer.from(
            process.env
              .GOOGLE_TOKEN_ENCRYPTION_KEY,
            "base64"
          );

        if (
          key.length !== 32
        ) {
          errors.push(
            "GOOGLE_TOKEN_ENCRYPTION_KEY debe representar 32 bytes"
          );
        }
      } catch {
        errors.push(
          "GOOGLE_TOKEN_ENCRYPTION_KEY no es Base64 válido"
        );
      }
    }
  }

  if (
    process.env
      .GOOGLE_CALENDAR_PROVIDER_USER_ID
      ?.trim() &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      process.env
        .GOOGLE_CALENDAR_PROVIDER_USER_ID
        .trim()
    )
  ) {
    errors.push(
      "GOOGLE_CALENDAR_PROVIDER_USER_ID debe ser un UUID válido"
    );
  }

  /* ============================================
     VERCEL BLOB

     No se fuerza al arrancar el backend.
     Si BLOB_READ_WRITE_TOKEN no existe,
     /api/storage/status responderá configured=false
     y el administrador deshabilitará la subida.

     Esto evita que una configuración de Storage
     incompleta impida arrancar toda la API.
  ============================================ */

  if (errors.length > 0) {
    throw new Error(
      `Configuración inválida:\n- ${errors.join(
        "\n- "
      )}`
    );
  }
};
