import {
  LicenseTier,
  getPlanDefaults,
  normalizeLicenseTier,
} from "../../shared/licensePlans.ts";
import { auth } from "../firebase.ts";

export type { LicenseTier };

/**
 * Client-side Anti-Piracy License Manager & Hardware ID (HWID) Binder
 * Supports Browser Web SaaS (Gmail + Single Active Session) and Desktop .EXE (Electron / Tauri IPC bridge)
 */

const LICENSE_STORAGE_KEY = "asisten_dosen_license_cert_v1";
const DEVICE_ID_STORAGE_KEY = "asisten_dosen_device_hwid_v1";
const SAAS_SESSION_NONCE_KEY = "asisten_dosen_saas_session_nonce_v1";

export const SESSION_REPLACED_EVENT = "asisten-session-replaced";

export function dispatchSessionReplacedEvent(message?: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(SESSION_REPLACED_EVENT, {
      detail: { message },
    })
  );
}

export function getSaasSessionNonce(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(SAAS_SESSION_NONCE_KEY) || "";
  } catch {
    return "";
  }
}

export function createSaasSessionNonce(): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, "")
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  const nonce = `SESS_${rand}`.slice(0, 64);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(SAAS_SESSION_NONCE_KEY, nonce);
    } catch {
      // Ignore storage error
    }
  }
  return nonce;
}

export function getOrCreateSaasSessionNonce(): string {
  const existing = getSaasSessionNonce();
  if (existing && existing.length >= 8 && /^[a-zA-Z0-9_-]+$/.test(existing)) {
    return existing;
  }
  return createSaasSessionNonce();
}

export function clearSaasSessionNonce(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(SAAS_SESSION_NONCE_KEY);
  } catch {
    // Ignore storage error
  }
}

/**
 * Returns the configured remote Cloud License Server base URL (used in buyer .EXE builds),
 * or empty string for same-origin web hosting.
 */
export function getApiBaseUrl(): string {
  try {
    const raw = (import.meta as any)?.env?.VITE_LICENSE_SERVER_URL || "";
    return String(raw).trim().replace(/\/+$/, "");
  } catch {
    return "";
  }
}

export function buildApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

