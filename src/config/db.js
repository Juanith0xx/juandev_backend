
import pg from "pg";
import { readFileSync } from "node:fs";
import { checkServerIdentity } from "node:tls";

const { Pool, types } = pg;

/* ============================================
   TIPOS POSTGRESQL
============================================ */

// Mantener PostgreSQL DATE como YYYY-MM-DD
types.setTypeParser(1082, (value) => value);

/* ============================================
   VALIDAR CONFIGURACIÓN
============================================ */

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL no está definida en las variables de entorno"
  );
}

const isDevelopment =
  process.env.NODE_ENV === "development";

const sslEnabled =
  process.env.DATABASE_SSL === "true";

const sslCaFile =
  process.env.DATABASE_SSL_CA_FILE;

const sslServerName =
  process.env.DATABASE_SSL_SERVERNAME;

/* ============================================
   CONFIGURACIÓN TLS
============================================ */

const parsedUrl = new URL(databaseUrl);

const sslParameters = [
  "sslmode",
  "sslrootcert",
  "sslcert",
  "sslkey",
  "ssl",
];

const hasSslParameters = sslParameters.some(
  (parameter) => parsedUrl.searchParams.has(parameter)
);

if (hasSslParameters) {
  throw new Error(
    "Elimina los parámetros SSL de DATABASE_URL. " +
    "La configuración TLS se administra desde db.js"
  );
}

const isRailwayProxy =
  parsedUrl.hostname.endsWith(".proxy.rlwy.net");

if (isRailwayProxy && !sslEnabled) {
  throw new Error(
    "La conexión pública de Railway requiere TLS"
  );
}

let ssl = false;

if (sslEnabled) {
  ssl = {
    rejectUnauthorized: true,
    minVersion: "TLSv1.2",
  };

  if (sslCaFile) {
    ssl.ca = readFileSync(sslCaFile, "utf8");
  }

  if (sslServerName) {
    ssl.checkServerIdentity = (hostname, certificate) =>
      checkServerIdentity(sslServerName, certificate);
  }

  if (isRailwayProxy && (!sslCaFile || !sslServerName)) {
    throw new Error(
      "Railway TCP Proxy requiere DATABASE_SSL_CA_FILE " +
      "y DATABASE_SSL_SERVERNAME"
    );
  }
}

/* ============================================
   CONFIGURACIÓN POSTGRESQL
============================================ */

const pool = new Pool({
  connectionString: databaseUrl,

  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,

  max: 10,

  ssl,
});

/* ============================================
   EVENTOS DEL POOL
============================================ */

pool.on("connect", () => {
  if (isDevelopment) {
    console.log(
      "✅ Nueva conexión establecida con PostgreSQL"
    );

    if (sslEnabled) {
      console.log(
        "🔐 TLS habilitado con validación de certificado"
      );
    }
  }
});

pool.on("error", (error) => {
  console.error(
    "❌ Error inesperado en PostgreSQL:",
    error.message
  );
});

/* ============================================
   QUERY HELPER
============================================ */

export const query = (text, params) => {
  return pool.query(text, params);
};

/* ============================================
   TEST DE CONEXIÓN
============================================ */

export const testDatabaseConnection = async () => {
  try {
    const result = await pool.query(`
      SELECT
        NOW() AS database_time,
        current_database() AS database_name
    `);

    return {
      connected: true,
      database: result.rows[0].database_name,
      time: result.rows[0].database_time,
    };
  } catch (error) {
    console.error(
      "❌ Error comprobando conexión PostgreSQL:",
      error.message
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
