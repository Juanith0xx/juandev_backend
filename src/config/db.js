import pg from "pg";

const { Pool, types } = pg;

/* ============================================
   TIPOS POSTGRESQL
============================================ */

/*
  PostgreSQL DATE (OID 1082)

  Evitamos que Node convierta fechas como
  2026-01-01 a objetos Date con timezone.

  Queremos mantener:
  2026-01-01

  y no:
  2026-01-01T03:00:00.000Z
*/
types.setTypeParser(
  1082,
  (value) => value
);

/* ============================================
   VALIDAR CONFIGURACIÓN
============================================ */

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL no está definida en las variables de entorno"
  );
}

/* ============================================
   CONFIGURACIÓN POSTGRESQL
============================================ */

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL,

  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,

  max: 10,

  ssl:
    process.env.DATABASE_SSL === "true"
      ? {
          rejectUnauthorized: false,
        }
      : false,
});

/* ============================================
   EVENTOS DEL POOL
============================================ */

pool.on("connect", () => {
  if (
    process.env.NODE_ENV ===
    "development"
  ) {
    console.log(
      "✅ Nueva conexión establecida con PostgreSQL"
    );
  }
});

pool.on("error", (error) => {
  console.error(
    "❌ Error inesperado en PostgreSQL:",
    error
  );
});

/* ============================================
   QUERY HELPER
============================================ */

export const query = (
  text,
  params
) => {
  return pool.query(text, params);
};

/* ============================================
   TEST DE CONEXIÓN
============================================ */

export const testDatabaseConnection =
  async () => {
    try {
      const result = await pool.query(`
        SELECT
          NOW() AS database_time,
          current_database() AS database_name
      `);

      return {
        connected: true,
        database:
          result.rows[0]
            .database_name,
        time:
          result.rows[0]
            .database_time,
      };
    } catch (error) {
      console.error(
        "❌ Error comprobando conexión PostgreSQL:",
        error
      );

      return {
        connected: false,
        database: null,
        time: null,
      };
    }
  };

/* ============================================
   EXPORT
============================================ */

export default pool;