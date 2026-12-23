import { Router, Request, Response, NextFunction } from "express";
import {
  generateThesisTitles,
  generateThesisChapter,
  reviewThesisNaskah,
  executeAcademicTool,
  executeAcademicToolStream,
  verifyGeminiApiKey,
  isStrictByokRequired,
} from "./geminiService.ts";
import {
  activateLicense,
  claimFreeTrialLicense,
  registerProjectForLicense,
  verifyActiveSession,
  deactivateDevice,
  verifyAdminSecret,
  listAllLicenses,
  generateNewLicenseKey,
  toggleRevokeLicense,
  resetLicenseDevices,
  upsertSyncedLicenseFromFirestore,
  syncGmailSession,
  checkGmailSessionStatus,
  claimTrialForGmail,
  redeemKeyForGmail,
  verifyGmailSessionToken,
  clearGmailSession,
  getServerLicenseReadiness,
  LicenseTier,
  LicensePublicSummary,
} from "./licenseService.ts";
import { ALL_VALID_TIERS, normalizeLicenseTier } from "../shared/licensePlans.ts";
import {
  verifyFirebaseAdminToken,
  verifyFirebaseUserToken,
  fetchUserLicensesFromFirestore,
} from "./firebaseAuthAdmin.ts";
import {
  handleMayarWebhook,
  handleLynkWebhook,
  handleScalevWebhook,
  runWebhookSimulation,
} from "./paymentWebhookService.ts";
import { exportThesisToDocxBuffer } from "./docxExportService.ts";

export const apiRouter = Router();

// Lightweight in-memory IP rate limiter for public SaaS endpoints
function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  label: string;
}) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const now = Date.now();
    const rec = hits.get(ip);

    if (!rec || rec.resetAt <= now) {
      hits.set(ip, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (rec.count >= options.maxRequests) {
      const waitMinutes = Math.max(1, Math.ceil((rec.resetAt - now) / 60000));
      res.status(429).json({
        success: false,
        error: `Terlalu banyak permintaan ${options.label}. Silakan coba lagi dalam ${waitMinutes} menit.`,
        code: "RATE_LIMITED",
      });
      return;
    }

    rec.count += 1;
    next();
  };
}

const claimTrialRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 6,
  label: "klaim uji coba",
});
const activateRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  label: "aktivasi lisensi",
});
const validateKeyRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  label: "verifikasi API Key",
});

// Helper to extract student custom API key from header or body
const getApiKey = (req: Request): string | undefined => {
  const headerKey = req.headers["x-gemini-api-key"];
  if (typeof headerKey === "string" && headerKey.trim()) {
    return headerKey.trim();
  }
  if (req.body && typeof req.body.userApiKey === "string" && req.body.userApiKey.trim()) {
    return req.body.userApiKey.trim();
  }
  return undefined;
};

/**
 * Server-side BYOK lock middleware: blocks AI generation requests when no user-supplied
 * Gemini API key is provided (unless REQUIRE_USER_API_KEY=false is explicitly set).
 */
const requireUserApiKey = (req: Request, res: Response, next: NextFunction): void => {
  if (!isStrictByokRequired()) {
    next();
    return;
  }
  const userKey = getApiKey(req);
  if (!userKey || userKey.length < 8) {
    res.status(400).json({
      error:
        "API Key Gemini pribadi wajib dipasang. Silakan buka menu 'Pasang API Key' lalu masukkan kunci Gemini milik Anda sendiri.",
      code: "BYOK_REQUIRED",
    });
    return;
  }
  next();
};

const saasAuthRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 60,
  label: "autentikasi sesi Gmail",
});

/**
 * Server-side Anti-Piracy, Single-Session & Quota Middleware
 * Supports:
 * 1. Web SaaS Gmail Login (Authorization: Bearer <Firebase ID Token> + x-session-id)
 * 2. Legacy / .EXE HWID Token (x-license-key + x-device-id + x-license-token)
 */
