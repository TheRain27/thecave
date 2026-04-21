import pg from "pg";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const { Pool } = pg;

// Fly.io inyecta DATABASE_URL automáticamente cuando adjuntas una DB de Postgres
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production"
    ? { rejectUnauthorized: false }
    : false,
});

// Ejecuta el schema al arrancar (CREATE TABLE IF NOT EXISTS → seguro correrlo siempre)
export async function initDB() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const schema = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf-8");
  await pool.query(schema);
  console.log("✓ Base de datos inicializada");
}

export default pool;