function sanitizeHttpUrl(raw?: string): string {
  const val = String(raw || "").trim();
  if (!val) return "";
  try {
    const parsed = new URL(val);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return "";
}

const DEFAULT_SCALEV_URL_REGULER = "https://asisten-dosen.myscalev.com/p/reguler";
const DEFAULT_SCALEV_URL_VIP = "https://asisten-dosen.myscalev.com/p/vip";

export function getSaasCheckoutUrls(): {
  regulerUrl: string;
  vipUrl: string;
  whatsappUrl: string;
} {
  try {
    const env = (import.meta as any)?.env || {};
    const regulerUrl =
      sanitizeHttpUrl(env.VITE_SCALEV_URL_REGULER) || DEFAULT_SCALEV_URL_REGULER;
    const vipUrl =
      sanitizeHttpUrl(env.VITE_SCALEV_URL_VIP) || DEFAULT_SCALEV_URL_VIP;
    const rawWa = String(env.VITE_SELLER_WHATSAPP || "").replace(/[^\d]/g, "");
    const whatsappUrl = rawWa
      ? `https://wa.me/${rawWa.startsWith("0") ? `62${rawWa.slice(1)}` : rawWa}?text=${encodeURIComponent(
          "Halo Admin Asisten Skripsi, saya ingin membeli lisensi SaaS Asisten Skripsi."
        )}`
      : "";
    return { regulerUrl, vipUrl, whatsappUrl };
  } catch {
    return {
      regulerUrl: DEFAULT_SCALEV_URL_REGULER,
      vipUrl: DEFAULT_SCALEV_URL_VIP,
      whatsappUrl: "",
    };
  }
}

/**
 * True when packaged as commercial buyer .EXE (hides Seller Keygen & Admin panels)
 */
export function isExeClientMode(): boolean {
  try {
    return String((import.meta as any)?.env?.VITE_EXE_CLIENT_MODE || "").toLowerCase() === "true";
  } catch {
    return false;
  }
}

/**
 * Seller Keygen Web UI is HIDDEN by default on both public Web & buyer .EXE.
 * Only enabled if explicitly compiled with VITE_ENABLE_SELLER_CONSOLE="true".
 */
export function isSellerConsoleEnabled(): boolean {
  try {
    if (isExeClientMode()) return false;
    return (
      String((import.meta as any)?.env?.VITE_ENABLE_SELLER_CONSOLE || "").toLowerCase() === "true"
    );
  } catch {
    return false;
  }
}

export interface ActiveLicenseInfo {
  licenseKey: string;
  certificateToken: string;
  ownerName: string;
  ownerEmail: string;
  tier: LicenseTier;
  maxDevices: number;
  usedDevices: number;
  maxProjects: number;
  usedProjects: number;
  allowExport: boolean;
  expiresAt: string | null;
  verifiedAt: string;
}

/**
 * Generates or retrieves the Hardware/Device ID.
 * When packaged as .EXE with Electron/Tauri preload, reads the real OS Motherboard/Disk UUID.
 */
export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "SERVER-HOST";

  const winAny = window as any;
  if (winAny?.electronAPI?.getMachineIdSync) {
    try {
      const nativeId = winAny.electronAPI.getMachineIdSync();
      if (nativeId) return `EXE-${String(nativeId).slice(0, 16).toUpperCase()}`;
    } catch {
      // Fallback to stored fingerprint
    }
  }
  if (winAny?.__TAURI_MACHINE_ID__) {
    return `EXE-${String(winAny.__TAURI_MACHINE_ID__).slice(0, 16).toUpperCase()}`;
  }

  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing) return existing;

    const nav = window.navigator;
    const screenInfo = `${window.screen?.width || 0}x${window.screen?.height || 0}x${window.screen?.colorDepth || 24}`;
    const rawFingerprint = [
      nav.platform || "Web",
      nav.hardwareConcurrency || 4,
      nav.language || "id",
      screenInfo,
      crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10),
    ].join("|");

    let hash = 0;
    for (let i = 0; i < rawFingerprint.length; i++) {
      hash = (hash << 5) - hash + rawFingerprint.charCodeAt(i);
      hash |= 0;
    }
    const hexHash = Math.abs(hash).toString(16).toUpperCase().padStart(8, "0");
    const randSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    const deviceId = `HWID-${hexHash}-${randSuffix}`;

    localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
    return deviceId;
  } catch {
    return "HWID-SESSION-TEMP";
  }
}

export function getDeviceLabel(): string {
  if (typeof window === "undefined") return "Server";
  const ua = navigator.userAgent;
  let os = "Perangkat";
  if (ua.includes("Windows")) os = "Windows PC";
  else if (ua.includes("Mac")) os = "macOS";
  else if (ua.includes("Android")) os = "Android";
  else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
  else if (ua.includes("Linux")) os = "Linux";

  const isExe = Boolean((window as any)?.electronAPI || (window as any)?.__TAURI__);
  return isExe ? `${os} (Aplikasi .EXE)` : `${os} (Web Browser)`;
}

function decodeCertificatePayload(token: string): {
  licenseKey?: string;
  deviceId?: string;
  tier?: LicenseTier;
  maxProjects?: number;
  allowExport?: boolean;
  expiresAt?: string | null;
} | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const base64 = parts[0].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const jsonStr = atob(padded);
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

export function normalizeActiveLicense(raw: any): ActiveLicenseInfo {
  const tier = normalizeLicenseTier(raw.tier);
  const plan = getPlanDefaults(tier);
  const maxProjects =
    typeof raw.maxProjects === "number" && raw.maxProjects >= 1
      ? raw.maxProjects
      : plan.maxProjects;
  const allowExport =
    tier === "trial"
      ? false
      : typeof raw.allowExport === "boolean"
      ? raw.allowExport
      : plan.allowExport;

  return {
    licenseKey: raw.licenseKey,
    certificateToken: raw.certificateToken || "",
    ownerName: raw.ownerName,
    ownerEmail: raw.ownerEmail,
    tier,
    maxDevices: typeof raw.maxDevices === "number" ? raw.maxDevices : plan.maxDevices,
    usedDevices: typeof raw.usedDevices === "number" ? raw.usedDevices : 1,
    maxProjects,
    usedProjects: typeof raw.usedProjects === "number" ? raw.usedProjects : 0,
    allowExport,
    expiresAt: raw.expiresAt ?? null,
    verifiedAt: raw.verifiedAt || new Date().toISOString(),
  };
}

