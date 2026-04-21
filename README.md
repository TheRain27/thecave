# ◈TheCave — Guía de despliegue en Fly.io

## Estructura del repo

```
tu-repo-github/
├── backend/
│   ├── src/
│   │   ├── server.js
│   │   ├── db/
│   │   │   ├── pool.js
│   │   │   └── schema.sql
│   │   └── routes/
│   │       ├── auth.js
│   │       └── threads.js
│   └── package.json
├── frontend/          ← tu proyecto Vite/React actual
│   ├── src/
│   │   └── App.jsx   ← reemplaza con el App.jsx nuevo
│   ├── .env.example
│   └── package.json
├── Dockerfile
└── fly.toml
```

---

## PASO 1 — Instalar Fly CLI

```bash
# En Ubuntu/Linux:
curl -L https://fly.io/install.sh | sh

# Luego inicia sesión:
fly auth login
```

---

## PASO 2 — Crear la app en Fly.io

```bash
# Desde la raíz de tu repo:
fly launch --name thecave-app --region mad --no-deploy
```

Esto genera el `fly.toml`. Si ya tienes el `fly.toml` del repo, responde NO cuando pregunte si quiere sobreescribirlo.

---

## PASO 3 — Crear la base de datos PostgreSQL en Fly.io

```bash
fly postgres create --name thecave-db --region mad
```

Cuando termine, adjúntala a tu app:

```bash
fly postgres attach thecave-db --app thecave-app
```

Esto inyecta automáticamente la variable `DATABASE_URL` en tu app. No tienes que hacer nada más.

---

## PASO 4 — Desplegar el backend

```bash
fly deploy
```

Fly lee el `Dockerfile`, construye la imagen y la despliega.
Cuando termine verás algo como:

```
✓ Deployed thecave-app
   Hostname: thecave-app.fly.dev
```

Prueba que funciona:
```bash
curl https://thecave-app.fly.dev/health
# → {"status":"ok"}
```

---

## PASO 5 — Configurar el frontend

Copia `.env.example` como `.env.local`:
```bash
cp frontend/.env.example frontend/.env.local
```

Edita `.env.local` y pon la URL de tu backend:
```
VITE_API_URL=https://thecave-app.fly.dev
```

Para el **frontend en producción**, puedes:
- **Opción A**: Desplegarlo también en Fly.io (otro `fly launch` en la carpeta frontend)
- **Opción B**: Usar Vercel/Netlify (gratis, más fácil para frontends estáticos)
  - En Vercel: conectas el repo, vas a Settings → Environment Variables, añades `VITE_API_URL=https://thecave-app.fly.dev`

---

## Comandos útiles de Fly.io

```bash
fly logs                        # ver logs en tiempo real
fly status                      # estado de la app
fly ssh console                 # entrar por SSH a la máquina
fly secrets set CLAVE=valor     # añadir variable de entorno
fly postgres connect -a thecave-db  # conectarse a la base de datos
```

---

## Desarrollo local

Terminal 1 — backend:
```bash
cd backend
npm install
DATABASE_URL=postgresql://usuario:pass@localhost:5432/thecave npm run dev
```

Terminal 2 — frontend:
```bash
cd frontend
npm install
cp .env.example .env.local   # ya tiene VITE_API_URL=http://localhost:3001
npm run dev
```
