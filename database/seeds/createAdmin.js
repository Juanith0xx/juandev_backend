import "dotenv/config";
import bcrypt from "bcrypt";
import pg from "pg";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL no está definida"
  );
}

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL,

  ssl:
    process.env.DATABASE_SSL === "true"
      ? {
          rejectUnauthorized: false,
        }
      : false,
});

const createAdmin = async () => {
  const {
    ADMIN_FIRST_NAME,
    ADMIN_LAST_NAME,
    ADMIN_EMAIL,
    ADMIN_PASSWORD,
  } = process.env;

  if (
    !ADMIN_FIRST_NAME ||
    !ADMIN_LAST_NAME ||
    !ADMIN_EMAIL ||
    !ADMIN_PASSWORD
  ) {
    console.error("❌ Faltan variables ADMIN_* en el archivo .env");
    process.exit(1);
  }

  try {
    const normalizedEmail = ADMIN_EMAIL.trim().toLowerCase();

    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);

    const result = await pool.query(
      `
      INSERT INTO users (
        first_name,
        last_name,
        email,
        password_hash,
        role,
        is_active
      )
      VALUES ($1, $2, $3, $4, 'ADMIN', TRUE)

      ON CONFLICT (email)
      DO UPDATE SET
        first_name = EXCLUDED.first_name,
        last_name = EXCLUDED.last_name,
        password_hash = EXCLUDED.password_hash,
        role = 'ADMIN',
        is_active = TRUE,
        updated_at = NOW()

      RETURNING
        id,
        first_name,
        last_name,
        email,
        role,
        is_active,
        created_at;
      `,
      [
        ADMIN_FIRST_NAME.trim(),
        ADMIN_LAST_NAME.trim(),
        normalizedEmail,
        passwordHash,
      ]
    );

    const admin = result.rows[0];

    console.log("");
    console.log("======================================");
    console.log("✅ ADMINISTRADOR CREADO / ACTUALIZADO");
    console.log("======================================");
    console.log(`ID: ${admin.id}`);
    console.log(`Nombre: ${admin.first_name} ${admin.last_name}`);
    console.log(`Email: ${admin.email}`);
    console.log(`Rol: ${admin.role}`);
    console.log(`Activo: ${admin.is_active}`);
    console.log("======================================");
    console.log("");
  } catch (error) {
    console.error("❌ Error creando administrador:");
    console.error(error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

createAdmin();