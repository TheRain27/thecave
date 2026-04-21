import express from "express";
import cors from "cors";
import { initDB } from "./db/pool.js";
import authRoutes from "./routes/auth.js";
import threadRoutes from "./routes/threads.js";

const app = express();
const PORT = process.env.PORT || 3001;

// ─── Middlewares ───────────────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.FRONTEND_URL || "*",
  methods: ["GET", "POST", "DELETE"],
}));
app.use(express.json({ limit: "10mb" })); // 10mb para imágenes en base64

// ─── Rutas ─────────────────────────────────────────────────────────────────────
app.use("/api/auth",    authRoutes);
app.use("/api/threads", threadRoutes);

// Health check para Fly.io
app.get("/health", (_, res) => res.json({ status: "ok" }));

// ─── Arranque ──────────────────────────────────────────────────────────────────
async function start() {
  try {
    await initDB();
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`✓ TheCave backend corriendo en puerto ${PORT}`);
    });
  } catch (err) {
    console.error("Error al arrancar:", err);
    process.exit(1);
  }
}

start();