const requireValidLicense = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers["authorization"];
  if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
    const userCheck = await verifyFirebaseUserToken(authHeader);
    if (!userCheck.valid || !userCheck.uid || !userCheck.email) {
      res.status(401).json({
        error: userCheck.error || "Sesi login Gmail tidak valid. Silakan masuk ulang.",
        code: "AUTH_REQUIRED",
      });
      return;
    }

    const sessionNonce = String(req.headers["x-session-id"] || "").trim();
    let sessionCheck = verifyGmailSessionToken({
      uid: userCheck.uid,
      email: userCheck.email,
      sessionNonce,
    });

    if (!sessionCheck.valid && sessionCheck.code === "LICENSE_REQUIRED" && userCheck.idToken) {
      const fsLicenses = await fetchUserLicensesFromFirestore({
        idToken: userCheck.idToken,
        email: userCheck.email,
      });
      if (fsLicenses.length > 0) {
        upsertSyncedLicenseFromFirestore(fsLicenses);
        const recovered = checkGmailSessionStatus({
          uid: userCheck.uid,
          email: userCheck.email,
          displayName: userCheck.name,
          sessionNonce,
        });
        if (!recovered.valid) {
          sessionCheck = {
            valid: false,
            code: "SESSION_REPLACED",
            error: recovered.message,
          };
        } else if (recovered.hasLicense && recovered.license) {
          sessionCheck = {
            valid: true,
            license: recovered.license,
          };
        }
      }
    }

    if (!sessionCheck.valid || !sessionCheck.license) {
      if (sessionCheck.code === "SESSION_REPLACED") {
        res.status(401).json({
          error:
            sessionCheck.error ||
            "Sesi Anda telah digantikan karena akun Gmail login di perangkat lain.",
          code: "SESSION_REPLACED",
        });
        return;
      }
      res.status(403).json({
        error:
          sessionCheck.error ||
          "Akun Gmail Anda belum memiliki paket aktif (Uji Coba, Reguler, atau VIP).",
        code: "LICENSE_REQUIRED",
      });
      return;
    }

    (req as any).verifiedLicense = sessionCheck.license;
    (req as any).firebaseUser = userCheck;
    next();
    return;
  }

  const licenseKey = req.headers["x-license-key"] as string | undefined;
  const deviceId = req.headers["x-device-id"] as string | undefined;
  const certificateToken = req.headers["x-license-token"] as string | undefined;

  const check = verifyActiveSession({ licenseKey, deviceId, certificateToken });
  if (!check.valid || !check.license) {
    res.status(403).json({
      error: check.error || "Akses ditolak: Aplikasi memerlukan aktivasi lisensi atau login Gmail.",
      code: "LICENSE_REQUIRED",
    });
    return;
  }

  (req as any).verifiedLicense = check.license;
  next();
};

/**
 * Admin-only Middleware for Seller Keygen & Revocation Panel
 * Hardened: Disabled by default unless ENABLE_WEB_ADMIN=true, plus brute-force lockout.
 */
const adminFailedAttempts = new Map<string, { count: number; lockedUntil: number }>();

const requireSellerAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (process.env.ENABLE_WEB_ADMIN !== "true") {
    res.status(403).json({
      error:
        "Akses Keygen Web dinonaktifkan demi keamanan. Gunakan Terminal Admin Firebase atau CLI lokal 'npm run keygen'.",
      code: "WEB_ADMIN_DISABLED",
    });
    return;
  }

  const clientIp = req.ip || req.socket?.remoteAddress || "unknown";
  const record = adminFailedAttempts.get(clientIp);
  if (record && record.lockedUntil > Date.now()) {
    const waitMinutes = Math.ceil((record.lockedUntil - Date.now()) / 60000);
    res.status(429).json({
      error: `Terlalu banyak percobaan gagal. Terkunci sementara selama ${waitMinutes} menit.`,
      code: "ADMIN_RATE_LIMITED",
    });
    return;
  }

  const adminSecret = req.headers["x-admin-secret"] as string | undefined;
  if (!verifyAdminSecret(adminSecret)) {
    const nextCount = (record?.count || 0) + 1;
    adminFailedAttempts.set(clientIp, {
      count: nextCount,
      lockedUntil: nextCount >= 5 ? Date.now() + 15 * 60 * 1000 : 0,
    });
    res.status(401).json({
      error: "Kredensial Admin Penjual salah atau SELLER_ADMIN_KEY belum dikonfigurasi.",
      code: "ADMIN_UNAUTHORIZED",
    });
    return;
  }

  adminFailedAttempts.delete(clientIp);
  next();
};

/**
 * Firebase Admin ID-Token Middleware (Verifies Google-authenticated owner email cryptographically, no IAM needed)
 */
const requireFirebaseAdmin = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers["authorization"];
  const check = await verifyFirebaseAdminToken(typeof authHeader === "string" ? authHeader : undefined);
  if (!check.valid) {
    res.status(401).json({
      success: false,
      error: check.error || "Autentikasi Firebase Admin diperlukan.",
      code: "FIREBASE_ADMIN_UNAUTHORIZED",
    });
    return;
  }
  (req as any).firebaseAdmin = { uid: check.uid, email: check.email };
  next();
};

