import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { testConnection } from "./db.js";
import threadsRouter from "./routes/threads.js";
import usersRouter  from "./routes/users.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app  = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: "10mb" }));   // imágenes en base64 pueden ser grandes

// ── API ───────────────────────────────────────────────────────────────────────
app.use("/api/threads", threadsRouter);
app.use("/api/users",   usersRouter);

// ── Servir el frontend compilado (build de Vite) ──────────────────────────────
const clientDist = path.join(__dirname, "../client/dist");
app.use(express.static(clientDist));
app.get("*", (_req, res) => res.sendFile(path.join(clientDist, "index.html")));

// ── Arrancar ──────────────────────────────────────────────────────────────────
await testConnection();
app.listen(PORT, "0.0.0.0", () => {
  console.log(`TheCave corriendo en http://0.0.0.0:${PORT}`);
});
