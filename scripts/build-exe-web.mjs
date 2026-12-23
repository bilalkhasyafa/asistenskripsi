import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const rootDir = process.cwd();
const distDir = path.join(rootDir, "dist");
const electronAppDir = path.join(rootDir, "electron", "app");

const licenseServerUrl = (
  process.env.VITE_LICENSE_SERVER_URL || "https://asistenskripsi.com"
)
  .trim()
  .replace(/\/+$/, "");

if (!/^https?:\/\//i.test(licenseServerUrl)) {
  console.error(
    `[ERROR] VITE_LICENSE_SERVER_URL harus diawali https:// atau http:// (diterima: "${licenseServerUrl}")`
  );
  process.exit(1);
}

console.log("==> Membangun bundle frontend khusus Klien .EXE (tanpa secret server)...");
console.log(`    Server Lisensi: ${licenseServerUrl}`);

execSync("npx vite build", {
  cwd: rootDir,
  stdio: "inherit",
  env: {
    ...process.env,
    GEMINI_API_KEY: "",
    LICENSE_SECRET: "",
    SELLER_ADMIN_KEY: "",
    MAYAR_API_KEY: "",
    MAYAR_WEBHOOK_TOKEN: "",
    LYNK_MERCHANT_KEY: "",
    SCALEV_WEBHOOK_SECRET: "",
    FONNTE_TOKEN: "",
    RESEND_API_KEY: "",
    VITE_EXE_CLIENT_MODE: "true",
    VITE_ENABLE_SELLER_CONSOLE: "false",
    VITE_LICENSE_SERVER_URL: licenseServerUrl,
  },
});

if (!fs.existsSync(path.join(distDir, "index.html"))) {
  console.error("[ERROR] Hasil build dist/index.html tidak ditemukan.");
  process.exit(1);
}

// Replace electron/app cleanly
fs.rmSync(electronAppDir, { recursive: true, force: true });
fs.cpSync(distDir, electronAppDir, { recursive: true });

// Security sweep: strip any accidental dotfiles or sourcemaps from electron/app
const forbiddenNames = [".env", ".env.local", ".env.production", "firebase-applet-config.json"];
function scrubDir(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scrubDir(fullPath);
    } else if (
      entry.name.startsWith(".env") ||
      entry.name.endsWith(".map") ||
      forbiddenNames.includes(entry.name)
    ) {
      fs.rmSync(fullPath, { force: true });
    }
  }
}
scrubDir(electronAppDir);
// Remove private/internal chat attachment assets if copied from public/
fs.rmSync(path.join(electronAppDir, "assets", "aistudio"), {
  recursive: true,
  force: true,
});

console.log("==> Selesai! Frontend desktop tersimpan aman di electron/app/");
console.log("    Langkah berikutnya untuk membuat installer Windows (.exe):");
console.log("      cd electron && npm install && npm run build:win");
console.log("    Hasil installer akan tersedia di folder electron/release/");