apiRouter.get("/health", (req: Request, res: Response) => {
  res.json({ ok: true, status: "Asisten Skripsi SaaS API Active", timestamp: new Date().toISOString() });
});

// ==========================================
// GMAIL SAAS SINGLE-SESSION & CLOUD ENDPOINTS
// ==========================================

apiRouter.post("/saas/session/login", saasAuthRateLimit, async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers["authorization"];
    const userCheck = await verifyFirebaseUserToken(
      typeof authHeader === "string" ? authHeader : undefined
    );
    if (!userCheck.valid || !userCheck.uid || !userCheck.email) {
      res.status(401).json({
        success: false,
        code: "AUTH_REQUIRED",
        error: userCheck.error || "Autentikasi Gmail gagal.",
      });
      return;
    }

    if (userCheck.idToken) {
      const fsLicenses = await fetchUserLicensesFromFirestore({
        idToken: userCheck.idToken,
        email: userCheck.email,
      });
      if (fsLicenses.length > 0) {
        upsertSyncedLicenseFromFirestore(fsLicenses);
      }
    }

    const sessionNonce = String(
      req.headers["x-session-id"] || req.body?.sessionNonce || ""
    ).trim();
    const result = syncGmailSession({
      uid: userCheck.uid,
      email: userCheck.email,
      displayName: userCheck.name,
      sessionNonce,
    });

    if (!result.success) {
      res.status(400).json(result);
      return;
    }

    res.json({
      ...result,
      user: {
        uid: userCheck.uid,
        email: userCheck.email,
        name: userCheck.name,
      },
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: error?.message || "Gagal menyinkronkan sesi login Gmail.",
    });
  }
});

apiRouter.post("/saas/session/status", saasAuthRateLimit, async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers["authorization"];
    const userCheck = await verifyFirebaseUserToken(
      typeof authHeader === "string" ? authHeader : undefined
    );
    if (!userCheck.valid || !userCheck.uid || !userCheck.email) {
      res.status(401).json({
        valid: false,
        code: "AUTH_REQUIRED",
        error: userCheck.error || "Autentikasi Gmail diperlukan.",
      });
      return;
    }

    if (userCheck.idToken) {
      const fsLicenses = await fetchUserLicensesFromFirestore({
        idToken: userCheck.idToken,
        email: userCheck.email,
      });
      if (fsLicenses.length > 0) {
        upsertSyncedLicenseFromFirestore(fsLicenses);
      }
    }

    const sessionNonce = String(
      req.headers["x-session-id"] || req.body?.sessionNonce || ""
    ).trim();
    const status = checkGmailSessionStatus({
      uid: userCheck.uid,
      email: userCheck.email,
      displayName: userCheck.name,
      sessionNonce,
    });

    if (!status.valid) {
      res.status(401).json({
        valid: false,
        code: status.code || "SESSION_REPLACED",
        error: status.message,
      });
      return;
    }

    res.json({
      ...status,
      user: {
        uid: userCheck.uid,
        email: userCheck.email,
        name: userCheck.name,
      },
    });
  } catch (error: any) {
    res.status(500).json({
      valid: false,
      error: error?.message || "Gagal memeriksa status sesi Gmail.",
    });
  }
});

apiRouter.post("/saas/claim-trial", claimTrialRateLimit, async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers["authorization"];
    const userCheck = await verifyFirebaseUserToken(
      typeof authHeader === "string" ? authHeader : undefined
    );
    if (!userCheck.valid || !userCheck.uid || !userCheck.email) {
      res.status(401).json({
        success: false,
        code: "AUTH_REQUIRED",
        message: userCheck.error || "Silakan masuk dengan akun Gmail terlebih dahulu.",
      });
      return;
    }

    const sessionNonce = String(
      req.headers["x-session-id"] || req.body?.sessionNonce || ""
    ).trim();
    const result = claimTrialForGmail({
      uid: userCheck.uid,
      email: userCheck.email,
      displayName: userCheck.name,
      sessionNonce,
    });

    if (!result.success) {
      res.status(400).json(result);
      return;
    }

    res.json(result);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: error?.message || "Gagal mengaktifkan Uji Coba Gratis.",
    });
  }
});

