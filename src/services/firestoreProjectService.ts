import { User } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { db, OperationType, handleFirestoreError } from "../firebase.ts";
import { ThesisProject } from "../types/thesis.ts";

export interface FirestoreUserProfile {
  uid: string;
  email: string;
  displayName: string;
  activeSessionId: string;
  lastDeviceLabel?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

function sanitizeString(value: unknown, maxLen: number, fallback = ""): string {
  const s = String(value ?? "").trim();
  if (!s) return fallback;
  return s.slice(0, maxLen);
}

export function sanitizeProjectId(rawId: string): string {
  const cleaned = String(rawId || "")
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, "_")
    .slice(0, 128);
  if (!cleaned || !SAFE_ID_PATTERN.test(cleaned)) {
    return `proj_${Date.now().toString(36)}`;
  }
  return cleaned;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === "object" && !(value instanceof Timestamp)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function timestampToIso(val: unknown, fallbackIso: string): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === "string" && val.trim()) {
    return val;
  }
  return fallbackIso;
}

/**
 * Sync or verify /users/{uid} session document in Cloud Firestore.
 * - mode="login": writes activeSessionId = sessionNonce (takes over active session & kicks old device via onSnapshot)
 * - mode="check": read-only verification on reload; NEVER overwrites a newer sessionNonce
 */
export async function syncUserSessionDoc(params: {
  user: User;
  sessionNonce: string;
  mode: "login" | "check";
  deviceLabel: string;
}): Promise<{ replaced: boolean; isFirstLogin: boolean }> {
  const { user, sessionNonce, mode, deviceLabel } = params;
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const displayName = sanitizeString(
    user.displayName || user.email?.split("@")[0],
    120,
    "Mahasiswa"
  );
  const email = sanitizeString(user.email, 160).toLowerCase();
  const cleanLabel = sanitizeString(deviceLabel, 120, "Web Browser");

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        activeSessionId: sessionNonce,
        lastDeviceLabel: cleanLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
    return { replaced: false, isFirstLogin: true };
  }

  const existingData = snap.data() as Partial<FirestoreUserProfile>;
  if (
    mode === "check" &&
    existingData.activeSessionId &&
    existingData.activeSessionId !== sessionNonce
  ) {
    return { replaced: true, isFirstLogin: false };
  }

  if (mode === "login" || existingData.activeSessionId !== sessionNonce) {
    try {
      await updateDoc(ref, {
        displayName,
        activeSessionId: sessionNonce,
        lastDeviceLabel: cleanLabel,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  return { replaced: false, isFirstLogin: false };
}

/**
 * Subscribe to real-time changes on /users/{uid} to instantaneously detect login on another PC/browser
 */
export function subscribeToUserSession(
  uid: string,
  onUpdate: (profile: FirestoreUserProfile | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(snap.data() as FirestoreUserProfile);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

/**
 * Subscribe to user's Cloud Firestore thesis manuscripts under /users/{uid}/projects
 */
export function subscribeToUserProjects(
  uid: string,
  onProjects: (projects: ThesisProject[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${uid}/projects`;
  const q = query(collection(db, "users", uid, "projects"), where("ownerUid", "==", uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const nowIso = new Date().toISOString();
      const loaded: ThesisProject[] = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, any>;
        return {
          id: raw.id || d.id,
          title: raw.title || "Skripsi Tanpa Judul",
          studentName: raw.studentName || "",
          studentId: raw.studentId || "",
          university: raw.university || "",
          faculty: raw.faculty || "",
          department: raw.department || "",
          degree: raw.degree || "S1 (Sarjana)",
          methodology: raw.methodology || "Kuantitatif (Survei / Eksperimen / Regresi)",
          academicYear: raw.academicYear || "2025/2026",
          advisor1: raw.advisor1 || "",
          advisor2: raw.advisor2 || "",
          targetGraduationDate: raw.targetGraduationDate || "",
          citationStyle: raw.citationStyle || "APA 7th Edition",
          chapters: raw.chapters && typeof raw.chapters === "object" ? raw.chapters : {},
          references: Array.isArray(raw.references) ? raw.references : [],
          abstractId: raw.abstractId || "",
          abstractEn: raw.abstractEn || "",
          keywordsId: Array.isArray(raw.keywordsId) ? raw.keywordsId : [],
          keywordsEn: Array.isArray(raw.keywordsEn) ? raw.keywordsEn : [],
          lastActiveChapterId: raw.lastActiveChapterId || "bab1",
          createdAt: timestampToIso(raw.createdAt, nowIso),
          updatedAt: raw.clientUpdatedAt || timestampToIso(raw.updatedAt, nowIso),
        };
      });

      loaded.sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      onProjects(loaded);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/**
 * Persist a ThesisProject directly to /users/{uid}/projects/{projectId} using native Maps & Arrays
 */
export async function saveProjectToFirestore(
  uid: string,
  project: ThesisProject
): Promise<void> {
  const safeId = sanitizeProjectId(project.id);
  const path = `users/${uid}/projects/${safeId}`;
  const ref = doc(db, "users", uid, "projects", safeId);

  const chapterEntries = Object.entries(project.chapters || {}).slice(0, 12);
  const safeChapters = stripUndefinedDeep(Object.fromEntries(chapterEntries));
  const safeReferences = stripUndefinedDeep((project.references || []).slice(0, 200));
  const safeKeywordsId = (project.keywordsId || [])
    .slice(0, 20)
    .map((k) => sanitizeString(k, 100))
    .filter(Boolean);
  const safeKeywordsEn = (project.keywordsEn || [])
    .slice(0, 20)
    .map((k) => sanitizeString(k, 100))
    .filter(Boolean);

  const updatablePayload = {
    title: sanitizeString(project.title, 400, "Draf Skripsi"),
    studentName: sanitizeString(project.studentName, 160),
    studentId: sanitizeString(project.studentId, 64),
    university: sanitizeString(project.university, 200),
    faculty: sanitizeString(project.faculty, 200),
    department: sanitizeString(project.department, 200),
    degree: sanitizeString(project.degree, 64, "S1 (Sarjana)"),
    methodology: sanitizeString(project.methodology, 160, "Kuantitatif"),
    academicYear: sanitizeString(project.academicYear, 32, "2025/2026"),
    advisor1: sanitizeString(project.advisor1, 160),
    advisor2: sanitizeString(project.advisor2, 160),
    targetGraduationDate: sanitizeString(project.targetGraduationDate, 64),
    citationStyle: sanitizeString(project.citationStyle, 64, "APA 7th Edition"),
    chapters: safeChapters,
    references: safeReferences,
    abstractId: sanitizeString(project.abstractId, 10000),
    abstractEn: sanitizeString(project.abstractEn, 10000),
    keywordsId: safeKeywordsId,
    keywordsEn: safeKeywordsEn,
    lastActiveChapterId: sanitizeString(project.lastActiveChapterId, 32, "bab1"),
    clientUpdatedAt: sanitizeString(project.updatedAt || new Date().toISOString(), 64),
  };

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (!existingSnap.exists()) {
    try {
      await setDoc(ref, {
        id: safeId,
        ownerUid: uid,
        ...updatablePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
    return;
  }

  try {
    await updateDoc(ref, {
      ...updatablePayload,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteProjectFromFirestore(
  uid: string,
  projectId: string
): Promise<void> {
  const safeId = sanitizeProjectId(projectId);
  const path = `users/${uid}/projects/${safeId}`;
  const ref = doc(db, "users", uid, "projects", safeId);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
