import "dotenv/config";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  LicenseTier,
  getPlanDefaults,
  normalizeLicenseTier,
} from "../shared/licensePlans.ts";
import { AUTHORIZED_ADMIN_EMAIL } from "./firebaseAuthAdmin.ts";

export type { LicenseTier };

const LICENSE_SECRET = (() => {
  const configured = process.env.LICENSE_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;
  if (!configured) {
    console.warn(
      "[licenseService] LICENSE_SECRET belum disetel di environment. Menggunakan kunci acak sementara di memori."
    );
  }
  return crypto.randomBytes(32).toString("hex");
})();
const SELLER_ADMIN_KEY = process.env.SELLER_ADMIN_KEY?.trim() || "";

export function getServerLicenseReadiness(): {
  licenseSecretConfigured: boolean;
  scalevWebhookSecretConfigured: boolean;
  fonnteConfigured: boolean;
  resendConfigured: boolean;
  totalLicenses: number;
} {
  const configuredSecret = process.env.LICENSE_SECRET?.trim() || "";
  return {
    licenseSecretConfigured: configuredSecret.length >= 16,
    scalevWebhookSecretConfigured: Boolean(process.env.SCALEV_WEBHOOK_SECRET?.trim()),
    fonnteConfigured: Boolean(process.env.FONNTE_TOKEN?.trim()),
    resendConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
    totalLicenses: readLicenses().length,
  };
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const LICENSE_DB_PATH = path.join(DATA_DIR, "licenses.json");

export type LicenseProvider = "manual" | "mayar" | "lynk" | "scalev";

export interface BoundDevice {
  deviceId: string;
  deviceLabel: string;
  activatedAt: string;
  lastSeenAt: string;
}

export interface LicenseRecord {
  licenseKey: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
  tier: LicenseTier;
  maxDevices: number;
  maxProjects?: number;
  allowExport?: boolean;
  registeredProjectIds?: string[];
  boundDevices: BoundDevice[];
  createdAt: string;
  expiresAt: string | null; // null = Lifetime
  revoked: boolean;
  revokedReason?: string;
  notes?: string;
  provider?: LicenseProvider;
  externalOrderId?: string;
  boundUid?: string;
  activeSessionId?: string;
  lastSessionAt?: string;
}

export interface LicensePublicSummary {
  licenseKey: string;
  ownerName: string;
  ownerEmail: string;
  tier: LicenseTier;
  maxDevices: number;
  usedDevices: number;
  maxProjects: number;
  usedProjects: number;
  allowExport: boolean;
  expiresAt: string | null;
}

export interface SignedCertificatePayload {
  licenseKey: string;
  ownerName: string;
  ownerEmail: string;
  tier: LicenseTier;
  deviceId: string;
  maxDevices: number;
  maxProjects: number;
  allowExport: boolean;
  issuedAt: string;
  expiresAt: string | null;
}

function getEffectivePlanFields(record: LicenseRecord): {
  tier: LicenseTier;
  maxDevices: number;
  maxProjects: number;
  allowExport: boolean;
  registeredProjectIds: string[];
} {
  const tier = normalizeLicenseTier(record.tier);
  const defaults = getPlanDefaults(tier);
  const maxDevices =
    typeof record.maxDevices === "number" && record.maxDevices >= 1
      ? record.maxDevices
      : defaults.maxDevices;
  const maxProjects =
    typeof record.maxProjects === "number" && record.maxProjects >= 1
      ? record.maxProjects
      : defaults.maxProjects;
  const allowExport =
    tier === "trial"
      ? false
      : typeof record.allowExport === "boolean"
      ? record.allowExport
      : defaults.allowExport;
  const registeredProjectIds = Array.isArray(record.registeredProjectIds)
    ? record.registeredProjectIds
    : [];

  return {
    tier,
    maxDevices,
    maxProjects,
    allowExport,
    registeredProjectIds,
  };
}

function toPublicSummary(record: LicenseRecord): LicensePublicSummary {
  const effective = getEffectivePlanFields(record);
  return {
    licenseKey: record.licenseKey,
    ownerName: record.ownerName,
    ownerEmail: record.ownerEmail,
    tier: effective.tier,
    maxDevices: effective.maxDevices,
    usedDevices: record.boundDevices.length,
    maxProjects: effective.maxProjects,
    usedProjects: effective.registeredProjectIds.length,
    allowExport: effective.allowExport,
    expiresAt: record.expiresAt,
  };
}

function ensureStorage(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(LICENSE_DB_PATH)) {
    fs.writeFileSync(LICENSE_DB_PATH, JSON.stringify([], null, 2), "utf-8");
  }
}

function readLicenses(): LicenseRecord[] {
  ensureStorage();
  try {
    const raw = fs.readFileSync(LICENSE_DB_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error("Failed reading licenses.json:", err);
    return [];
  }
}

function writeLicenses(records: LicenseRecord[]): void {
  ensureStorage();
  fs.writeFileSync(LICENSE_DB_PATH, JSON.stringify(records, null, 2), "utf-8");
}

/**
 * Verify admin secret for Seller Keygen & Revocation operations
 */
export function verifyAdminSecret(providedSecret?: string): boolean {
  if (!SELLER_ADMIN_KEY || SELLER_ADMIN_KEY.length < 12) return false;
  if (!providedSecret) return false;
  const a = Buffer.from(providedSecret.trim());
  const b = Buffer.from(SELLER_ADMIN_KEY);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Create a cryptographically signed License Certificate Token bound to specific HWID
 */
export function signCertificate(payload: SignedCertificatePayload): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const signature = crypto
    .createHmac("sha256", LICENSE_SECRET)
    .update(encodedPayload)
    .digest("base64url");
  return `${encodedPayload}.${signature}`;
}

/**
 * Verify cryptographic integrity of a License Certificate Token
 */
export function verifyCertificateSignature(
  token: string,
  expectedDeviceId?: string
): { valid: boolean; payload?: SignedCertificatePayload; error?: string } {
  if (!token || !token.includes(".")) {
    return { valid: false, error: "Format sertifikat lisensi tidak valid." };
  }

  const [encodedPayload, providedSig] = token.split(".");
  if (!encodedPayload || !providedSig) {
    return { valid: false, error: "Sertifikat lisensi rusak atau tidak lengkap." };
  }

  const expectedSig = crypto
    .createHmac("sha256", LICENSE_SECRET)
    .update(encodedPayload)
    .digest("base64url");

  const sigBufA = Buffer.from(providedSig);
  const sigBufB = Buffer.from(expectedSig);
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    return { valid: false, error: "Tanda tangan digital lisensi tidak sah (terindikasi manipulasi)." };
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf-8")
    ) as SignedCertificatePayload;

    if (expectedDeviceId && payload.deviceId !== expectedDeviceId) {
      return {
        valid: false,
        error: "Sertifikat lisensi ini terikat pada perangkat lain (HWID tidak cocok).",
      };
    }

    if (payload.expiresAt && new Date(payload.expiresAt).getTime() < Date.now()) {
      return {
        valid: false,
        error: "Masa aktif lisensi telah berakhir. Silakan perpanjang atau upgrade paket Anda.",
      };
    }

    return { valid: true, payload };
  } catch {
    return { valid: false, error: "Payload sertifikat lisensi tidak dapat dibaca." };
  }
}