apiRouter.post("/saas/redeem-key", activateRateLimit, async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers["authorization"];
    const userCheck = await verifyFirebaseUserToken(
      typeof authHeader === "string" ? authHeader : undefined
    );
    if (!userCheck.valid || !userCheck.uid || !userCheck.email) {
      res.status(401).json({
        success: false,
        code: "AUTH_REQUIRED",
        message: userCheck.error || "Silakan masuk dengan akun Gmail terlebih dahulu.",
      });
      return;
    }

    const sessionNonce = String(
      req.headers["x-session-id"] || req.body?.sessionNonce || ""
    ).trim();
    const licenseKey = String(req.body?.licenseKey || "").trim();

    let result = redeemKeyForGmail({
      uid: userCheck.uid,
      email: userCheck.email,
      displayName: userCheck.name,
      licenseKey,
      sessionNonce,
    });

    if (!result.success && userCheck.idToken) {
      const fsLicenses = await fetchUserLicensesFromFirestore({
        idToken: userCheck.idToken,
        email: userCheck.email,
      });
      if (fsLicenses.length > 0) {
        upsertSyncedLicenseFromFirestore(fsLicenses);
        result = redeemKeyForGmail({
          uid: userCheck.uid,
          email: userCheck.email,
          displayName: userCheck.name,
          licenseKey,
          sessionNonce,
        });
      }
    }

    if (!result.success) {
      res.status(403).json(result);
      return;
    }

    res.json(result);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: error?.message || "Gagal menautkan kode lisensi ke akun Gmail.",
    });
  }
});

apiRouter.post("/saas/logout", saasAuthRateLimit, async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers["authorization"];
    const userCheck = await verifyFirebaseUserToken(
      typeof authHeader === "string" ? authHeader : undefined
    );
    if (userCheck.valid && userCheck.uid) {
      const sessionNonce = String(
        req.headers["x-session-id"] || req.body?.sessionNonce || ""
      ).trim();
      clearGmailSession({ uid: userCheck.uid, sessionNonce });
    }
    res.json({ success: true });
  } catch {
    res.json({ success: true });
  }
});

// ==========================================
// LICENSE & ANTI-PIRACY ENDPOINTS (.EXE / LEGACY)
// ==========================================

apiRouter.post("/license/claim-trial", claimTrialRateLimit, (req: Request, res: Response) => {
  try {
    const { ownerName, ownerEmail, deviceId, deviceLabel } = req.body || {};
    const result = claimFreeTrialLicense({
      ownerName: String(ownerName || ""),
      ownerEmail: String(ownerEmail || ""),
      deviceId: String(deviceId || ""),
      deviceLabel: deviceLabel ? String(deviceLabel) : undefined,
    });

    if (!result.success) {
      res.status(400).json(result);
      return;
    }

    res.json(result);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: error?.message || "Gagal mengaktifkan paket Uji Coba Gratis.",
    });
  }
});

apiRouter.post("/license/activate", activateRateLimit, (req: Request, res: Response) => {
  try {
    const { licenseKey, deviceId, deviceLabel, ownerName, ownerEmail } = req.body || {};
    const result = activateLicense({
      licenseKey: licenseKey || "",
      deviceId: deviceId || "",
      deviceLabel,
      ownerName,
      ownerEmail,
    });

    if (!result.success) {
      res.status(403).json(result);
      return;
    }

    res.json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, message: error?.message || "Gagal aktivasi lisensi." });
  }
});

apiRouter.post("/license/verify", (req: Request, res: Response) => {
  try {
    const licenseKey = (req.headers["x-license-key"] as string) || req.body?.licenseKey;
    const deviceId = (req.headers["x-device-id"] as string) || req.body?.deviceId;
    const certificateToken = (req.headers["x-license-token"] as string) || req.body?.certificateToken;

    const result = verifyActiveSession({ licenseKey, deviceId, certificateToken });
    if (!result.valid) {
      res.status(403).json(result);
      return;
    }
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ valid: false, error: error?.message || "Gagal memverifikasi lisensi." });
  }
});

apiRouter.post("/license/register-project", requireValidLicense, (req: Request, res: Response) => {
  try {
    const verified = (req as any).verifiedLicense as LicensePublicSummary;
    const projectId = String(req.body?.projectId || "").trim();
    if (!projectId) {
      res.status(400).json({ success: false, message: "ID proyek wajib disertakan." });
      return;
    }

    const result = registerProjectForLicense({
      licenseKey: verified.licenseKey,
      projectId,
    });

    if (!result.success) {
      res.status(403).json(result);
      return;
    }

    res.json(result);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: error?.message || "Gagal mendaftarkan kuota judul skripsi.",
    });
  }
});

