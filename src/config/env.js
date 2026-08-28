const required = (
  name,
  errors
) => {
  if (
    !process.env[name]?.trim()
  ) {
    errors.push(
      `${name} no está definida`
    );
  }
};

/* ============================================
   VALIDAR VARIABLES DE ENTORNO
============================================ */

export const validateEnvironment =
  () => {
    const errors = [];

    /* ==========================================
       VARIABLES OBLIGATORIAS GENERALES
    ========================================== */

    required(
      "DATABASE_URL",
      errors
    );

    required(
      "JWT_SECRET",
      errors
    );

    /* ==========================================
       PRODUCCIÓN
    ========================================== */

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
      process.env.JWT_SECRET.length <
        32
    ) {
      errors.push(
        "JWT_SECRET debe tener al menos 32 caracteres en producción"
      );
    }

    /* ==========================================
       GOOGLE
       Opcional, pero si se configura alguna
       variable OAuth deben estar todas.
    ========================================== */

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
            process.env[
              key
            ]?.trim()
          )
      );

    if (googleConfigured) {
      for (
        const key of googleKeys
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

    /* ==========================================
       GOOGLE CALENDAR PROVIDER USER
    ========================================== */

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

    /* ==========================================
       SUPABASE STORAGE
       COMPLETAMENTE OPCIONAL
    ========================================== */

    const supabaseUrl =
      process.env.SUPABASE_URL?.trim();

    const supabaseServiceRoleKey =
      process.env
        .SUPABASE_SERVICE_ROLE_KEY
        ?.trim();

    /*
     * Supabase solo se considera habilitado
     * cuando existe alguna de sus credenciales.
     *
     * SUPABASE_STORAGE_BUCKET por sí solo
     * NO activa la integración.
     */

    const storageConfigured =
      Boolean(
        supabaseUrl ||
          supabaseServiceRoleKey
      );

    if (storageConfigured) {
      required(
        "SUPABASE_URL",
        errors
      );

      required(
        "SUPABASE_SERVICE_ROLE_KEY",
        errors
      );

      required(
        "SUPABASE_STORAGE_BUCKET",
        errors
      );
    }

    /* ==========================================
       RESULTADO
    ========================================== */

    if (errors.length > 0) {
      throw new Error(
        `Configuración inválida:\n- ${errors.join(
          "\n- "
        )}`
      );
    }

    /* ==========================================
       LOG DE CONFIGURACIÓN
       Sin exponer secretos
    ========================================== */

    if (
      process.env.NODE_ENV ===
      "development"
    ) {
      console.log(
        "✅ Variables de entorno validadas"
      );

      console.log(
        `Google: ${
          googleConfigured
            ? "configurado"
            : "deshabilitado"
        }`
      );

      console.log(
        `Supabase Storage: ${
          storageConfigured
            ? "configurado"
            : "deshabilitado"
        }`
      );
    }
  };