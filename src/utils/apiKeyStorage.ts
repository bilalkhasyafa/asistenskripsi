import {
  getStoredLicense,
  getOrCreateDeviceId,
  buildApiUrl,
  isExeClientMode,
  getOrCreateSaasSessionNonce,
  dispatchSessionReplacedEvent,
} from "./licenseStorage.ts";
import { auth } from "../firebase.ts";

/**
 * Storage and validation helper for Student Gemini API Key (BYOK - Bring Your Own Key)
 * Allows individual students and executable desktop users to input and manage their own key,
 * while seamlessly falling back to server-side GEMINI_API_KEY if not configured.
 */

const STORAGE_KEY = "asisten_dosen_user_gemini_key";

export function getUserApiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function setUserApiKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch (e) {
    console.error("Failed to save API key to localStorage:", e);
  }
}

export function removeUserApiKey(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) {
    console.error("Failed to remove API key from localStorage:", e);
  }
}

export function hasUserApiKey(): boolean {
  return getUserApiKey().length > 0;
}

/**
 * Fetch wrapper that automatically injects:
 * 1. Student's custom Gemini API key ('x-gemini-api-key') if configured
 * 2. Web SaaS Gmail Firebase Bearer token + single-session nonce ('Authorization', 'x-session-id')
 * 3. Or .EXE Hardware-bound License Credentials ('x-license-key', 'x-device-id', 'x-license-token')
 */
export async function apiFetch(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const userKey = getUserApiKey();
  const license = getStoredLicense();
  const deviceId = getOrCreateDeviceId();
  const headers = new Headers(options.headers || {});

  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  if (userKey) {
    headers.set("x-gemini-api-key", userKey);
  }

  if (!isExeClientMode() && auth.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      headers.set("Authorization", `Bearer ${idToken}`);
      headers.set("x-session-id", getOrCreateSaasSessionNonce());
    } catch {
      // Fallback to stored license headers if token fetch fails
    }
  } else if (license) {
    headers.set("x-license-key", license.licenseKey);
    headers.set("x-device-id", deviceId);
    headers.set("x-license-token", license.certificateToken);
  }

  const response = await fetch(buildApiUrl(endpoint), {
    ...options,
    headers,
  });

  if (response.status === 401) {
    try {
      const cloned = response.clone();
      const errBody = await cloned.json();
      if (errBody?.code === "SESSION_REPLACED") {
        dispatchSessionReplacedEvent(errBody?.error);
      }
    } catch {
      // Ignore non-JSON error
    }
  }

  return response;
}

/**
 * Validate Gemini API Key against server endpoint
 */
export async function validateApiKeyOnServer(apiKey: string): Promise<{
  valid: boolean;
  message: string;
  error?: string;
}> {
  try {
    const res = await fetch(buildApiUrl("/api/validate-api-key"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ apiKey: apiKey.trim() }),
    });

    const data = await res.json();
    if (res.ok && data.valid) {
      return { valid: true, message: data.message || "API Key valid dan siap digunakan!" };
    }
    return {
      valid: false,
      message: data.error || "API Key tidak valid atau kuota tidak mencukupi.",
      error: data.error,
    };
  } catch (err: any) {
    return {
      valid: false,
      message: "Gagal menghubungkan ke server validasi: " + (err?.message || "Koneksi bermasalah"),
      error: err?.message,
    };
  }
}