apiRouter.post("/license/deactivate", (req: Request, res: Response) => {
  try {
    const licenseKey = (req.headers["x-license-key"] as string) || req.body?.licenseKey || "";
    const deviceId = (req.headers["x-device-id"] as string) || req.body?.deviceId || "";
    const result = deactivateDevice({ licenseKey, deviceId });
    if (!result.success) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, message: error?.message || "Gagal melepas perangkat." });
  }
});

// Seller Admin Endpoints
apiRouter.post("/license/admin/list", requireSellerAdmin, (req: Request, res: Response) => {
  res.json({ success: true, licenses: listAllLicenses() });
});

apiRouter.post("/license/admin/generate", requireSellerAdmin, (req: Request, res: Response) => {
  try {
    const { ownerName, ownerEmail, tier, durationDays, maxProjects, allowExport, notes } = req.body;
    if (!ownerName || !ownerEmail) {
      res.status(400).json({ error: "Nama pembeli dan email wajib diisi." });
      return;
    }
    const validTier: LicenseTier = (ALL_VALID_TIERS as string[]).includes(String(tier || ""))
      ? normalizeLicenseTier(tier)
      : "reguler";
    const parsedDuration =
      durationDays === null
        ? null
        : typeof durationDays === "number" && durationDays > 0
        ? durationDays
        : undefined;

    const record = generateNewLicenseKey({
      ownerName,
      ownerEmail,
      tier: validTier,
      durationDays: parsedDuration,
      maxProjects: typeof maxProjects === "number" ? maxProjects : undefined,
      allowExport: typeof allowExport === "boolean" ? allowExport : undefined,
      notes,
    });
    res.json({ success: true, license: record });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "Gagal membuat kode lisensi baru." });
  }
});

apiRouter.post("/license/admin/revoke", requireSellerAdmin, (req: Request, res: Response) => {
  const { licenseKey, revoke, reason } = req.body;
  if (!licenseKey) {
    res.status(400).json({ error: "Kode lisensi wajib diisi." });
    return;
  }
  const updated = toggleRevokeLicense(licenseKey, Boolean(revoke), reason);
  if (!updated) {
    res.status(404).json({ error: "Kode lisensi tidak ditemukan." });
    return;
  }
  res.json({ success: true, license: updated });
});

apiRouter.post("/license/admin/reset-devices", requireSellerAdmin, (req: Request, res: Response) => {
  const { licenseKey } = req.body;
  if (!licenseKey) {
    res.status(400).json({ error: "Kode lisensi wajib diisi." });
    return;
  }
  const updated = resetLicenseDevices(licenseKey);
  if (!updated) {
    res.status(404).json({ error: "Kode lisensi tidak ditemukan." });
    return;
  }
  res.json({ success: true, license: updated });
});

apiRouter.post("/license/admin/test-webhook", requireSellerAdmin, async (req: Request, res: Response) => {
  try {
    const { provider, buyerName, buyerEmail, buyerPhone, productName } = req.body || {};
    if (!["mayar", "lynk", "scalev"].includes(provider)) {
      res.status(400).json({ error: "Provider harus salah satu dari: mayar, lynk, atau scalev." });
      return;
    }
    if (!buyerName || !buyerEmail) {
      res.status(400).json({ error: "Nama pembeli dan email wajib diisi untuk simulasi webhook." });
      return;
    }
    const result = await runWebhookSimulation({
      provider,
      buyerName: String(buyerName),
      buyerEmail: String(buyerEmail),
      buyerPhone: buyerPhone ? String(buyerPhone) : undefined,
      productName: String(productName || "Asisten Skripsi Reguler 6 Bulan (7 Judul)"),
    });
    res.status(result.statusCode).json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, message: error?.message || "Gagal simulasi webhook." });
  }
});

// ==========================================
// FIREBASE PRIVATE TERMINAL ENDPOINTS
// (Protected by cryptographic Firebase Google ID Token verification)
// ==========================================

apiRouter.post("/license/firebase/session", async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers["authorization"];
    const check = await verifyFirebaseAdminToken(
      typeof authHeader === "string" ? authHeader : undefined
    );
    res.json({
      success: true,
      authorized: check.valid,
    });
  } catch {
    res.json({
      success: false,
      authorized: false,
    });
  }
});

