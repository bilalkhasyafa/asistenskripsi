const {
  app,
  BrowserWindow,
  Menu,
  ipcMain,
  protocol,
  shell,
} = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const crypto = require("crypto");

// Optional native HWID via node-machine-id (runs strictly in main process for sandbox safety)
let machineIdSync = null;
try {
  ({ machineIdSync } = require("node-machine-id"));
} catch {
  machineIdSync = null;
}

const APP_SCHEME = "app";
const APP_HOST = "asistenskripsi";
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
const APP_DIST_DIR = path.join(__dirname, "app");

// Register custom secure scheme before app ready so localStorage/fetch work seamlessly
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

function getHardwareId() {
  if (typeof machineIdSync === "function") {
    try {
      const id = machineIdSync(true);
      if (id) return String(id).trim();
    } catch {
      // Fallback below
    }
  }
  const fallbackRaw = [
    os.hostname(),
    os.platform(),
    os.arch(),
    os.cpus()?.[0]?.model || "",
    os.totalmem(),
  ].join("|");
  return crypto.createHash("sha256").update(fallbackRaw).digest("hex");
}

// Synchronous IPC for renderer preload bridge (compatible with sandbox: true)
ipcMain.on("get-machine-id-sync", (event) => {
  event.returnValue = getHardwareId();
});

function registerAppProtocol() {
  protocol.handle(APP_SCHEME, async (request) => {
    try {
      const url = new URL(request.url);
      let reqPath = decodeURIComponent(url.pathname || "/");
      if (reqPath === "/" || reqPath === "") {
        reqPath = "/index.html";
      }

      // Resolve safely within APP_DIST_DIR (prevent directory traversal)
      const safeRelative = path.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, "");
      let targetPath = path.join(APP_DIST_DIR, safeRelative);

      if (!targetPath.startsWith(APP_DIST_DIR)) {
        return new Response("Forbidden", { status: 403 });
      }

      if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
        // SPA fallback for client routes
        targetPath = path.join(APP_DIST_DIR, "index.html");
      }

      const ext = path.extname(targetPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";
      const fileBuffer = fs.readFileSync(targetPath);

      return new Response(fileBuffer, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch {
      return new Response("Not Found", { status: 404 });
    }
  });
}

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

let mainWindow = null;

function createMainWindow() {
  const isDev = !app.isPackaged;
  const iconPath =
    process.platform === "win32" && fs.existsSync(path.join(__dirname, "icon.ico"))
      ? path.join(__dirname, "icon.ico")
      : path.join(__dirname, "icon.png");

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: "Asisten Skripsi",
    backgroundColor: "#0f172a",
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: isDev,
      spellcheck: false,
    },
  });

  // Hide default technical menu bar in packaged buyer builds
  if (!isDev) {
    Menu.setApplicationMenu(null);
  } else {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        {
          label: "Aplikasi",
          submenu: [
            { role: "reload", label: "Muat Ulang" },
            { role: "toggleDevTools", label: "Alat Pengembang" },
            { type: "separator" },
            { role: "quit", label: "Keluar" },
          ],
        },
      ])
    );
  }

  // Block DevTools / Inspect shortcuts in packaged production .EXE
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (isDev) return;
    const key = String(input.key || "").toLowerCase();
    const isInspectShortcut =
      key === "f12" ||
      ((input.control || input.meta) && input.shift && (key === "i" || key === "j" || key === "c")) ||
      ((input.control || input.meta) && key === "u");
    if (isInspectShortcut) {
      event.preventDefault();
    }
  });

  // Open external http/https links safely in user's default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    if (targetUrl.startsWith(APP_ORIGIN)) return;
    event.preventDefault();
    if (isSafeExternalUrl(targetUrl)) {
      shell.openExternal(targetUrl);
    }
  });

  mainWindow.once("ready-to-show", () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  mainWindow.loadURL(`${APP_ORIGIN}/index.html`);
}

// Enforce single running desktop instance
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerAppProtocol();
    createMainWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}