export function getStoredLicense(): ActiveLicenseInfo | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LICENSE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveLicenseInfo;
    if (!parsed.licenseKey || !parsed.certificateToken) return null;

    const payload = decodeCertificatePayload(parsed.certificateToken);
    const currentDeviceId = getOrCreateDeviceId();
    if (
      !payload ||
      String(payload.licenseKey || "").toUpperCase() !== parsed.licenseKey.toUpperCase() ||
      payload.deviceId !== currentDeviceId
    ) {
      clearStoredLicense();
      return null;
    }

    const exp = payload.expiresAt ?? parsed.expiresAt;
    if (exp && new Date(exp).getTime() < Date.now()) {
      clearStoredLicense();
      return null;
    }

    return normalizeActiveLicense({
      ...parsed,
      tier: payload.tier ?? parsed.tier,
      maxProjects: payload.maxProjects ?? parsed.maxProjects,
      allowExport: payload.allowExport ?? parsed.allowExport,
    });
  } catch {
    return null;
  }
}

export function saveStoredLicense(info: ActiveLicenseInfo): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(info));
  } catch (e) {
    console.error("Failed saving license certificate:", e);
  }
}

export function clearStoredLicense(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(LICENSE_STORAGE_KEY);
  } catch (e) {
    console.error("Failed clearing license certificate:", e);
  }
}

