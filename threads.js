import { Router } from "express";
import pool from "../db.js";

const router = Router();
const EXPIRY_MS   = 5 * 24 * 60 * 60 * 1000;  // 5 días
const EXPIRY_DAYS = 5;

// Contador global de número de post (No.XXXX)
// En producción esto vive en la BD para ser seguro entre reinicios
async function nextNo() {
  const res = await pool.query(`
    SELECT COALESCE(MAX(no), 1000) + 1 AS next
    FROM (
      SELECT no FROM threads
      UNION ALL
      SELECT no FROM replies
    ) all_nos
  `);
  return res.rows[0].next;
}

function formatDate(ts) {
  const d = new Date(ts);
  const p = n => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth()+1)}/${String(d.getFullYear()).slice(2)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// ── Purgar hilos expirados ─────────────────────────────────────────────────────
async function purgeExpired() {
  const cutoff = Date.now() - EXPIRY_MS;
  const res = await pool.query(
    "DELETE FROM threads WHERE last_activity < $1 RETURNING id",
    [cutoff]
  );
  if (res.rowCount > 0) console.log(`Purgados ${res.rowCount} hilos expirados.`);
}

// ── GET /api/threads — obtener todos los hilos con sus respuestas ──────────────
router.get("/", async (_req, res) => {
  try {
    await purgeExpired();

    const threadsRes = await pool.query(
      "SELECT * FROM threads ORDER BY last_activity DESC"
    );
    const threads = threadsRes.rows;

    if (threads.length === 0) return res.json([]);

    const ids = threads.map(t => t.id);
    const repliesRes = await pool.query(
      "SELECT * FROM replies WHERE thread_id = ANY($1) ORDER BY created_at ASC",
      [ids]
    );

    const repliesByThread = {};
    for (const r of repliesRes.rows) {
      if (!repliesByThread[r.thread_id]) repliesByThread[r.thread_id] = [];
      repliesByThread[r.thread_id].push(formatReply(r));
    }

    const result = threads.map(t => ({
      ...formatThread(t),
      replies: repliesByThread[t.id] || [],
    }));

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error obteniendo hilos" });
  }
});

// ── POST /api/threads — crear un nuevo hilo ────────────────────────────────────
router.post("/", async (req, res) => {
  const { name, isRegistered, subject, comment, image } = req.body;
  if (!comment && !image) return res.status(400).json({ error: "Se requiere comentario o imagen" });

  try {
    const now = Date.now();
    const no  = await nextNo();
    const date = formatDate(now);

    const result = await pool.query(
      `INSERT INTO threads (no, name, is_registered, date, subject, comment, image, created_at, last_activity)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [no, name || "Anónimo", !!isRegistered, date, subject || null, comment || null, image || null, now, now]
    );

    res.status(201).json({ ...formatThread(result.rows[0]), replies: [] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error creando hilo" });
  }
});

// ── POST /api/threads/:id/replies — responder a un hilo ───────────────────────
router.post("/:id/replies", async (req, res) => {
  const threadId = parseInt(req.params.id);
  const { name, isRegistered, comment, image } = req.body;
  if (!comment && !image) return res.status(400).json({ error: "Se requiere comentario o imagen" });

  try {
    // Verificar que el hilo existe y no está expirado
    const threadRes = await pool.query("SELECT id FROM threads WHERE id = $1", [threadId]);
    if (threadRes.rowCount === 0) return res.status(404).json({ error: "Hilo no encontrado" });

    const now  = Date.now();
    const no   = await nextNo();
    const date = formatDate(now);

    // Insertar respuesta y actualizar lastActivity del hilo en paralelo
    const [replyRes] = await Promise.all([
      pool.query(
        `INSERT INTO replies (thread_id, no, name, is_registered, date, comment, image, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [threadId, no, name || "Anónimo", !!isRegistered, date, comment || null, image || null, now]
      ),
      pool.query(
        "UPDATE threads SET last_activity = $1 WHERE id = $2",
        [now, threadId]
      ),
    ]);

    res.status(201).json(formatReply(replyRes.rows[0]));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error añadiendo respuesta" });
  }
});

// ── Helpers de formato (snake_case → camelCase) ───────────────────────────────
function formatThread(row) {
  return {
    id:           row.id,
    no:           row.no,
    name:         row.name,
    isRegistered: row.is_registered,
    date:         row.date,
    subject:      row.subject,
    comment:      row.comment,
    image:        row.image,
    createdAt:    parseInt(row.created_at),
    lastActivity: parseInt(row.last_activity),
  };
}

function formatReply(row) {
  return {
    id:           row.id,
    threadId:     row.thread_id,
    no:           row.no,
    name:         row.name,
    isRegistered: row.is_registered,
    date:         row.date,
    comment:      row.comment,
    image:        row.image,
    createdAt:    parseInt(row.created_at),
  };
}

export default router;