/**
 * Find existing license by payment gateway order/transaction ID (idempotency guard)
 */
export function findLicenseByExternalOrder(
  provider: LicenseProvider,
  externalOrderId: string
): LicenseRecord | undefined {
  if (!externalOrderId) return undefined;
  const licenses = readLicenses();
  return licenses.find(
    (l) => l.provider === provider && l.externalOrderId === externalOrderId
  );
}

const STATELESS_KEY_VERSION = "AD2";
const STATELESS_TIER_TO_CODE: Record<LicenseTier, string> = {
  trial: "T",
  reguler: "R",
  vip: "V",
  personal: "P",
  duo: "D",
  campus: "C",
};
const CODE_TO_STATELESS_TIER: Record<string, LicenseTier> = {
  T: "trial",
  R: "reguler",
  V: "vip",
  P: "personal",
  D: "duo",
  C: "campus",
};

function createRandomBase36(length: number): string {
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let out = "";
  for (let i = 0; i < length; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

function computeStatelessHmac(prefixSegment: string, payloadSegment: string): string {
  return crypto
    .createHmac("sha256", LICENSE_SECRET)
    .update(`${STATELESS_KEY_VERSION}:${prefixSegment}:${payloadSegment}`)
    .digest("hex")
    .slice(0, 12)
    .toUpperCase();
}

/**
 * Build a self-contained, cryptographically signed license key (^[A-Z0-9-]+$, <= 64 chars)
 * encoding tier, expiration day, project quota, export permission, and random nonce.
 */
export function buildStatelessSignedLicenseKey(params: {
  tier: LicenseTier;
  expiresAt: string | null;
  maxProjects: number;
  allowExport: boolean;
}): string {
  const normalizedTier = normalizeLicenseTier(params.tier);
  const plan = getPlanDefaults(normalizedTier);
  const prefixSegment = `${plan.keyPrefix}S`;
  const tierCode = STATELESS_TIER_TO_CODE[normalizedTier] || "R";

  let expDays36 = "0000";
  if (params.expiresAt) {
    const expMs = new Date(params.expiresAt).getTime();
    const expDays = Math.max(1, Math.ceil(expMs / 86400000));
    expDays36 = expDays.toString(36).toUpperCase().padStart(4, "0").slice(-4);
  }

  const clampedMaxProjects = Math.min(
    Math.max(Math.round(params.maxProjects || plan.maxProjects), 1),
    50
  );
  const maxProj36 = clampedMaxProjects.toString(36).toUpperCase().padStart(2, "0");
  const exportFlag = normalizedTier === "trial" ? "0" : params.allowExport ? "1" : "0";
  const nonce6 = createRandomBase36(6);

  const payloadSegment = `${tierCode}${expDays36}${maxProj36}${exportFlag}${nonce6}`;
  const sigSegment = computeStatelessHmac(prefixSegment, payloadSegment);
  return `AD-${prefixSegment}-${payloadSegment}-${sigSegment}`;
}

/**
 * Cryptographically verify a stateless signed key without needing a remote DB lookup.
 * Allows recovery anytime across server restarts or redeploys as long as LICENSE_SECRET matches.
 */
export function parseAndVerifyStatelessLicenseKey(
  rawKey: string,
  context?: {
    ownerName?: string;
    ownerEmail?: string;
    provider?: LicenseProvider;
  }
): {
  isStatelessFormat: boolean;
  valid: boolean;
  error?: string;
  record?: LicenseRecord;
} {
  const normalizedKey = String(rawKey || "").trim().toUpperCase();
  const parts = normalizedKey.split("-");
  if (parts.length !== 4 || parts[0] !== "AD" || !parts[1].endsWith("S")) {
    return { isStatelessFormat: false, valid: false };
  }

  const [, prefixSegment, payloadSegment, providedSig] = parts;
  if (!/^[TRVPDC][0-9A-Z]{13}$/.test(payloadSegment) || !/^[0-9A-F]{12}$/.test(providedSig)) {
    return {
      isStatelessFormat: true,
      valid: false,
      error: "Format kode lisensi mandiri tidak valid atau terpotong.",
    };
  }

  const expectedSig = computeStatelessHmac(prefixSegment, payloadSegment);
  const sigBufA = Buffer.from(providedSig, "utf-8");
  const sigBufB = Buffer.from(expectedSig, "utf-8");
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    return {
      isStatelessFormat: true,
      valid: false,
      error: "Tanda tangan kriptografi kode lisensi tidak sah atau telah dimodifikasi.",
    };
  }

  const tierCode = payloadSegment[0];
  const tier = CODE_TO_STATELESS_TIER[tierCode];
  if (!tier) {
    return {
      isStatelessFormat: true,
      valid: false,
      error: "Kode paket lisensi tidak dikenali.",
    };
  }

  const plan = getPlanDefaults(tier);
  if (prefixSegment !== `${plan.keyPrefix}S`) {
    return {
      isStatelessFormat: true,
      valid: false,
      error: "Prefix kode lisensi tidak sesuai dengan tanda tangan paket.",
    };
  }

  const expDays = parseInt(payloadSegment.slice(1, 5), 36);
  if (!Number.isFinite(expDays) || expDays < 0) {
    return {
      isStatelessFormat: true,
      valid: false,
      error: "Tanggal kedaluwarsa kode lisensi tidak valid.",
    };
  }

  let expiresAt: string | null = null;
  if (expDays > 0) {
    const expiresMs = expDays * 86400000;
    if (expiresMs <= Date.now()) {
      return {
        isStatelessFormat: true,
        valid: false,
        error: "Masa berlaku kode lisensi ini telah berakhir.",
      };
    }
    expiresAt = new Date(expiresMs).toISOString();
  }

  const maxProjectsParsed = parseInt(payloadSegment.slice(5, 7), 36);
  const maxProjects =
    Number.isFinite(maxProjectsParsed) && maxProjectsParsed >= 1 && maxProjectsParsed <= 50
      ? maxProjectsParsed
      : plan.maxProjects;

  const allowExport = tier === "trial" ? false : payloadSegment[7] === "1";
  const nowIso = new Date().toISOString();

  return {
    isStatelessFormat: true,
    valid: true,
    record: {
      licenseKey: normalizedKey,
      ownerName: (context?.ownerName || "Pembeli Resmi").trim().slice(0, 120) || "Pembeli Resmi",
      ownerEmail:
        (context?.ownerEmail || "pembeli@asistenskripsi.id").trim().toLowerCase().slice(0, 160) ||
        "pembeli@asistenskripsi.id",
      tier,
      maxDevices: plan.maxDevices,
      maxProjects,
      allowExport,
      registeredProjectIds: [],
      boundDevices: [],
      createdAt: nowIso,
      expiresAt,
      revoked: false,
      provider: context?.provider || "scalev",
      notes: "Terverifikasi otomatis via Kode Lisensi Mandiri (Stateless HMAC)",
    },
  };
}

/**
 * Generate a formatted, stateless HMAC-signed license key for a buyer
 */
export function generateNewLicenseKey(params: {
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
  tier: LicenseTier;
  durationDays?: number | null; // undefined = plan default, null = Lifetime
  maxProjects?: number;
  allowExport?: boolean;
  notes?: string;
  provider?: LicenseProvider;
  externalOrderId?: string;
}): LicenseRecord {
  if (params.provider && params.externalOrderId) {
    const existing = findLicenseByExternalOrder(params.provider, params.externalOrderId);
    if (existing) {
      return existing;
    }
  }

  const normalizedTier = normalizeLicenseTier(params.tier);
  const plan = getPlanDefaults(normalizedTier);
  const normalizedEmail = params.ownerEmail.trim().toLowerCase();

  const effectiveDays =
    params.durationDays === undefined ? plan.durationDays : params.durationDays;

  const expiresAt =
    effectiveDays && effectiveDays > 0
      ? new Date(Date.now() + effectiveDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

  const maxProjects =
    typeof params.maxProjects === "number" && params.maxProjects >= 1
      ? Math.min(params.maxProjects, 50)
      : plan.maxProjects;

  const allowExport =
    normalizedTier === "trial"
      ? false
      : typeof params.allowExport === "boolean"
      ? params.allowExport
      : plan.allowExport;

  const licenseKey = buildStatelessSignedLicenseKey({
    tier: normalizedTier,
    expiresAt,
    maxProjects,
    allowExport,
  });

  const newRecord: LicenseRecord = {
    licenseKey,
    ownerName: params.ownerName.trim() || "Pembeli Resmi",
    ownerEmail: normalizedEmail,
    ownerPhone: params.ownerPhone?.trim(),
    tier: normalizedTier,
    maxDevices: plan.maxDevices,
    maxProjects,
    allowExport,
    registeredProjectIds: [],
    boundDevices: [],
    createdAt: new Date().toISOString(),
    expiresAt,
    revoked: false,
    notes: params.notes,
    provider: params.provider || "manual",
    externalOrderId: params.externalOrderId,
  };

  const licenses = readLicenses();
  licenses.unshift(newRecord);
  writeLicenses(licenses);

  return newRecord;
}

/**
 * Self-service Free Trial claim for Web SaaS (1 title, 7 days, no export/download, 1x per email/device)
 */
export function claimFreeTrialLicense(params: {
  ownerName: string;
  ownerEmail: string;
  deviceId: string;
  deviceLabel?: string;
}): {
  success: boolean;
  message: string;
  certificateToken?: string;
  license?: LicensePublicSummary;
} {
  const ownerName = String(params.ownerName || "").trim().slice(0, 120);
  const ownerEmail = String(params.ownerEmail || "").trim().toLowerCase().slice(0, 160);
  const deviceId = String(params.deviceId || "").trim().slice(0, 128);

  if (ownerName.length < 2) {
    return {
      success: false,
      message: "Mohon masukkan nama lengkap Anda (minimal 2 karakter).",
    };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(ownerEmail)) {
    return {
      success: false,
      message: "Mohon masukkan alamat email yang valid untuk aktivasi Uji Coba.",
    };
  }

  if (!deviceId || deviceId.length < 4) {
    return {
      success: false,
      message: "ID perangkat tidak terbaca. Muat ulang halaman lalu coba kembali.",
    };
  }

  const licenses = readLicenses();
  const alreadyByEmail = licenses.find(
    (l) => l.tier === "trial" && l.ownerEmail.toLowerCase() === ownerEmail
  );
  if (alreadyByEmail) {
    return {
      success: false,
      message:
        "Email ini sudah pernah mengklaim Uji Coba Gratis. Silakan masukkan kode lisensi Uji Coba Anda atau upgrade ke paket Reguler/VIP.",
    };
  }

  const alreadyByDevice = licenses.find(
    (l) => l.tier === "trial" && l.boundDevices.some((d) => d.deviceId === deviceId)
  );
  if (alreadyByDevice) {
    return {
      success: false,
      message:
        "Perangkat/browser ini sudah pernah menggunakan kuota Uji Coba Gratis. Upgrade ke paket Reguler (Rp 99.000) atau VIP (Rp 199.000) untuk melanjutkan.",
    };
  }

  const trialRecord = generateNewLicenseKey({
    ownerName,
    ownerEmail,
    tier: "trial",
    durationDays: 14,
    maxProjects: 2,
    allowExport: false,
    provider: "manual",
    notes: "Klaim Uji Coba Gratis 2 Minggu (Web SaaS)",
  });

  return activateLicense({
    licenseKey: trialRecord.licenseKey,
    deviceId,
    deviceLabel: params.deviceLabel || "Web Browser (Uji Coba)",
    ownerName,
    ownerEmail,
  });
}

/**
 * Activate a license key on a specific Hardware/Device ID
 */
export function activateLicense(params: {
  licenseKey: string;
  deviceId: string;
  deviceLabel?: string;
  ownerName?: string;
  ownerEmail?: string;
}): {
  success: boolean;
  message: string;
  certificateToken?: string;
  license?: LicensePublicSummary;
} {
  const normalizedKey = params.licenseKey.trim().toUpperCase();
  const deviceId = params.deviceId.trim();

  if (!normalizedKey || !deviceId) {
    return {
      success: false,
      message: "Kode lisensi dan ID perangkat (HWID) wajib disertakan.",
    };
  }

  const licenses = readLicenses();
  let idx = licenses.findIndex((l) => l.licenseKey.toUpperCase() === normalizedKey);

  if (idx === -1) {
    const statelessCheck = parseAndVerifyStatelessLicenseKey(normalizedKey, {
      ownerName: params.ownerName,
      ownerEmail: params.ownerEmail,
      provider: "scalev",
    });
    if (statelessCheck.isStatelessFormat) {
      if (!statelessCheck.valid || !statelessCheck.record) {
        return {
          success: false,
          message: statelessCheck.error || "Kode lisensi mandiri tidak valid.",
        };
      }
      licenses.unshift(statelessCheck.record);
      idx = 0;
    } else {
      return {
        success: false,
        message: "Kode lisensi tidak ditemukan dalam sistem registrasi resmi.",
      };
    }
  }

  const record = licenses[idx];
  const effective = getEffectivePlanFields(record);

  if (record.revoked) {
    return {
      success: false,
      message:
        record.revokedReason ||
        "Kode lisensi ini telah diblokir/dicabut karena pelanggaran atau pengembalian dana.",
    };
  }

  if (record.expiresAt && new Date(record.expiresAt).getTime() < Date.now()) {
    return {
      success: false,
      message: "Masa berlaku lisensi ini telah berakhir.",
    };
  }

  const now = new Date().toISOString();
  const existingDeviceIdx = record.boundDevices.findIndex((d) => d.deviceId === deviceId);

  if (existingDeviceIdx >= 0) {
    record.boundDevices[existingDeviceIdx].lastSeenAt = now;
    if (params.deviceLabel) {
      record.boundDevices[existingDeviceIdx].deviceLabel = params.deviceLabel;
    }
  } else {
    if (record.boundDevices.length >= effective.maxDevices) {
      return {
        success: false,
        message: `Batas aktivasi perangkat tercapai (${record.boundDevices.length}/${effective.maxDevices} perangkat). Nonaktifkan perangkat lama terlebih dahulu sebelum berpindah browser/laptop.`,
      };
    }

    record.boundDevices.push({
      deviceId,
      deviceLabel: params.deviceLabel || "Perangkat Terdaftar",
      activatedAt: now,
      lastSeenAt: now,
    });
  }

  // Normalize missing SaaS fields cleanly on save
  record.maxProjects = effective.maxProjects;
  record.allowExport = effective.allowExport;
  record.registeredProjectIds = effective.registeredProjectIds;

  licenses[idx] = record;
  writeLicenses(licenses);

  const payload: SignedCertificatePayload = {
    licenseKey: record.licenseKey,
    ownerName: record.ownerName,
    ownerEmail: record.ownerEmail,
    tier: effective.tier,
    deviceId,
    maxDevices: effective.maxDevices,
    maxProjects: effective.maxProjects,
    allowExport: effective.allowExport,
    issuedAt: now,
    expiresAt: record.expiresAt,
  };

  const certificateToken = signCertificate(payload);
  const summary = toPublicSummary(record);

  return {
    success: true,
    message: `Paket ${getPlanDefaults(effective.tier).name} aktif untuk ${record.ownerName} (${summary.usedProjects}/${summary.maxProjects} judul · ${summary.usedDevices}/${summary.maxDevices} perangkat).`,
    certificateToken,
    license: summary,
  };
}

/**
 * Verify an ongoing session against BOTH cryptographic signature AND server revocation/device registry
 */
export function verifyActiveSession(params: {
  licenseKey?: string;
  deviceId?: string;
  certificateToken?: string;
}): {
  valid: boolean;
  error?: string;
  license?: LicensePublicSummary;
} {
  const { licenseKey, deviceId, certificateToken } = params;
  if (!licenseKey || !deviceId || !certificateToken) {
    return { valid: false, error: "Lisensi aplikasi belum diaktifkan." };
  }

  const sigCheck = verifyCertificateSignature(certificateToken, deviceId);
  if (!sigCheck.valid || !sigCheck.payload) {
    return { valid: false, error: sigCheck.error || "Token lisensi tidak valid." };
  }

  if (sigCheck.payload.licenseKey.toUpperCase() !== licenseKey.trim().toUpperCase()) {
    return { valid: false, error: "Ketidaksesuaian kode lisensi dengan sertifikat digital." };
  }

  const licenses = readLicenses();
  const record = licenses.find(
    (l) => l.licenseKey.toUpperCase() === sigCheck.payload!.licenseKey.toUpperCase()
  );

  if (!record) {
    return { valid: false, error: "Lisensi tidak lagi terdaftar di server." };
  }

  if (record.revoked) {
    return {
      valid: false,
      error: record.revokedReason || "Lisensi ini telah diblokir oleh pemilik aplikasi.",
    };
  }

  if (record.expiresAt && new Date(record.expiresAt).getTime() < Date.now()) {
    return { valid: false, error: "Masa berlaku lisensi telah kedaluwarsa." };
  }

  const deviceStillBound = record.boundDevices.some((d) => d.deviceId === deviceId);
  if (!deviceStillBound) {
    return {
      valid: false,
      error: "Perangkat ini telah dilepas/direset dari lisensi. Silakan aktivasi ulang.",
    };
  }

  return {
    valid: true,
    license: toPublicSummary(record),
  };
}

/**
 * Register and enforce thesis title quota (maxProjects) per license on the server
 */
export function registerProjectForLicense(params: {
  licenseKey: string;
  projectId: string;
}): {
  success: boolean;
  code?: string;
  message: string;
  license?: LicensePublicSummary;
} {
  const normalizedKey = String(params.licenseKey || "").trim().toUpperCase();
  const projectId = String(params.projectId || "").trim().slice(0, 128);

  if (!normalizedKey || !projectId) {
    return { success: false, message: "Kode lisensi dan ID proyek wajib disertakan." };
  }

  const licenses = readLicenses();
  const idx = licenses.findIndex((l) => l.licenseKey.toUpperCase() === normalizedKey);
  if (idx === -1) {
    return { success: false, message: "Lisensi tidak ditemukan di server." };
  }

  const record = licenses[idx];
  const effective = getEffectivePlanFields(record);

  // Sample project does not consume paid project quota
  if (projectId === "sample_ti_1") {
    return {
      success: true,
      message: "Proyek contoh aktif.",
      license: toPublicSummary(record),
    };
  }

  if (effective.registeredProjectIds.includes(projectId)) {
    return {
      success: true,
      message: "Proyek sudah terdaftar pada kuota lisensi Anda.",
      license: toPublicSummary(record),
    };
  }

  if (effective.registeredProjectIds.length >= effective.maxProjects) {
    const planName = getPlanDefaults(effective.tier).name;
    return {
      success: false,
      code: "PROJECT_QUOTA_EXCEEDED",
      message: `Kuota judul skripsi paket ${planName} sudah penuh (${effective.registeredProjectIds.length}/${effective.maxProjects} judul). Upgrade ke paket Reguler (7 judul) atau VIP (20 judul) untuk membuat judul baru.`,
    };
  }

  record.registeredProjectIds = [...effective.registeredProjectIds, projectId];
  record.maxProjects = effective.maxProjects;
  record.allowExport = effective.allowExport;
  licenses[idx] = record;
  writeLicenses(licenses);

  const summary = toPublicSummary(record);
  return {
    success: true,
    message: `Judul skripsi terdaftar (${summary.usedProjects}/${summary.maxProjects} kuota terpakai).`,
    license: summary,
  };
}

/**
 * Allow legitimate buyer to unbind their current device before moving to another laptop/browser
 */
export function deactivateDevice(params: {
  licenseKey: string;
  deviceId: string;
}): { success: boolean; message: string } {
  const normalizedKey = params.licenseKey.trim().toUpperCase();
  const licenses = readLicenses();
  const idx = licenses.findIndex((l) => l.licenseKey.toUpperCase() === normalizedKey);
  if (idx === -1) {
    return { success: false, message: "Kode lisensi tidak ditemukan." };
  }

  const beforeCount = licenses[idx].boundDevices.length;
  licenses[idx].boundDevices = licenses[idx].boundDevices.filter(
    (d) => d.deviceId !== params.deviceId
  );

  if (licenses[idx].boundDevices.length === beforeCount) {
    return { success: false, message: "Perangkat ini tidak terdaftar pada lisensi tersebut." };
  }

  writeLicenses(licenses);
  return {
    success: true,
    message: "Perangkat berhasil dilepas. Slot lisensi kini tersedia untuk perangkat baru.",
  };
}

/**
 * Seller Admin Operations
 */
export function listAllLicenses(): LicenseRecord[] {
  return readLicenses().map((r) => {
    const eff = getEffectivePlanFields(r);
    return {
      ...r,
      tier: eff.tier,
      maxDevices: eff.maxDevices,
      maxProjects: eff.maxProjects,
      allowExport: eff.allowExport,
      registeredProjectIds: eff.registeredProjectIds,
    };
  });
}

export function toggleRevokeLicense(licenseKey: string, revoke: boolean, reason?: string): LicenseRecord | null {
  const licenses = readLicenses();
  const idx = licenses.findIndex((l) => l.licenseKey.toUpperCase() === licenseKey.toUpperCase());
  if (idx === -1) return null;

  licenses[idx].revoked = revoke;
  licenses[idx].revokedReason = revoke
    ? reason || "Lisensi diblokir oleh pemilik (terdeteksi pembajakan / penyalahgunaan)."
    : undefined;
  writeLicenses(licenses);
  return licenses[idx];
}

export function resetLicenseDevices(licenseKey: string): LicenseRecord | null {
  const licenses = readLicenses();
  const idx = licenses.findIndex((l) => l.licenseKey.toUpperCase() === licenseKey.toUpperCase());
  if (idx === -1) return null;

  licenses[idx].boundDevices = [];
  writeLicenses(licenses);
  return licenses[idx];
}

/**
 * Synchronize authoritative license records from Firebase Firestore into local server registry
 */
export function upsertSyncedLicenseFromFirestore(incomingList: Array<{
  licenseKey: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
  tier: LicenseTier;
  maxDevices: number;
  maxProjects?: number;
  allowExport?: boolean;
  boundDeviceIds?: string[];
  expiresAt?: string | null;
  revoked: boolean;
  revokedReason?: string;
  notes?: string;
  provider?: LicenseProvider;
  externalOrderId?: string;
  createdAt?: string;
}>): { syncedCount: number; totalServerCount: number } {
  const licenses = readLicenses();
  let syncedCount = 0;

  for (const item of incomingList) {
    if (!item?.licenseKey) continue;
    const normalizedKey = item.licenseKey.trim().toUpperCase();
    const idx = licenses.findIndex((l) => l.licenseKey.toUpperCase() === normalizedKey);
    const nowIso = new Date().toISOString();
    const normalizedTier = normalizeLicenseTier(item.tier);
    const defaults = getPlanDefaults(normalizedTier);

    if (idx >= 0) {
      const existing = licenses[idx];
      const incomingBoundIds = Array.isArray(item.boundDeviceIds) ? item.boundDeviceIds : null;
      let nextBoundDevices = existing.boundDevices;
      if (incomingBoundIds) {
        if (incomingBoundIds.length === 0) {
          nextBoundDevices = [];
        } else {
          nextBoundDevices = incomingBoundIds.map((id) => {
            const match = existing.boundDevices.find((d) => d.deviceId === id);
            return (
              match || {
                deviceId: id,
                deviceLabel: "Perangkat Tersinkronisasi",
                activatedAt: nowIso,
                lastSeenAt: nowIso,
              }
            );
          });
        }
      }

      licenses[idx] = {
        ...existing,
        ownerName: item.ownerName || existing.ownerName,
        ownerEmail: (item.ownerEmail || existing.ownerEmail).toLowerCase(),
        ownerPhone: item.ownerPhone ?? existing.ownerPhone,
        tier: normalizedTier,
        maxDevices: typeof item.maxDevices === "number" ? item.maxDevices : existing.maxDevices,
        maxProjects:
          typeof item.maxProjects === "number"
            ? item.maxProjects
            : existing.maxProjects ?? defaults.maxProjects,
        allowExport:
          normalizedTier === "trial"
            ? false
            : typeof item.allowExport === "boolean"
            ? item.allowExport
            : existing.allowExport ?? defaults.allowExport,
        registeredProjectIds: existing.registeredProjectIds || [],
        boundDevices: nextBoundDevices,
        expiresAt: item.expiresAt === "" ? null : item.expiresAt ?? existing.expiresAt,
        revoked: Boolean(item.revoked),
        revokedReason: item.revoked ? item.revokedReason || existing.revokedReason : undefined,
        notes: item.notes ?? existing.notes,
        provider: item.provider || existing.provider,
        externalOrderId: item.externalOrderId ?? existing.externalOrderId,
      };
      syncedCount++;
    } else {
      const boundDevices: BoundDevice[] = Array.isArray(item.boundDeviceIds)
        ? item.boundDeviceIds.map((id) => ({
            deviceId: id,
            deviceLabel: "Perangkat Tersinkronisasi",
            activatedAt: nowIso,
            lastSeenAt: nowIso,
          }))
        : [];

      licenses.unshift({
        licenseKey: normalizedKey,
        ownerName: item.ownerName || "Pembeli Resmi",
        ownerEmail: (item.ownerEmail || "pembeli@kampus.ac.id").toLowerCase(),
        ownerPhone: item.ownerPhone,
        tier: normalizedTier,
        maxDevices: typeof item.maxDevices === "number" ? item.maxDevices : defaults.maxDevices,
        maxProjects:
          typeof item.maxProjects === "number" ? item.maxProjects : defaults.maxProjects,
        allowExport:
          normalizedTier === "trial"
            ? false
            : typeof item.allowExport === "boolean"
            ? item.allowExport
            : defaults.allowExport,
        registeredProjectIds: [],
        boundDevices,
        createdAt: item.createdAt || nowIso,
        expiresAt: item.expiresAt === "" ? null : item.expiresAt ?? null,
        revoked: Boolean(item.revoked),
        revokedReason: item.revoked ? item.revokedReason : undefined,
        notes: item.notes,
        provider: item.provider || "manual",
        externalOrderId: item.externalOrderId,
      });
      syncedCount++;
    }
  }

  writeLicenses(licenses);
  return { syncedCount, totalServerCount: licenses.length };
}

// ============================================================================
// GMAIL SAAS UNLIMITED-DEVICE & SINGLE-ACTIVE-SESSION ("GANTIAN") SERVICE
// ============================================================================

const TIER_PRIORITY: Record<LicenseTier, number> = {
  vip: 6,
  campus: 5,
  duo: 4,
  personal: 3,
  reguler: 2,
  trial: 1,
};

function isValidSessionNonce(nonce?: string): boolean {
  const val = String(nonce || "").trim();
  return val.length >= 8 && val.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(val);
}

function isRecordActive(record: LicenseRecord): boolean {
  if (record.revoked) return false;
  if (record.expiresAt && new Date(record.expiresAt).getTime() <= Date.now()) {
    return false;
  }
  return true;
}

function recordMatchesGmailUser(record: LicenseRecord, uid: string, email: string): boolean {
  const normalizedEmail = email.trim().toLowerCase();
  if (record.boundUid) {
    return record.boundUid === uid;
  }
  return record.ownerEmail.trim().toLowerCase() === normalizedEmail;
}

function hasClaimedTrialBefore(licenses: LicenseRecord[], uid: string, email: string): boolean {
  const normalizedEmail = email.trim().toLowerCase();
  return licenses.some(
    (l) =>
      normalizeLicenseTier(l.tier) === "trial" &&
      (l.boundUid === uid || l.ownerEmail.trim().toLowerCase() === normalizedEmail)
  );
}

function pickBestActiveLicense(
  licenses: LicenseRecord[],
  uid: string,
  email: string
): {
  bestActive: LicenseRecord | null;
  matchingIndices: number[];
  latestInactiveReason?: string;
} {
  const matchingIndices: number[] = [];
  const activeCandidates: { record: LicenseRecord; index: number }[] = [];
  let latestInactive: LicenseRecord | null = null;

  licenses.forEach((record, index) => {
    if (!recordMatchesGmailUser(record, uid, email)) return;
    matchingIndices.push(index);
    if (isRecordActive(record)) {
      activeCandidates.push({ record, index });
    } else if (
      !latestInactive ||
      new Date(record.createdAt).getTime() > new Date(latestInactive.createdAt).getTime()
    ) {
      latestInactive = record;
    }
  });

  if (activeCandidates.length === 0) {
    let reason: string | undefined;
    if (latestInactive) {
      const inactiveRec = latestInactive as LicenseRecord;
      if (inactiveRec.revoked) {
        reason =
          inactiveRec.revokedReason ||
          "Lisensi akun ini telah dicabut. Hubungi admin jika ini kekeliruan.";
      } else if (inactiveRec.expiresAt) {
        reason = "Masa aktif paket Anda telah berakhir. Silakan perpanjang ke paket Reguler atau VIP.";
      }
    }
    return { bestActive: null, matchingIndices, latestInactiveReason: reason };
  }

  activeCandidates.sort((a, b) => {
    const prioDiff =
      TIER_PRIORITY[normalizeLicenseTier(b.record.tier)] -
      TIER_PRIORITY[normalizeLicenseTier(a.record.tier)];
    if (prioDiff !== 0) return prioDiff;

    const expA = a.record.expiresAt ? new Date(a.record.expiresAt).getTime() : Number.MAX_SAFE_INTEGER;
    const expB = b.record.expiresAt ? new Date(b.record.expiresAt).getTime() : Number.MAX_SAFE_INTEGER;
    if (expB !== expA) return expB - expA;

    return new Date(b.record.createdAt).getTime() - new Date(a.record.createdAt).getTime();
  });

  return {
    bestActive: activeCandidates[0].record,
    matchingIndices,
  };
}

function ensureOwnerVipRecord(
  licenses: LicenseRecord[],
  uid: string,
  email: string,
  displayName?: string
): LicenseRecord[] {
  if (email.trim().toLowerCase() !== AUTHORIZED_ADMIN_EMAIL) {
    return licenses;
  }

  const existingAdmin = licenses.find(
    (l) =>
      l.licenseKey === "AD-OWNER-ADMIN-VIP" ||
      (normalizeLicenseTier(l.tier) === "vip" &&
        !l.revoked &&
        recordMatchesGmailUser(l, uid, email))
  );

  if (existingAdmin) {
    return licenses;
  }

  const now = new Date().toISOString();
  const ownerRecord: LicenseRecord = {
    licenseKey: "AD-OWNER-ADMIN-VIP",
    ownerName: (displayName || "Admin Pemilik").trim().slice(0, 120),
    ownerEmail: email.trim().toLowerCase(),
    tier: "vip",
    maxDevices: 999,
    maxProjects: 50,
    allowExport: true,
    registeredProjectIds: [],
    boundDevices: [],
    createdAt: now,
    expiresAt: null,
    revoked: false,
    provider: "manual",
    notes: "Akses VIP Otomatis Pemilik Aplikasi",
    boundUid: uid,
  };

  const next = [ownerRecord, ...licenses];
  writeLicenses(next);
  return next;
}

/**
 * Called ONLY on explicit Gmail sign-in: binds user UID and sets activeSessionId = sessionNonce,
 * automatically invalidating any previous PC/browser session ("gantian").
 * Also auto-activates Owner VIP (for Admin) or 7-day Trial (for first-time Gmail users).
 */
export function syncGmailSession(params: {
  uid: string;
  email: string;
  displayName?: string;
  sessionNonce: string;
}): {
  success: boolean;
  hasLicense: boolean;
  canClaimTrial: boolean;
  autoActivatedTrial?: boolean;
  license?: LicensePublicSummary;
  message: string;
} {
  const uid = String(params.uid || "").trim();
  const email = String(params.email || "").trim().toLowerCase();
  const sessionNonce = String(params.sessionNonce || "").trim();

  if (!uid || !email || !isValidSessionNonce(sessionNonce)) {
    return {
      success: false,
      hasLicense: false,
      canClaimTrial: false,
      message: "Token sesi Gmail tidak valid.",
    };
  }

  let licenses = readLicenses();
  licenses = ensureOwnerVipRecord(licenses, uid, email, params.displayName);

  const canClaimTrial = !hasClaimedTrialBefore(licenses, uid, email);
  const { bestActive, matchingIndices, latestInactiveReason } = pickBestActiveLicense(
    licenses,
    uid,
    email
  );

  if (!bestActive) {
    if (canClaimTrial) {
      const trialRes = claimTrialForGmail({
        uid,
        email,
        displayName: params.displayName,
        sessionNonce,
      });
      if (trialRes.success && trialRes.license) {
        return {
          success: true,
          hasLicense: true,
          canClaimTrial: false,
          autoActivatedTrial: true,
          license: trialRes.license,
          message:
            "Selamat datang! Paket Uji Coba Gratis (2 Judul · 2 Minggu) otomatis aktif pada akun Gmail Anda.",
        };
      }
    }

    return {
      success: true,
      hasLicense: false,
      canClaimTrial,
      message:
        latestInactiveReason ||
        "Masa aktif paket Anda telah berakhir. Pilih paket Reguler atau VIP untuk melanjutkan.",
    };
  }

  const now = new Date().toISOString();
  for (const idx of matchingIndices) {
    const rec = licenses[idx];
    if (!isRecordActive(rec)) continue;
    const eff = getEffectivePlanFields(rec);
    rec.boundUid = uid;
    rec.activeSessionId = sessionNonce;
    rec.lastSessionAt = now;
    rec.maxDevices = 999;
    rec.maxProjects = eff.maxProjects;
    rec.allowExport = eff.allowExport;
    rec.registeredProjectIds = eff.registeredProjectIds;
    if (params.displayName && (!rec.ownerName || rec.ownerName === "Pembeli Resmi")) {
      rec.ownerName = params.displayName.trim().slice(0, 120);
    }
    licenses[idx] = rec;
  }
  writeLicenses(licenses);

  const summary = toPublicSummary(bestActive);
  return {
    success: true,
    hasLicense: true,
    canClaimTrial,
    license: summary,
    message: `Paket ${getPlanDefaults(summary.tier).name} aktif di akun ${email}.`,
  };
}

/**
 * Read-only check on page reload/resume: NEVER overwrites an existing newer sessionNonce.
 * Returns SESSION_REPLACED if another PC/browser logged in later.
 */
export function checkGmailSessionStatus(params: {
  uid: string;
  email: string;
  displayName?: string;
  sessionNonce: string;
}): {
  valid: boolean;
  code?: "SESSION_REPLACED";
  hasLicense: boolean;
  canClaimTrial: boolean;
  license?: LicensePublicSummary;
  message?: string;
} {
  const uid = String(params.uid || "").trim();
  const email = String(params.email || "").trim().toLowerCase();
  const sessionNonce = String(params.sessionNonce || "").trim();

  if (!uid || !email || !isValidSessionNonce(sessionNonce)) {
    return {
      valid: false,
      code: "SESSION_REPLACED",
      hasLicense: false,
      canClaimTrial: false,
      message: "Sesi browser tidak dikenali. Silakan masuk ulang dengan Gmail.",
    };
  }

  let licenses = readLicenses();
  licenses = ensureOwnerVipRecord(licenses, uid, email, params.displayName);

  const canClaimTrial = !hasClaimedTrialBefore(licenses, uid, email);
  const { bestActive, latestInactiveReason } = pickBestActiveLicense(licenses, uid, email);

  if (!bestActive) {
    if (canClaimTrial) {
      const trialRes = claimTrialForGmail({
        uid,
        email,
        displayName: params.displayName,
        sessionNonce,
      });
      if (trialRes.success && trialRes.license) {
        return {
          valid: true,
          hasLicense: true,
          canClaimTrial: false,
          license: trialRes.license,
          message: "Paket Uji Coba Gratis (2 Judul · 2 Minggu) otomatis aktif.",
        };
      }
    }

    return {
      valid: true,
      hasLicense: false,
      canClaimTrial,
      message: latestInactiveReason,
    };
  }

  if (bestActive.activeSessionId === "__SIGNED_OUT__") {
    return {
      valid: false,
      code: "SESSION_REPLACED",
      hasLicense: false,
      canClaimTrial: false,
      message: "Sesi akun Gmail ini telah keluar. Silakan login ulang untuk melanjutkan.",
    };
  }

  if (bestActive.activeSessionId && bestActive.activeSessionId !== sessionNonce) {
    return {
      valid: false,
      code: "SESSION_REPLACED",
      hasLicense: false,
      canClaimTrial: false,
      message:
        "Akun Gmail Anda baru saja login di perangkat atau browser lain. Sesi di perangkat ini otomatis logout.",
    };
  }

  // If brand-new Scalev purchase or Admin VIP record arrived without activeSessionId yet, bind safely
  if (!bestActive.activeSessionId) {
    const idx = licenses.findIndex((l) => l.licenseKey === bestActive.licenseKey);
    if (idx >= 0) {
      licenses[idx].boundUid = uid;
      licenses[idx].activeSessionId = sessionNonce;
      licenses[idx].lastSessionAt = new Date().toISOString();
      licenses[idx].maxDevices = 999;
      writeLicenses(licenses);
      return {
        valid: true,
        hasLicense: true,
        canClaimTrial,
        license: toPublicSummary(licenses[idx]),
      };
    }
  }

  return {
    valid: true,
    hasLicense: true,
    canClaimTrial,
    license: toPublicSummary(bestActive),
  };
}

/**
 * Self-service 14-day Trial claim tied directly to verified Gmail account (1x per Gmail/UID)
 */
export function claimTrialForGmail(params: {
  uid: string;
  email: string;
  displayName?: string;
  sessionNonce: string;
}): {
  success: boolean;
  message: string;
  license?: LicensePublicSummary;
} {
  const uid = String(params.uid || "").trim();
  const email = String(params.email || "").trim().toLowerCase();
  const sessionNonce = String(params.sessionNonce || "").trim();
  const ownerName =
    String(params.displayName || "").trim().slice(0, 120) || email.split("@")[0] || "Mahasiswa";

  if (!uid || !email || !isValidSessionNonce(sessionNonce)) {
    return { success: false, message: "Sesi Gmail tidak valid untuk klaim Uji Coba." };
  }

  const licenses = readLicenses();
  if (hasClaimedTrialBefore(licenses, uid, email)) {
    return {
      success: false,
      message:
        "Akun Gmail ini sudah pernah mengklaim Uji Coba Gratis 2 Minggu. Upgrade ke paket Reguler (Rp 99.000) atau VIP (Rp 199.000).",
    };
  }

  const trialRecord = generateNewLicenseKey({
    ownerName,
    ownerEmail: email,
    tier: "trial",
    durationDays: 14,
    maxProjects: 2,
    allowExport: false,
    provider: "manual",
    notes: "Uji Coba Gratis 2 Minggu (Login Gmail)",
  });

  const updated = readLicenses();
  const idx = updated.findIndex((l) => l.licenseKey === trialRecord.licenseKey);
  if (idx >= 0) {
    updated[idx].boundUid = uid;
    updated[idx].activeSessionId = sessionNonce;
    updated[idx].lastSessionAt = new Date().toISOString();
    updated[idx].maxDevices = 999;
    writeLicenses(updated);
    return {
      success: true,
      message: "Paket Uji Coba Gratis (2 Judul · 2 Minggu) berhasil diaktifkan pada akun Gmail Anda!",
      license: toPublicSummary(updated[idx]),
    };
  }

  return {
    success: true,
    message: "Paket Uji Coba Gratis berhasil diaktifkan!",
    license: toPublicSummary(trialRecord),
  };
}

/**
 * Redeem / link a purchased AD-... license key (e.g. if bought using a different checkout email) to current Gmail UID
 */
export function redeemKeyForGmail(params: {
  uid: string;
  email: string;
  displayName?: string;
  licenseKey: string;
  sessionNonce: string;
}): {
  success: boolean;
  message: string;
  license?: LicensePublicSummary;
} {
  const uid = String(params.uid || "").trim();
  const email = String(params.email || "").trim().toLowerCase();
  const normalizedKey = String(params.licenseKey || "").trim().toUpperCase();
  const sessionNonce = String(params.sessionNonce || "").trim();

  if (!uid || !email || !normalizedKey || !isValidSessionNonce(sessionNonce)) {
    return { success: false, message: "Kode lisensi dan sesi Gmail yang valid wajib disertakan." };
  }

  const licenses = readLicenses();
  let idx = licenses.findIndex((l) => l.licenseKey.toUpperCase() === normalizedKey);
  if (idx === -1) {
    const statelessCheck = parseAndVerifyStatelessLicenseKey(normalizedKey, {
      ownerName: params.displayName,
      ownerEmail: email,
      provider: "scalev",
    });
    if (statelessCheck.isStatelessFormat) {
      if (!statelessCheck.valid || !statelessCheck.record) {
        return {
          success: false,
          message: statelessCheck.error || "Kode lisensi mandiri tidak valid.",
        };
      }
      licenses.unshift(statelessCheck.record);
      idx = 0;
    } else {
      return { success: false, message: "Kode lisensi tidak ditemukan dalam sistem resmi." };
    }
  }

  const record = licenses[idx];
  if (record.revoked) {
    return {
      success: false,
      message:
        record.revokedReason ||
        "Kode lisensi ini telah diblokir/dicabut karena pelanggaran atau pengembalian dana.",
    };
  }

  if (record.expiresAt && new Date(record.expiresAt).getTime() <= Date.now()) {
    return {
      success: false,
      message: "Masa berlaku kode lisensi ini telah berakhir.",
    };
  }

  if (record.boundUid && record.boundUid !== uid) {
    return {
      success: false,
      message:
        "Kode lisensi ini sudah tertaut ke akun Gmail lain dan tidak dapat diklaim ulang di akun berbeda.",
    };
  }

  const eff = getEffectivePlanFields(record);
  const now = new Date().toISOString();
  record.boundUid = uid;
  record.activeSessionId = sessionNonce;
  record.lastSessionAt = now;
  record.maxDevices = 999;
  record.maxProjects = eff.maxProjects;
  record.allowExport = eff.allowExport;
  record.registeredProjectIds = eff.registeredProjectIds;
  if (params.displayName && (!record.ownerName || record.ownerName === "Pembeli Resmi")) {
    record.ownerName = params.displayName.trim().slice(0, 120);
  }
  licenses[idx] = record;
  writeLicenses(licenses);

  const summary = toPublicSummary(record);
  return {
    success: true,
    message: `Paket ${getPlanDefaults(summary.tier).name} berhasil ditautkan ke akun Gmail ${email}!`,
    license: summary,
  };
}

/**
 * Authoritative API request guard for Gmail SaaS sessions
 */
export function verifyGmailSessionToken(params: {
  uid: string;
  email: string;
  sessionNonce: string;
}): {
  valid: boolean;
  code?: "SESSION_REPLACED" | "LICENSE_REQUIRED";
  error?: string;
  license?: LicensePublicSummary;
} {
  const uid = String(params.uid || "").trim();
  const email = String(params.email || "").trim().toLowerCase();
  const sessionNonce = String(params.sessionNonce || "").trim();

  if (!uid || !email || !isValidSessionNonce(sessionNonce)) {
    return {
      valid: false,
      code: "SESSION_REPLACED",
      error: "Header sesi login tidak lengkap. Silakan masuk ulang dengan Gmail.",
    };
  }

  let licenses = readLicenses();
  licenses = ensureOwnerVipRecord(licenses, uid, email);
  const { bestActive, latestInactiveReason } = pickBestActiveLicense(licenses, uid, email);

  if (!bestActive) {
    return {
      valid: false,
      code: "LICENSE_REQUIRED",
      error:
        latestInactiveReason ||
        "Akun Gmail Anda belum memiliki paket aktif (Uji Coba, Reguler, atau VIP).",
    };
  }

  if (
    bestActive.activeSessionId === "__SIGNED_OUT__" ||
    (bestActive.activeSessionId && bestActive.activeSessionId !== sessionNonce)
  ) {
    return {
      valid: false,
      code: "SESSION_REPLACED",
      error:
        "Sesi Anda telah digantikan karena akun Gmail yang sama login di perangkat/browser lain.",
    };
  }

  return {
    valid: true,
    license: toPublicSummary(bestActive),
  };
}

/**
 * Explicit sign-out cleanup so stale tabs cannot reuse an old sessionNonce
 */
export function clearGmailSession(params: {
  uid: string;
  sessionNonce?: string;
}): void {
  const uid = String(params.uid || "").trim();
  const sessionNonce = String(params.sessionNonce || "").trim();
  if (!uid) return;

  const licenses = readLicenses();
  let changed = false;
  for (let i = 0; i < licenses.length; i++) {
    const rec = licenses[i];
    if (rec.boundUid === uid && (!sessionNonce || rec.activeSessionId === sessionNonce)) {
      rec.activeSessionId = "__SIGNED_OUT__";
      changed = true;
    }
  }
  if (changed) {
    writeLicenses(licenses);
  }
}
