import { Router } from "express";
import pool from "../db/pool.js";

const router = Router();

const EXPIRY_DAYS = 5;

// Contador global de número de post (No.XXXX)
// En producción se podría usar una secuencia de PostgreSQL; esto es más simple
let _no = null;
async function nextNo() {
  if (_no === null) {
    const r = await pool.query("SELECT GREATEST(MAX(no), 1000) AS max FROM (SELECT no FROM threads UNION ALL SELECT no FROM replies) t");
    _no = parseInt(r.rows[0].max);
  }
  return ++_no;
}

// ─── GET /api/threads — lista todos los hilos activos con sus replies ──────────
router.get("/", async (req, res) => {
  try {
    // Borrar hilos expirados antes de devolver la lista
    await pool.query(
      "DELETE FROM threads WHERE last_activity < NOW() - INTERVAL '$1 days'",
      [EXPIRY_DAYS]
    );

    const threads = await pool.query(`
      SELECT t.*,
             COALESCE(json_agg(r ORDER BY r.created_at ASC) FILTER (WHERE r.id IS NOT NULL), '[]') AS replies
      FROM threads t
      LEFT JOIN replies r ON r.thread_id = t.id
      GROUP BY t.id
      ORDER BY t.last_activity DESC
    `);

    res.json(threads.rows);
  } catch (err) {
    console.error("GET /threads error:", err);
    res.status(500).json({ error: "Error interno" });
  }
});

// ─── GET /api/threads/:id — un hilo concreto ──────────────────────────────────
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const thread = await pool.query("SELECT * FROM threads WHERE id = $1", [id]);
    if (thread.rows.length === 0) return res.status(404).json({ error: "Hilo no encontrado" });

    const replies = await pool.query(
      "SELECT * FROM replies WHERE thread_id = $1 ORDER BY created_at ASC", [id]
    );

    res.json({ ...thread.rows[0], replies: replies.rows });
  } catch (err) {
    console.error("GET /threads/:id error:", err);
    res.status(500).json({ error: "Error interno" });
  }
});

// ─── POST /api/threads — crear nuevo hilo ─────────────────────────────────────
router.post("/", async (req, res) => {
  try {
    const { name, is_registered, subject, comment, image_url } = req.body;

    if (!comment && !image_url) return res.status(400).json({ error: "El hilo necesita texto o imagen" });

    const no = await nextNo();
    const result = await pool.query(
      `INSERT INTO threads (no, name, is_registered, subject, comment, image_url)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [no, name || "Anónimo", !!is_registered, subject || null, comment || null, image_url || null]
    );

    res.status(201).json({ ...result.rows[0], replies: [] });
  } catch (err) {
    console.error("POST /threads error:", err);
    res.status(500).json({ error: "Error interno" });
  }
});

// ─── POST /api/threads/:id/replies — responder a un hilo ──────────────────────
router.post("/:id/replies", async (req, res) => {
  try {
    const { id } = req.params;
    const { name, is_registered, comment, image_url } = req.body;

    if (!comment && !image_url) return res.status(400).json({ error: "La respuesta necesita texto o imagen" });

    // Verificar que el hilo existe
    const thread = await pool.query("SELECT id FROM threads WHERE id = $1", [id]);
    if (thread.rows.length === 0) return res.status(404).json({ error: "Hilo no encontrado" });

    const no = await nextNo();

    const reply = await pool.query(
      `INSERT INTO replies (no, thread_id, name, is_registered, comment, image_url)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [no, id, name || "Anónimo", !!is_registered, comment || null, image_url || null]
    );

    // Actualizar last_activity del hilo padre
    await pool.query(
      "UPDATE threads SET last_activity = NOW() WHERE id = $1", [id]
    );

    res.status(201).json(reply.rows[0]);
  } catch (err) {
    console.error("POST /threads/:id/replies error:", err);
    res.status(500).json({ error: "Error interno" });
  }
});

export default router;
