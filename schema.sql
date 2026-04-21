-- ─── TheCave · Schema PostgreSQL ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS users (
  nick        TEXT PRIMARY KEY,
  hash        TEXT NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS threads (
  id            SERIAL PRIMARY KEY,
  no            INTEGER UNIQUE NOT NULL,
  name          TEXT NOT NULL DEFAULT 'Anónimo',
  is_registered BOOLEAN DEFAULT FALSE,
  subject       TEXT,
  comment       TEXT,
  image_url     TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  last_activity TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS replies (
  id            SERIAL PRIMARY KEY,
  no            INTEGER UNIQUE NOT NULL,
  thread_id     INTEGER REFERENCES threads(id) ON DELETE CASCADE,
  name          TEXT NOT NULL DEFAULT 'Anónimo',
  is_registered BOOLEAN DEFAULT FALSE,
  comment       TEXT,
  image_url     TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Índice para acelerar la búsqueda de hilos expirados
CREATE INDEX IF NOT EXISTS idx_threads_last_activity ON threads(last_activity);
-- Índice para buscar replies por hilo
CREATE INDEX IF NOT EXISTS idx_replies_thread_id ON replies(thread_id);
