import "dotenv/config";

import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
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
    process.env.DATABASE_SSL ===
    "true"
      ? {
          rejectUnauthorized: false,
        }
      : false,
});

const __filename =
  fileURLToPath(import.meta.url);

const __dirname =
  path.dirname(__filename);

const migrationsDir =
  path.join(
    __dirname,
    "migrations"
  );

const checksum = (content) =>
  crypto
    .createHash("sha256")
    .update(content)
    .digest("hex");

const run = async () => {
  const client =
    await pool.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        checksum VARCHAR(64) NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const files = (
      await fs.readdir(
        migrationsDir
      )
    )
      .filter((file) =>
        file.endsWith(".sql")
      )
      .sort();

    for (const filename of files) {
      const fullPath =
        path.join(
          migrationsDir,
          filename
        );

      const sql =
        await fs.readFile(
          fullPath,
          "utf8"
        );

      // Accept historical checksums from both Windows and Unix checkouts.
      const normalized = sql.replaceAll("\r\n", "\n");
      const fileChecksum = checksum(normalized);

      const applied =
        await client.query(
          `
          SELECT
            filename,
            checksum
          FROM schema_migrations
          WHERE filename = $1
          LIMIT 1
          `,
          [filename]
        );

      if (
        applied.rows.length > 0
      ) {
        const previous = applied.rows[0].checksum;
        if (previous !== fileChecksum && previous !== checksum(sql) &&
            previous !== checksum(normalized.replaceAll("\n", "\r\n"))) {
          throw new Error(
            `La migración ${filename} ya fue aplicada, pero su contenido cambió`
          );
        }

        console.log(
          `↷ ${filename} ya aplicada`
        );

        continue;
      }

      console.log(
        `→ Aplicando ${filename}`
      );

      await client.query("BEGIN");

      try {
        await client.query(sql);

        await client.query(
          `
          INSERT INTO schema_migrations (
            filename,
            checksum
          )
          VALUES ($1, $2)
          `,
          [
            filename,
            fileChecksum,
          ]
        );

        await client.query(
          "COMMIT"
        );

        console.log(
          `✓ ${filename}`
        );
      } catch (error) {
        await client.query(
          "ROLLBACK"
        );

        throw error;
      }
    }

    console.log(
      "✅ Migraciones completadas"
    );
  } finally {
    client.release();
    await pool.end();
  }
};

run().catch((error) => {
  console.error(
    "❌ Error ejecutando migraciones:"
  );
  console.error(error);
  process.exit(1);
});