apiRouter.post("/license/firebase/generate", requireFirebaseAdmin, (req: Request, res: Response) => {
  try {
    const { ownerName, ownerEmail, ownerPhone, tier, durationDays, maxProjects, allowExport, notes } =
      req.body || {};
    if (!ownerName || !ownerEmail) {
      res.status(400).json({ success: false, error: "Nama pembeli dan email wajib diisi." });
      return;
    }
    const validTier: LicenseTier = (ALL_VALID_TIERS as string[]).includes(String(tier || ""))
      ? normalizeLicenseTier(tier)
      : "reguler";

    const parsedDuration =
      durationDays === null
        ? null
        : typeof durationDays === "number" && durationDays > 0
        ? durationDays
        : undefined;

    const record = generateNewLicenseKey({
      ownerName: String(ownerName),
      ownerEmail: String(ownerEmail),
      ownerPhone: ownerPhone ? String(ownerPhone) : undefined,
      tier: validTier,
      durationDays: parsedDuration,
      maxProjects: typeof maxProjects === "number" && maxProjects > 0 ? maxProjects : undefined,
      allowExport: typeof allowExport === "boolean" ? allowExport : undefined,
      notes: notes ? String(notes) : "Diterbitkan via Terminal Privat Firebase",
      provider: "manual",
    });
    res.json({ success: true, license: record });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || "Gagal menerbitkan kode lisensi." });
  }
});

apiRouter.post("/license/firebase/sync", requireFirebaseAdmin, (req: Request, res: Response) => {
  try {
    const { licenses } = req.body || {};
    if (!Array.isArray(licenses)) {
      res.status(400).json({ success: false, error: "Daftar lisensi wajib berupa array." });
      return;
    }
    const summary = upsertSyncedLicenseFromFirestore(licenses);
    res.json({ success: true, ...summary, serverLicenses: listAllLicenses() });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message || "Gagal menyinkronkan data lisensi." });
  }
});

apiRouter.post("/license/firebase/revoke", requireFirebaseAdmin, (req: Request, res: Response) => {
  const { licenseKey, revoke, reason } = req.body || {};
  if (!licenseKey) {
    res.status(400).json({ success: false, error: "Kode lisensi wajib diisi." });
    return;
  }
  const updated = toggleRevokeLicense(String(licenseKey), Boolean(revoke), reason ? String(reason) : undefined);
  res.json({ success: true, license: updated });
});

apiRouter.post("/license/firebase/reset-devices", requireFirebaseAdmin, (req: Request, res: Response) => {
  const { licenseKey } = req.body || {};
  if (!licenseKey) {
    res.status(400).json({ success: false, error: "Kode lisensi wajib diisi." });
    return;
  }
  const updated = resetLicenseDevices(String(licenseKey));
  res.json({ success: true, license: updated });
});

apiRouter.post("/license/firebase/webhook-status", requireFirebaseAdmin, (_req: Request, res: Response) => {
  res.json({
    success: true,
    status: getServerLicenseReadiness(),
  });
});

apiRouter.post("/license/firebase/test-scalev-webhook", requireFirebaseAdmin, async (req: Request, res: Response) => {
  try {
    const { buyerName, buyerEmail, buyerPhone, tier } = req.body || {};
    const cleanName = String(buyerName || "").trim().slice(0, 120);
    const cleanEmail = String(buyerEmail || "").trim().toLowerCase().slice(0, 160);
    const cleanPhone = buyerPhone ? String(buyerPhone).trim().slice(0, 32) : undefined;
    if (cleanName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      res.status(400).json({
        success: false,
        message: "Nama pembeli dan email valid wajib diisi untuk simulasi Scalev.",
      });
      return;
    }

    const validTier = String(tier || "").toLowerCase() === "vip" ? "vip" : "reguler";
    const productName =
      validTier === "vip"
        ? "Asisten Skripsi VIP 1 Tahun (20 Judul)"
        : "Asisten Skripsi Reguler 6 Bulan (7 Judul)";

    const result = await runWebhookSimulation({
      provider: "scalev",
      buyerName: cleanName,
      buyerEmail: cleanEmail,
      buyerPhone: cleanPhone,
      productName,
    });

    res.status(result.statusCode).json({
      ...result,
      status: getServerLicenseReadiness(),
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: error?.message || "Gagal menjalankan simulasi webhook Scalev.",
    });
  }
});

// ==========================================
// PAYMENT GATEWAY WEBHOOKS (SERVER-ONLY)
// ==========================================

apiRouter.post("/webhooks/mayar", async (req: Request, res: Response) => {
  try {
    const result = await handleMayarWebhook(req);
    res.status(result.statusCode).json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, provider: "mayar", message: error?.message || "Webhook error" });
  }
});