export async function claimTrialOnServer(params: {
  ownerName: string;
  ownerEmail: string;
}): Promise<{
  success: boolean;
  message: string;
  licenseInfo?: ActiveLicenseInfo;
}> {
  try {
    const deviceId = getOrCreateDeviceId();
    const deviceLabel = getDeviceLabel();

    const res = await fetch(buildApiUrl("/api/license/claim-trial"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ownerName: params.ownerName.trim(),
        ownerEmail: params.ownerEmail.trim(),
        deviceId,
        deviceLabel,
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.success || !data.license) {
      return {
        success: false,
        message: data.message || data.error || "Gagal mengaktifkan Uji Coba Gratis.",
      };
    }

    const licenseInfo = normalizeActiveLicense({
      ...data.license,
      certificateToken: data.certificateToken,
      verifiedAt: new Date().toISOString(),
    });

    saveStoredLicense(licenseInfo);
    return {
      success: true,
      message: data.message,
      licenseInfo,
    };
  } catch (err: any) {
    return {
      success: false,
      message: "Tidak dapat menghubungi server lisensi: " + (err?.message || "Koneksi terputus"),
    };
  }
}

export async function activateLicenseOnServer(params: {
  licenseKey: string;
  ownerName?: string;
  ownerEmail?: string;
}): Promise<{
  success: boolean;
  message: string;
  licenseInfo?: ActiveLicenseInfo;
}> {
  try {
    const deviceId = getOrCreateDeviceId();
    const deviceLabel = getDeviceLabel();

    const res = await fetch(buildApiUrl("/api/license/activate"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        licenseKey: params.licenseKey.trim().toUpperCase(),
        deviceId,
        deviceLabel,
        ownerName: params.ownerName,
        ownerEmail: params.ownerEmail,
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return {
        success: false,
        message: data.message || data.error || "Aktivasi lisensi gagal.",
      };
    }

    const licenseInfo = normalizeActiveLicense({
      ...data.license,
      certificateToken: data.certificateToken,
      verifiedAt: new Date().toISOString(),
    });

    saveStoredLicense(licenseInfo);
    return {
      success: true,
      message: data.message,
      licenseInfo,
    };
  } catch (err: any) {
    return {
      success: false,
      message: "Tidak dapat menghubungi server aktivasi lisensi: " + (err?.message || "Koneksi terputus"),
    };
  }
}

export async function verifyLicenseOnServer(): Promise<{
  valid: boolean;
  error?: string;
  licenseInfo?: ActiveLicenseInfo;
}> {
  const stored = getStoredLicense();
  if (!stored) {
    return { valid: false, error: "Belum ada lisensi aktif." };
  }

  try {
    const deviceId = getOrCreateDeviceId();
    const res = await fetch(buildApiUrl("/api/license/verify"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-license-key": stored.licenseKey,
        "x-device-id": deviceId,
        "x-license-token": stored.certificateToken,
      },
      body: JSON.stringify({}),
    });

    const data = await res.json();
    if (!res.ok || !data.valid) {
      clearStoredLicense();
      return {
        valid: false,
        error: data.error || "Lisensi dicabut atau tidak valid.",
      };
    }

    const updated = normalizeActiveLicense({
      ...stored,
      ...data.license,
      verifiedAt: new Date().toISOString(),
    });
    saveStoredLicense(updated);
    return { valid: true, licenseInfo: updated };
  } catch {
    const verifiedTime = new Date(stored.verifiedAt || 0).getTime();
    const OFFLINE_GRACE_MS = 24 * 60 * 60 * 1000;
    const withinGrace =
      Number.isFinite(verifiedTime) && Date.now() - verifiedTime <= OFFLINE_GRACE_MS;

    if (!withinGrace) {
      clearStoredLicense();
      return {
        valid: false,
        error: "Sesi offline habis. Hubungkan ke internet untuk memverifikasi ulang lisensi.",
      };
    }
    return { valid: true, licenseInfo: stored };
  }
}

export async function registerProjectOnServer(projectId: string): Promise<{
  success: boolean;
  code?: string;
  message: string;
  licenseInfo?: ActiveLicenseInfo;
}> {
  if (!isExeClientMode() && auth.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      const sessionNonce = getOrCreateSaasSessionNonce();
      const res = await fetch(buildApiUrl("/api/license/register-project"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
          "x-session-id": sessionNonce,
        },
        body: JSON.stringify({ projectId }),
      });

      const data = await res.json();
      if (res.status === 401 && data?.code === "SESSION_REPLACED") {
        dispatchSessionReplacedEvent(data?.error || data?.message);
        return {
          success: false,
          code: "SESSION_REPLACED",
          message:
            data?.error ||
            "Sesi login Gmail Anda digantikan karena login di perangkat/browser lain.",
        };
      }

      if (!res.ok || !data.success) {
        return {
          success: false,
          code: data.code || "PROJECT_QUOTA_EXCEEDED",
          message: data.message || data.error || "Kuota judul skripsi pada paket Anda telah penuh.",
        };
      }

      const updated = normalizeActiveLicense({
        ...data.license,
        verifiedAt: new Date().toISOString(),
      });
      return {
        success: true,
        message: data.message,
        licenseInfo: updated,
      };
    } catch (err: any) {
      return {
        success: false,
        message: "Gagal menghubungi server untuk memeriksa kuota judul: " + (err?.message || ""),
      };
    }
  }

  const stored = getStoredLicense();
  if (!stored) {
    return {
      success: false,
      code: "LICENSE_REQUIRED",
      message: "Masuk dengan akun Gmail dan pilih paket Uji Coba Gratis, Reguler, atau VIP untuk membuat proyek baru.",
    };
  }

  try {
    const deviceId = getOrCreateDeviceId();
    const res = await fetch(buildApiUrl("/api/license/register-project"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-license-key": stored.licenseKey,
        "x-device-id": deviceId,
        "x-license-token": stored.certificateToken,
      },
      body: JSON.stringify({ projectId }),
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return {
        success: false,
        code: data.code || "PROJECT_QUOTA_EXCEEDED",
        message: data.message || data.error || "Kuota judul skripsi pada paket Anda telah penuh.",
      };
    }

    const updated = normalizeActiveLicense({
      ...stored,
      ...data.license,
      verifiedAt: new Date().toISOString(),
    });
    saveStoredLicense(updated);

    return {
      success: true,
      message: data.message,
      licenseInfo: updated,
    };
  } catch (err: any) {
    return {
      success: false,
      message: "Gagal menghubungi server untuk memeriksa kuota judul: " + (err?.message || ""),
    };
  }
}

export async function deactivateDeviceOnServer(): Promise<{
  success: boolean;
  message: string;
}> {
  const stored = getStoredLicense();
  if (!stored) {
    return { success: false, message: "Tidak ada lisensi aktif." };
  }

  try {
    const deviceId = getOrCreateDeviceId();
    const res = await fetch(buildApiUrl("/api/license/deactivate"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-license-key": stored.licenseKey,
        "x-device-id": deviceId,
      },
      body: JSON.stringify({}),
    });

    const data = await res.json();
    clearStoredLicense();
    return {
      success: Boolean(data.success),
      message: data.message || "Perangkat berhasil dilepas dari lisensi.",
    };
  } catch (err: any) {
    return {
      success: false,
      message: "Gagal melepas perangkat dari server: " + (err?.message || ""),
    };
  }
}
