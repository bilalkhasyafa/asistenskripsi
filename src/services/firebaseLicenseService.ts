import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  orderBy,
  query,
  where,
  limit,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { db, auth, OperationType, handleFirestoreError } from "../firebase.ts";
import {
  ActiveLicenseInfo,
  buildApiUrl,
  normalizeActiveLicense,
} from "../utils/licenseStorage.ts";
import {
  LicenseTier,
  getPlanDefaults,
  normalizeLicenseTier,
} from "../../shared/licensePlans.ts";

export type { LicenseTier };
export type LicenseProvider = "manual" | "mayar" | "lynk" | "scalev";
export type TerminalAction =
  | "generate"
  | "revoke"
  | "unrevoke"
  | "reset-devices"
  | "sync"
  | "list";

export interface FirestoreLicenseRecord {
  licenseKey: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
  tier: LicenseTier;
  maxDevices: number;
  maxProjects?: number;
  allowExport?: boolean;
  boundDeviceIds: string[];
  revoked: boolean;
  revokedReason?: string;
  notes?: string;
  provider: LicenseProvider;
  externalOrderId?: string;
  expiresAt?: string;
  adminUid: string;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface FirestoreTerminalLog {
  id: string;
  command: string;
  action: TerminalAction;
  targetKey?: string;
  summary: string;
  adminUid: string;
  adminEmail: string;
  createdAt?: Timestamp | null;
}

const LICENSE_KEY_PATTERN = /^[A-Z0-9-]+$/;
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

function sanitizeString(value: unknown, maxLength: number): string {
  return String(value ?? "").trim().slice(0, maxLength);
}

function validateLicenseKeyFormat(key: string): string {
  const normalized = sanitizeString(key, 64).toUpperCase();
  if (normalized.length < 8 || !LICENSE_KEY_PATTERN.test(normalized)) {
    throw new Error("Format kode lisensi tidak valid (hanya A-Z, 0-9, dan tanda hubung).");
  }
  return normalized;
}

/**
 * Subscribe to real-time Firestore license registry (call ONLY when authReady && isAdmin)
 */
export function subscribeToLicenses(
  onData: (records: FirestoreLicenseRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = "licenses";
  const q = query(collection(db, path), orderBy("createdAt", "desc"), limit(200));

  return onSnapshot(
    q,
    (snapshot) => {
      const records: FirestoreLicenseRecord[] = snapshot.docs.map((d) => {
        const data = d.data() as FirestoreLicenseRecord;
        return {
          ...data,
          licenseKey: data.licenseKey || d.id,
          boundDeviceIds: Array.isArray(data.boundDeviceIds) ? data.boundDeviceIds : [],
        };
      });
      onData(records);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export const LICENSE_TIER_PRIORITY: Record<LicenseTier, number> = {
  vip: 6,
  campus: 5,
  duo: 4,
  personal: 3,
  reguler: 2,
  trial: 1,
};

function parseFirestoreExpiresIso(expiresAt: unknown): string | null {
  if (!expiresAt) return null;
  if (typeof expiresAt === "string") {
    const trimmed = expiresAt.trim();
    return trimmed ? trimmed : null;
  }
  if (typeof (expiresAt as Timestamp)?.toDate === "function") {
    return (expiresAt as Timestamp).toDate().toISOString();
  }
  return null;
}

/**
 * Selects the highest-tier active (non-revoked, non-expired) license from Firestore records
 */
export function pickBestActiveFirestoreLicense(
  records: FirestoreLicenseRecord[]
): ActiveLicenseInfo | null {
  const now = Date.now();
  const active: Array<{
    record: FirestoreLicenseRecord;
    tier: LicenseTier;
    expiresIso: string | null;
  }> = [];

  for (const r of records) {
    if (!r || !r.licenseKey || r.revoked) continue;
    const expiresIso = parseFirestoreExpiresIso(r.expiresAt);
    if (expiresIso) {
      const expMs = new Date(expiresIso).getTime();
      if (Number.isFinite(expMs) && expMs <= now) continue;
    }
    const tier = normalizeLicenseTier(r.tier);
    active.push({ record: r, tier, expiresIso });
  }

  if (active.length === 0) return null;

  active.sort((a, b) => {
    const prioDiff = LICENSE_TIER_PRIORITY[b.tier] - LICENSE_TIER_PRIORITY[a.tier];
    if (prioDiff !== 0) return prioDiff;

    const expA = a.expiresIso ? new Date(a.expiresIso).getTime() : Number.MAX_SAFE_INTEGER;
    const expB = b.expiresIso ? new Date(b.expiresIso).getTime() : Number.MAX_SAFE_INTEGER;
    if (expB !== expA) return expB - expA;

    const createdA =
      a.record.createdAt && typeof (a.record.createdAt as Timestamp).toDate === "function"
        ? (a.record.createdAt as Timestamp).toDate().getTime()
        : typeof a.record.createdAt === "string"
        ? new Date(a.record.createdAt).getTime()
        : 0;
    const createdB =
      b.record.createdAt && typeof (b.record.createdAt as Timestamp).toDate === "function"
        ? (b.record.createdAt as Timestamp).toDate().getTime()
        : typeof b.record.createdAt === "string"
        ? new Date(b.record.createdAt).getTime()
        : 0;
    return createdB - createdA;
  });

  const winner = active[0];
  return normalizeActiveLicense({
    licenseKey: winner.record.licenseKey,
    ownerName: winner.record.ownerName || "Pembeli Resmi",
    ownerEmail: winner.record.ownerEmail || "",
    tier: winner.tier,
    maxDevices: winner.record.maxDevices,
    usedDevices: Array.isArray(winner.record.boundDeviceIds)
      ? winner.record.boundDeviceIds.length
      : 1,
    maxProjects: winner.record.maxProjects,
    usedProjects: 0,
    allowExport: winner.record.allowExport,
    expiresAt: winner.expiresIso,
    verifiedAt: new Date().toISOString(),
  });
}

/**
 * Fetches all license documents matching the verified Gmail user's email directly from Cloud Firestore
 */
export async function fetchUserLicensesFromFirestoreClient(
  email: string
): Promise<FirestoreLicenseRecord[]> {
  const normalizedEmail = sanitizeString(email, 160).toLowerCase();
  if (!normalizedEmail) return [];

  const path = "licenses";
  const q = query(
    collection(db, path),
    where("ownerEmail", "==", normalizedEmail),
    limit(20)
  );

  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => {
      const data = d.data() as FirestoreLicenseRecord;
      return {
        ...data,
        licenseKey: data.licenseKey || d.id,
        boundDeviceIds: Array.isArray(data.boundDeviceIds) ? data.boundDeviceIds : [],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Real-time Firestore listener for licenses owned by the signed-in Gmail user (call ONLY when authReady && emailVerified)
 */
export function subscribeToUserLicenses(
  email: string,
  onData: (records: FirestoreLicenseRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const normalizedEmail = sanitizeString(email, 160).toLowerCase();
  if (!normalizedEmail) return () => {};

  const path = "licenses";
  const q = query(
    collection(db, path),
    where("ownerEmail", "==", normalizedEmail),
    limit(20)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const records: FirestoreLicenseRecord[] = snapshot.docs.map((d) => {
        const data = d.data() as FirestoreLicenseRecord;
        return {
          ...data,
          licenseKey: data.licenseKey || d.id,
          boundDeviceIds: Array.isArray(data.boundDeviceIds) ? data.boundDeviceIds : [],
        };
      });
      onData(records);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/**
 * Subscribe to real-time Firebase Private Terminal command logs (call ONLY when authReady && isAdmin)
 */
export function subscribeToTerminalLogs(
  onData: (logs: FirestoreTerminalLog[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = "terminalLogs";
  const q = query(collection(db, path), orderBy("createdAt", "desc"), limit(40));

  return onSnapshot(
    q,
    (snapshot) => {
      const logs: FirestoreTerminalLog[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<FirestoreTerminalLog, "id">),
      }));
      onData(logs);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/**
 * Write an immutable audit entry to Firestore /terminalLogs/{logId}
 */
export async function appendTerminalLog(params: {
  command: string;
  action: TerminalAction;
  targetKey?: string;
  summary: string;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.email || !SAFE_ID_PATTERN.test(currentUser.uid)) {
    return;
  }

  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `terminalLogs/${logId}`;

  const payload: Record<string, unknown> = {
    command: sanitizeString(params.command, 300) || params.action,
    action: params.action,
    summary: sanitizeString(params.summary, 500) || "Selesai",
    adminUid: currentUser.uid,
    adminEmail: sanitizeString(currentUser.email, 160),
    createdAt: serverTimestamp(),
  };

  if (params.targetKey) {
    payload.targetKey = sanitizeString(params.targetKey, 64);
  }

  try {
    await setDoc(doc(db, "terminalLogs", logId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

/**
 * Generate an HMAC-signed license via authenticated server endpoint, then persist in Firestore
 */
export async function issueLicenseViaFirebaseTerminal(params: {
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
  tier: LicenseTier;
  durationDays: number | null;
  notes?: string;
  rawCommand?: string;
}): Promise<FirestoreLicenseRecord> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("Silakan login dengan akun Google Admin terlebih dahulu.");
  }

  const ownerName = sanitizeString(params.ownerName, 120);
  const ownerEmail = sanitizeString(params.ownerEmail, 160).toLowerCase();
  if (!ownerName || ownerEmail.length < 3 || !ownerEmail.includes("@")) {
    throw new Error("Nama pembeli dan alamat email valid wajib diisi.");
  }

  const idToken = await currentUser.getIdToken();
  const res = await fetch(buildApiUrl("/api/license/firebase/generate"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      ownerName,
      ownerEmail,
      ownerPhone: params.ownerPhone ? sanitizeString(params.ownerPhone, 32) : undefined,
      tier: params.tier,
      durationDays: params.durationDays,
      notes: params.notes ? sanitizeString(params.notes, 500) : undefined,
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.success || !data.license) {
    throw new Error(data.error || "Server menolak penerbitan lisensi.");
  }

  const generated = data.license;
  const licenseKey = validateLicenseKeyFormat(generated.licenseKey);
  const planDefaults = getPlanDefaults(generated.tier);
  const maxDevices = Math.min(Math.max(Number(generated.maxDevices) || planDefaults.maxDevices, 1), 10);
  const maxProjects = Math.min(
    Math.max(Number(generated.maxProjects) || planDefaults.maxProjects, 1),
    50
  );
  const allowExport =
    generated.tier === "trial"
      ? false
      : typeof generated.allowExport === "boolean"
      ? generated.allowExport
      : planDefaults.allowExport;

  const firestoreDoc: Record<string, unknown> = {
    licenseKey,
    ownerName: sanitizeString(generated.ownerName, 120),
    ownerEmail: sanitizeString(generated.ownerEmail, 160).toLowerCase(),
    tier: generated.tier as LicenseTier,
    maxDevices,
    maxProjects,
    allowExport,
    boundDeviceIds: [],
    revoked: false,
    provider: "manual" as LicenseProvider,
    adminUid: currentUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (generated.ownerPhone) {
    firestoreDoc.ownerPhone = sanitizeString(generated.ownerPhone, 32);
  }
  if (generated.expiresAt) {
    firestoreDoc.expiresAt = sanitizeString(generated.expiresAt, 64);
  }
  if (generated.notes || params.notes) {
    firestoreDoc.notes = sanitizeString(params.notes || generated.notes, 500);
  }

  const docPath = `licenses/${licenseKey}`;
  try {
    await setDoc(doc(db, "licenses", licenseKey), firestoreDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }

  await appendTerminalLog({
    command:
      params.rawCommand ||
      `generate --name "${ownerName}" --email "${ownerEmail}" --tier ${generated.tier}`,
    action: "generate",
    targetKey: licenseKey,
    summary: `Lisensi ${licenseKey} diterbitkan untuk ${ownerName} (${generated.tier}, ${maxProjects} judul, ${
      allowExport ? "ekspor aktif" : "tanpa ekspor"
    }).`,
  });

  return {
    ...(firestoreDoc as unknown as FirestoreLicenseRecord),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Revoke or unrevoke a license in Firestore and mirror immediately to server runtime
 */
export async function toggleRevokeInFirestore(params: {
  licenseKey: string;
  revoke: boolean;
  reason?: string;
  rawCommand?: string;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error("Autentikasi Admin diperlukan.");

  const licenseKey = validateLicenseKeyFormat(params.licenseKey);
  const revokedReason = params.revoke
    ? sanitizeString(
        params.reason || "Diblokir oleh pemilik via Terminal Privat Firebase.",
        300
      )
    : "";

  const docPath = `licenses/${licenseKey}`;
  try {
    await updateDoc(doc(db, "licenses", licenseKey), {
      revoked: Boolean(params.revoke),
      revokedReason,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }

  const idToken = await currentUser.getIdToken();
  await fetch(buildApiUrl("/api/license/firebase/revoke"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      licenseKey,
      revoke: Boolean(params.revoke),
      reason: revokedReason,
    }),
  }).catch(() => {});

  await appendTerminalLog({
    command:
      params.rawCommand ||
      `${params.revoke ? "revoke" : "unrevoke"} --key ${licenseKey}`,
    action: params.revoke ? "revoke" : "unrevoke",
    targetKey: licenseKey,
    summary: params.revoke
      ? `Lisensi ${licenseKey} diblokir.`
      : `Blokir lisensi ${licenseKey} dibuka kembali.`,
  });
}

/**
 * Reset bound HWID devices in Firestore and mirror immediately to server runtime
 */
export async function resetDevicesInFirestore(params: {
  licenseKey: string;
  rawCommand?: string;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error("Autentikasi Admin diperlukan.");

  const licenseKey = validateLicenseKeyFormat(params.licenseKey);
  const docPath = `licenses/${licenseKey}`;
  try {
    await updateDoc(doc(db, "licenses", licenseKey), {
      boundDeviceIds: [],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }

  const idToken = await currentUser.getIdToken();
  await fetch(buildApiUrl("/api/license/firebase/reset-devices"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ licenseKey }),
  }).catch(() => {});

  await appendTerminalLog({
    command: params.rawCommand || `reset-devices --key ${licenseKey}`,
    action: "reset-devices",
    targetKey: licenseKey,
    summary: `Slot perangkat HWID untuk ${licenseKey} berhasil direset menjadi 0.`,
  });
}

/**
 * Delete a license document from Firestore (Admin only)
 */
export async function deleteLicenseFromFirestore(licenseKey: string): Promise<void> {
  const normalizedKey = validateLicenseKeyFormat(licenseKey);
  const docPath = `licenses/${normalizedKey}`;
  try {
    await deleteDoc(doc(db, "licenses", normalizedKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

/**
 * Sync authoritative Firestore license list into Express server runtime registry
 */
export async function syncLicensesToServer(
  records: FirestoreLicenseRecord[],
  writeAuditLog = false
): Promise<{ syncedCount: number; totalServerCount: number }> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error("Autentikasi Admin diperlukan.");

  const idToken = await currentUser.getIdToken();
  const payload = records.map((r) => ({
    licenseKey: r.licenseKey,
    ownerName: r.ownerName,
    ownerEmail: r.ownerEmail,
    ownerPhone: r.ownerPhone,
    tier: r.tier,
    maxDevices: r.maxDevices,
    maxProjects: r.maxProjects,
    allowExport: r.allowExport,
    boundDeviceIds: r.boundDeviceIds || [],
    expiresAt: r.expiresAt || null,
    revoked: Boolean(r.revoked),
    revokedReason: r.revokedReason,
    notes: r.notes,
    provider: r.provider || "manual",
    externalOrderId: r.externalOrderId,
    createdAt:
      r.createdAt && typeof (r.createdAt as Timestamp).toDate === "function"
        ? (r.createdAt as Timestamp).toDate().toISOString()
        : typeof r.createdAt === "string"
        ? r.createdAt
        : undefined,
  }));

  const res = await fetch(buildApiUrl("/api/license/firebase/sync"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ licenses: payload }),
  });

  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || "Gagal menyinkronkan lisensi ke server.");
  }

  if (writeAuditLog) {
    await appendTerminalLog({
      command: "sync",
      action: "sync",
      summary: `Sinkronisasi ${data.syncedCount} lisensi Firestore ke server aktivasi berhasil.`,
    });
  }

  return {
    syncedCount: data.syncedCount ?? payload.length,
    totalServerCount: data.totalServerCount ?? payload.length,
  };
}