apiRouter.post("/webhooks/lynk", async (req: Request, res: Response) => {
  try {
    const result = await handleLynkWebhook(req);
    res.status(result.statusCode).json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, provider: "lynk", message: error?.message || "Webhook error" });
  }
});

apiRouter.post("/webhooks/scalev", async (req: Request, res: Response) => {
  try {
    const result = await handleScalevWebhook(req);
    res.status(result.statusCode).json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, provider: "scalev", message: error?.message || "Webhook error" });
  }
});

// ==========================================
// AI & ACADEMIC ENDPOINTS
// ==========================================

/**
 * Validate Gemini API key (BYOK testing endpoint)
 */
apiRouter.post("/validate-api-key", validateKeyRateLimit, async (req: Request, res: Response) => {
  try {
    const rawBodyKey = req.body?.apiKey;
    const submittedKey = typeof rawBodyKey === "string" ? rawBodyKey.trim() : "";
    const keyToTest =
      submittedKey ||
      getApiKey(req) ||
      (isStrictByokRequired() ? "" : process.env.GEMINI_API_KEY?.trim() || "");

    if (!keyToTest) {
      res.status(400).json({
        valid: false,
        code: "BYOK_REQUIRED",
        error: "Silakan masukkan API Key Gemini milik Anda sendiri untuk divalidasi.",
      });
      return;
    }

    const result = await verifyGeminiApiKey(keyToTest);
    if (result.valid) {
      res.json({ valid: true, message: result.message });
    } else {
      res.status(400).json({ valid: false, error: result.message });
    }
  } catch (error: any) {
    res.status(500).json({ valid: false, error: error?.message || "Gagal memverifikasi API Key" });
  }
});

apiRouter.post("/generate-titles", requireValidLicense, requireUserApiKey, async (req: Request, res: Response) => {
  try {
    const { studyField, faculty, degree, topicInterest, problemPhenomenon, researchMethod, targetObject } = req.body;
    if (!studyField || !topicInterest) {
      res.status(400).json({ error: "Program studi dan topik riset wajib diisi." });
      return;
    }
    const customApiKey = getApiKey(req);
    const titles = await generateThesisTitles(
      {
        studyField,
        faculty,
        degree,
        topicInterest,
        problemPhenomenon: problemPhenomenon || "",
        researchMethod: researchMethod || "Kuantitatif",
        targetObject: targetObject || "",
      },
      customApiKey
    );
    res.json({ success: true, titles });
  } catch (error: any) {
    console.error("API generate-titles error:", error);
    res.status(500).json({ error: error.message || "Gagal menghasilkan rekomendasi judul." });
  }
});

apiRouter.post("/generate-chapter", requireValidLicense, requireUserApiKey, async (req: Request, res: Response) => {
  try {
    const {
      projectId,
      projectMeta,
      chapterId,
      subChapterTitle,
      customFocusPrompt,
      existingContext,
      previousChaptersSummary,
      depthMode,
      targetWords,
    } = req.body;
    if (!projectMeta || !chapterId) {
      res.status(400).json({ error: "Data proyek dan ID bab wajib diisi." });
      return;
    }

    const verified = (req as any).verifiedLicense as LicensePublicSummary;
    const effectiveProjectId = String(projectId || projectMeta?.id || "").trim();
    if (effectiveProjectId && effectiveProjectId !== "sample_ti_1") {
      const slotCheck = registerProjectForLicense({
        licenseKey: verified.licenseKey,
        projectId: effectiveProjectId,
      });
      if (!slotCheck.success && slotCheck.code === "PROJECT_QUOTA_EXCEEDED") {
        res.status(403).json({
          error: slotCheck.message,
          code: "PROJECT_QUOTA_EXCEEDED",
        });
        return;
      }
    }

    const normalizedDepthMode = depthMode === "standard" ? "standard" : "deep";
    const parsedTargetWords =
      typeof targetWords === "number" && Number.isFinite(targetWords)
        ? Math.min(Math.max(Math.round(targetWords), 200), 4500)
        : undefined;

    const customApiKey = getApiKey(req);
    const result = await generateThesisChapter(
      {
        projectMeta,
        chapterId,
        subChapterTitle,
        customFocusPrompt,
        existingContext,
        previousChaptersSummary,
        depthMode: normalizedDepthMode,
        targetWords: parsedTargetWords,
      },
      customApiKey
    );
    res.json({ success: true, ...result });
  } catch (error: any) {
    console.error("API generate-chapter error:", error);
    res.status(500).json({ error: error.message || "Gagal menghasilkan draf bab skripsi." });
  }
});

