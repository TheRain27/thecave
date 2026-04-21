import pg from "pg";

const { Pool } = pg;

// Fly.io inyecta DATABASE_URL automáticamente cuando adjuntas una base de datos Postgres
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production"
    ? { rejectUnauthorized: false }
    : false,
});

// ── Crear tablas si no existen ─────────────────────────────────────────────────
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    nick        TEXT PRIMARY KEY,
    hash        TEXT NOT NULL,
    created_at  BIGINT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS threads (
    id           SERIAL PRIMARY KEY,
    no           INT UNIQUE NOT NULL,
    name         TEXT NOT NULL DEFAULT 'Anónimo',
    is_registered BOOLEAN NOT NULL DEFAULT false,
    date         TEXT NOT NULL,
    subject      TEXT,
    comment      TEXT,
    image        TEXT,
    created_at   BIGINT NOT NULL,
    last_activity BIGINT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS replies (
    id           SERIAL PRIMARY KEY,
    thread_id    INT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
    no           INT UNIQUE NOT NULL,
    name         TEXT NOT NULL DEFAULT 'Anónimo',
    is_registered BOOLEAN NOT NULL DEFAULT false,
    date         TEXT NOT NULL,
    comment      TEXT,
    image        TEXT,
    created_at   BIGINT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_replies_thread ON replies(thread_id);
  CREATE INDEX IF NOT EXISTS idx_threads_activity ON threads(last_activity);
`;

export async function testConnection() {
  try {
    await pool.query(SCHEMA);
    console.log("PostgreSQL conectado y esquema listo.");
  } catch (err) {
    console.error("Error conectando a PostgreSQL:", err.message);
    process.exit(1);
  }
}

export default pool;
