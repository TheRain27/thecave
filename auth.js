import { Router } from "express";
import bcrypt from "bcrypt";
import pool from "../db/pool.js";

const router = Router();
const SALT_ROUNDS = 12;

// ─── POST /api/auth/register ───────────────────────────────────────────────────
router.post("/register", async (req, res) => {
  try {
    const { nick, password } = req.body;

    // Validaciones
    if (!nick || nick.length < 3)               return res.status(400).json({ error: "Nick: mínimo 3 caracteres" });
    if (!/^[a-z0-9_\-]+$/.test(nick))           return res.status(400).json({ error: "Nick: solo letras minúsculas, números, _ y -" });
    if (!password || password.length < 4)       return res.status(400).json({ error: "Contraseña: mínimo 4 caracteres" });

    // Comprobar si el nick ya existe
    const existing = await pool.query("SELECT nick FROM users WHERE nick = $1", [nick]);
    if (existing.rows.length > 0)               return res.status(409).json({ error: "Ese nick ya está registrado" });

    // Hashear contraseña con bcrypt
    const hash = await bcrypt.hash(password, SALT_ROUNDS);
    await pool.query("INSERT INTO users (nick, hash) VALUES ($1, $2)", [nick, hash]);

    res.json({ ok: true, nick });
  } catch (err) {
    console.error("register error:", err);
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

// ─── POST /api/auth/login ──────────────────────────────────────────────────────
router.post("/login", async (req, res) => {
  try {
    const { nick, password } = req.body;

    if (!nick || !password) return res.status(400).json({ error: "Faltan campos" });

    const result = await pool.query("SELECT hash FROM users WHERE nick = $1", [nick]);
    if (result.rows.length === 0) return res.status(404).json({ error: "Nick no encontrado" });

    const valid = await bcrypt.compare(password, result.rows[0].hash);
    if (!valid) return res.status(401).json({ error: "Contraseña incorrecta" });

    res.json({ ok: true, nick });
  } catch (err) {
    console.error("login error:", err);
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

export default router;
