import express from "express";
import path from "path";
import dotenv from "dotenv";
import { apiRouter } from "./server/apiRouter.ts";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Security headers & CORS allowlist support for SaaS production
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.use("/api", (req, res, next) => {
  const origin = req.headers.origin;
  if (allowedOrigins.length > 0) {
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
  } else {
    res.setHeader("Access-Control-Allow-Origin", origin || "*");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, x-license-key, x-device-id, x-license-token, x-gemini-api-key, x-admin-secret"
  );
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

app.use(
  express.json({
    limit: "15mb",
    verify: (req, _res, buf) => {
      (req as any).rawBody = buf;
    },
  })
);

// Mount API routes
app.use("/api", apiRouter);

// Serve static frontend in production
const distPath = path.resolve(process.cwd(), "dist");
app.use(express.static(distPath));

app.get("*", (req, res) => {
  res.sendFile(path.join(distPath, "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Asisten Skripsi Server running at http://0.0.0.0:${PORT}`);
});