apiRouter.post("/review-thesis", requireValidLicense, requireUserApiKey, async (req: Request, res: Response) => {
  try {
    const { projectId, projectTitle, department, methodology, chapterId, chapterTitle, content, fullProjectSummary } = req.body;
    if (!content || !chapterTitle) {
      res.status(400).json({ error: "Konten naskah wajib disertakan untuk direview." });
      return;
    }

    const verified = (req as any).verifiedLicense as LicensePublicSummary;
    const effectiveProjectId = String(projectId || "").trim();
    if (effectiveProjectId && effectiveProjectId !== "sample_ti_1") {
      const slotCheck = registerProjectForLicense({
        licenseKey: verified.licenseKey,
        projectId: effectiveProjectId,
      });
      if (!slotCheck.success && slotCheck.code === "PROJECT_QUOTA_EXCEEDED") {
        res.status(403).json({
          error: slotCheck.message,
          code: "PROJECT_QUOTA_EXCEEDED",
        });
        return;
      }
    }

    const customApiKey = getApiKey(req);
    const review = await reviewThesisNaskah(
      {
        projectTitle: projectTitle || "Skripsi",
        department: department || "Umum",
        methodology: methodology || "Kuantitatif",
        chapterId: chapterId || "bab1",
        chapterTitle,
        content,
        fullProjectSummary,
      },
      customApiKey
    );
    res.json({ success: true, review });
  } catch (error: any) {
    console.error("API review-thesis error:", error);
    res.status(500).json({ error: error.message || "Gagal melakukan telaah review skripsi." });
  }
});

apiRouter.post("/academic-assist", requireValidLicense, requireUserApiKey, async (req: Request, res: Response) => {
  try {
    const { action, text, context } = req.body;
    if (!text || !action) {
      res.status(400).json({ error: "Teks dan aksi akademik wajib disertakan." });
      return;
    }
    const customApiKey = getApiKey(req);
    const result = await executeAcademicTool(
      {
        action,
        text,
        context,
      },
      customApiKey
    );
    res.json({ success: true, ...result });
  } catch (error: any) {
    console.error("API academic-assist error:", error);
    res.status(500).json({ error: error.message || "Gagal menjalankan asisten akademik." });
  }
});

apiRouter.post("/academic-assist/stream", requireValidLicense, requireUserApiKey, async (req: Request, res: Response) => {
  const { action, text, context } = req.body || {};
  if (!text || !action) {
    res.status(400).json({ error: "Teks dan aksi akademik wajib disertakan." });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  try {
    const customApiKey = getApiKey(req);
    for await (const chunk of executeAcademicToolStream({ action, text, context }, customApiKey)) {
      res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
    }
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (error: any) {
    console.error("API academic-assist stream error:", error);
    res.write(
      `data: ${JSON.stringify({ error: error?.message || "Gagal menjalankan asisten akademik." })}\n\n`
    );
    res.end();
  }
});

/**
 * Server-enforced Microsoft Word (.docx) export protected by active HWID-bound license & tier policy
 */
apiRouter.post("/export-docx", requireValidLicense, async (req: Request, res: Response) => {
  try {
    const verified = (req as any).verifiedLicense as LicensePublicSummary;
    if (!verified.allowExport || verified.tier === "trial") {
      res.status(403).json({
        error:
          "Fitur Ekspor & Unduh (.docx / PDF) tidak tersedia pada paket Uji Coba Gratis. Silakan upgrade ke paket Reguler (Rp 99.000) atau VIP (Rp 199.000).",
        code: "UPGRADE_REQUIRED",
      });
      return;
    }

    const project = req.body?.project;
    if (!project || typeof project !== "object" || !project.chapters || typeof project.chapters !== "object") {
      res.status(400).json({ error: "Data proyek skripsi tidak valid untuk diekspor." });
      return;
    }

    const buffer = await exportThesisToDocxBuffer(project);
    const cleanName = String(project.title || "Skripsi")
      .slice(0, 45)
      .replace(/[^a-zA-Z0-9]/g, "_");
    const filename = `Skripsi_${cleanName || "Naskah"}_Baku.docx`;

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (error: any) {
    console.error("API export-docx error:", error);
    res.status(500).json({ error: error?.message || "Gagal membuat berkas Microsoft Word (.docx)." });
  }
});
