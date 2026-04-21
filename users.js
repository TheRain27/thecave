import { Router } from "express";
import { createHash } from "crypto";
import pool from "../db.js";

const router = Router();

// Hash SHA-256 en el servidor (nunca confiar solo en el cliente)
function hash(password) {
  return createHash("sha256").update(password).digest("hex");
}

function validate(nick, password) {
  if (!nick || nick.length < 3)              return "Nick: mínimo 3 caracteres";
  if (!/^[a-z0-9_\-]+$/.test(nick))         return "Nick: solo letras minúsculas, números, _ y -";
  if (!password || password.length < 4)     return "Contraseña: mínimo 4 caracteres";
  return null;
}

// ── POST /api/users/register ──────────────────────────────────────────────────
router.post("/register", async (req, res) => {
  const { nick, password } = req.body;
  const n = (nick || "").trim().toLowerCase();
  const error = validate(n, password);
  if (error) return res.status(400).json({ error });

  try {
    const existing = await pool.query("SELECT nick FROM users WHERE nick = $1", [n]);
    if (existing.rowCount > 0) return res.status(409).json({ error: "Ese nick ya está registrado" });

    await pool.query(
      "INSERT INTO users (nick, hash, created_at) VALUES ($1, $2, $3)",
      [n, hash(password), Date.now()]
    );

    res.status(201).json({ nick: n });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error en el registro" });
  }
});

// ── POST /api/users/login ─────────────────────────────────────────────────────
router.post("/login", async (req, res) => {
  const { nick, password } = req.body;
  const n = (nick || "").trim().toLowerCase();
  const error = validate(n, password);
  if (error) return res.status(400).json({ error });

  try {
    const result = await pool.query("SELECT hash FROM users WHERE nick = $1", [n]);
    if (result.rowCount === 0) return res.status(404).json({ error: "Nick no encontrado" });
    if (result.rows[0].hash !== hash(password)) return res.status(401).json({ error: "Contraseña incorrecta" });

    res.json({ nick: n });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error en el login" });
  }
});

export default router;
