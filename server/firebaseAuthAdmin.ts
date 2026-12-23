import fs from "fs";
import path from "path";
import { initializeApp, getApps, getApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

export const AUTHORIZED_ADMIN_EMAIL =
  (process.env.FIREBASE_ADMIN_EMAIL || "sungfisio@gmail.com").trim().toLowerCase();

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  try {
    const configPath = path.resolve(process.cwd(), "firebase-applet-config.json");
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, "utf-8");
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (!parsed.projectId || parsed.projectId === "remixed-project-id") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getFirebaseAdminAuth() {
  const cfg = loadFirebaseConfig();
  if (!cfg?.projectId) {
    throw new Error("Firebase belum dikonfigurasi (firebase-applet-config.json tidak ditemukan atau masih placeholder).");
  }
  const app = getApps().length
    ? getApp()
    : initializeApp({
        projectId: cfg.projectId,
      });
  return getAuth(app);
}

/**
 * Verifies a Firebase ID Token cryptographically (no IAM required).
 * Ensures the caller is signed in with verified authorized admin email.
 */
export async function verifyFirebaseAdminToken(authHeader?: string): Promise<{
  valid: boolean;
  uid?: string;
  email?: string;
  error?: string;
}> {
  const raw = (authHeader || "").trim();
  const token = raw.toLowerCase().startsWith("bearer ") ? raw.slice(7).trim() : raw;
  if (!token) {
    return {
      valid: false,
      error: "Token autentikasi Firebase Admin tidak ditemukan.",
    };
  }

  try {
    const auth = getFirebaseAdminAuth();
    const decoded = await auth.verifyIdToken(token);
    const email = (decoded.email || "").toLowerCase();

    if (!decoded.email_verified || email !== AUTHORIZED_ADMIN_EMAIL) {
      return {
        valid: false,
        error: "Akses ditolak: Akun Google ini bukan pemilik resmi terverifikasi.",
      };
    }

    return {
      valid: true,
      uid: decoded.uid,
      email,
    };
  } catch (err: any) {
    return {
      valid: false,
      error: `Verifikasi Firebase ID Token gagal: ${err?.message || "Token tidak valid atau kedaluwarsa."}`,
    };
  }
}

/**
 * Verifies any verified Google/Gmail Firebase ID Token cryptographically (no IAM required).
 * Used for SaaS user login, single-session checks, trial claims, and API access.
 */
export async function verifyFirebaseUserToken(authHeader?: string): Promise<{
  valid: boolean;
  uid?: string;
  email?: string;
  name?: string;
  idToken?: string;
  error?: string;
}> {
  const raw = (authHeader || "").trim();
  const token = raw.toLowerCase().startsWith("bearer ") ? raw.slice(7).trim() : raw;
  if (!token) {
    return {
      valid: false,
      error: "Silakan masuk dengan akun Gmail terlebih dahulu.",
    };
  }

  try {
    const auth = getFirebaseAdminAuth();
    const decoded = await auth.verifyIdToken(token);
    const email = (decoded.email || "").trim().toLowerCase();

    if (!decoded.email_verified || !email) {
      return {
        valid: false,
        error: "Akun Gmail harus terverifikasi untuk mengakses layanan.",
      };
    }

    const displayName =
      typeof decoded.name === "string" && decoded.name.trim()
        ? decoded.name.trim().slice(0, 120)
        : email.split("@")[0];

    return {
      valid: true,
      uid: decoded.uid,
      email,
      name: displayName,
      idToken: token,
    };
  } catch (err: any) {
    return {
      valid: false,
      error: `Sesi login Gmail tidak valid atau kedaluwarsa: ${err?.message || "Silakan masuk ulang."}`,
    };
  }
}

function readFsString(field: any): string | undefined {
  return typeof field?.stringValue === "string" ? field.stringValue : undefined;
}

function readFsBool(field: any): boolean | undefined {
  return typeof field?.booleanValue === "boolean" ? field.booleanValue : undefined;
}

function readFsInt(field: any): number | undefined {
  if (field?.integerValue !== undefined) {
    const n = Number(field.integerValue);
    return Number.isFinite(n) ? n : undefined;
  }
  if (field?.doubleValue !== undefined) {
    const n = Number(field.doubleValue);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function readFsStringArray(field: any): string[] {
  const values = field?.arrayValue?.values;
  if (!Array.isArray(values)) return [];
  return values
    .map((v: any) => readFsString(v))
    .filter((s): s is string => typeof s === "string" && s.length > 0);
}

/**
 * Queries the user's own /licenses documents from Cloud Firestore REST API using
 * their verified Firebase ID token (strictly enforced by firestore.rules).
 */
export async function fetchUserLicensesFromFirestore(params: {
  idToken: string;
  email: string;
}): Promise<
  Array<{
    licenseKey: string;
    ownerName: string;
    ownerEmail: string;
    ownerPhone?: string;
    tier: any;
    maxDevices: number;
    maxProjects?: number;
    allowExport?: boolean;
    boundDeviceIds?: string[];
    expiresAt?: string | null;
    revoked: boolean;
    revokedReason?: string;
    notes?: string;
    provider?: any;
    externalOrderId?: string;
    createdAt?: string;
  }>
> {
  const cfg = loadFirebaseConfig();
  if (!cfg?.projectId || !cfg?.firestoreDatabaseId || !params.idToken || !params.email) {
    return [];
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:runQuery`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.idToken}`,
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "licenses" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "ownerEmail" },
              op: "EQUAL",
              value: { stringValue: params.email.trim().toLowerCase() },
            },
          },
          limit: 20,
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      console.warn(
        `[fetchUserLicensesFromFirestore] Firestore REST query returned ${res.status}`
      );
      return [];
    }

    const rows = (await res.json()) as Array<{ document?: { name?: string; fields?: Record<string, any> } }>;
    if (!Array.isArray(rows)) return [];

    const parsed: any[] = [];
    for (const row of rows) {
      const docObj = row?.document;
      if (!docObj?.fields) continue;
      const f = docObj.fields;
      const docId = docObj.name ? docObj.name.split("/").pop() || "" : "";
      const licenseKey = readFsString(f.licenseKey) || docId;
      if (!licenseKey) continue;

      parsed.push({
        licenseKey,
        ownerName: readFsString(f.ownerName) || "Pembeli Resmi",
        ownerEmail: (readFsString(f.ownerEmail) || params.email).toLowerCase(),
        ownerPhone: readFsString(f.ownerPhone),
        tier: readFsString(f.tier) || "reguler",
        maxDevices: readFsInt(f.maxDevices) ?? 999,
        maxProjects: readFsInt(f.maxProjects),
        allowExport: readFsBool(f.allowExport),
        boundDeviceIds: readFsStringArray(f.boundDeviceIds),
        expiresAt: readFsString(f.expiresAt) || f.expiresAt?.timestampValue || null,
        revoked: Boolean(readFsBool(f.revoked)),
        revokedReason: readFsString(f.revokedReason),
        notes: readFsString(f.notes),
        provider: readFsString(f.provider) || "manual",
        externalOrderId: readFsString(f.externalOrderId),
        createdAt: readFsString(f.createdAt) || f.createdAt?.timestampValue,
      });
    }

    return parsed;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}
