import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  orderBy,
  query,
  limit,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { db, auth, OperationType, handleFirestoreError } from "../firebase.ts";
import { getPlanDefaults } from "../../shared/licensePlans.ts";

export type OrderPlanTier = "reguler" | "vip";
export type OrderStatus = "pending" | "license_issued" | "cancelled";

export interface CustomerOrderRecord {
  orderId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  faculty?: string;
  planTier: OrderPlanTier;
  planName: string;
  amount: number;
  notes?: string;
  buyerUid?: string;
  status: OrderStatus;
  issuedLicenseKey?: string;
  source: "landing_page";
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LICENSE_KEY_PATTERN = /^[A-Z0-9-]+$/;

function sanitizeText(value: unknown, maxLength: number): string {
  return String(value ?? "").trim().slice(0, maxLength);
}

export function normalizeOrderPhone(raw: string): string {
  const cleaned = String(raw || "").replace(/[^\d+]/g, "").slice(0, 32);
  return cleaned;
}

export function getOrderPlanAmount(tier: OrderPlanTier): number {
  return tier === "vip" ? 199000 : 99000;
}

export function generateCustomerOrderId(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toUpperCase()
      : Math.random().toString(36).slice(2, 8).toUpperCase();
  return `ORD_${ts}_${rand}`.slice(0, 64);
}

/**
 * Submit a prospective buyer order from the Landing Page directly into Cloud Firestore (/orders/{orderId}).
 * Enforces strict blueprint constraints prior to write.
 */
export async function submitLandingPageOrder(params: {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  faculty?: string;
  planTier: OrderPlanTier;
  notes?: string;
}): Promise<CustomerOrderRecord> {
  const customerName = sanitizeText(params.customerName, 120);
  const customerEmail = sanitizeText(params.customerEmail, 160).toLowerCase();
  const customerPhone = normalizeOrderPhone(params.customerPhone);
  const faculty = sanitizeText(params.faculty, 120);
  const planTier: OrderPlanTier = params.planTier === "vip" ? "vip" : "reguler";
  const planDefaults = getPlanDefaults(planTier);
  const planName = sanitizeText(planDefaults.name, 64);
  const amount = getOrderPlanAmount(planTier);
  const notes = sanitizeText(params.notes, 500);

  if (customerName.length < 2) {
    throw new Error("Mohon masukkan nama lengkap minimal 2 karakter.");
  }
  if (customerEmail.length < 5 || !EMAIL_PATTERN.test(customerEmail)) {
    throw new Error("Mohon masukkan alamat email Gmail yang valid.");
  }
  if (customerPhone.length < 8) {
    throw new Error("Mohon masukkan nomor WhatsApp aktif minimal 8 digit.");
  }

  const orderId = generateCustomerOrderId();
  const docPath = `orders/${orderId}`;

  const payload: Record<string, unknown> = {
    orderId,
    customerName,
    customerEmail,
    customerPhone,
    planTier,
    planName,
    amount,
    status: "pending" as OrderStatus,
    source: "landing_page",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (faculty) {
    payload.faculty = faculty;
  }
  if (notes) {
    payload.notes = notes;
  }

  const currentUid = auth.currentUser?.uid;
  if (currentUid && SAFE_ID_PATTERN.test(currentUid)) {
    payload.buyerUid = currentUid;
  }

  try {
    await setDoc(doc(db, "orders", orderId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }

  return {
    orderId,
    customerName,
    customerEmail,
    customerPhone,
    ...(faculty ? { faculty } : {}),
    planTier,
    planName,
    amount,
    ...(notes ? { notes } : {}),
    ...(payload.buyerUid ? { buyerUid: String(payload.buyerUid) } : {}),
    status: "pending",
    source: "landing_page",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Subscribe to real-time incoming customer orders (call ONLY when authReady && isAdmin)
 */
export function subscribeToCustomerOrders(
  onData: (orders: CustomerOrderRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = "orders";
  const q = query(collection(db, path), orderBy("createdAt", "desc"), limit(150));

  return onSnapshot(
    q,
    (snapshot) => {
      const orders: CustomerOrderRecord[] = snapshot.docs.map((d) => {
        const data = d.data() as CustomerOrderRecord;
        return {
          ...data,
          orderId: data.orderId || d.id,
        };
      });
      onData(orders);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/**
 * Admin Action 1: Mark an order as fulfilled with the newly issued license key
 */
export async function markOrderLicenseIssued(
  orderId: string,
  licenseKey: string
): Promise<void> {
  const safeOrderId = sanitizeText(orderId, 64);
  const safeKey = sanitizeText(licenseKey, 64).toUpperCase();
  if (!SAFE_ID_PATTERN.test(safeOrderId)) {
    throw new Error("ID pesanan tidak valid.");
  }
  if (safeKey.length < 8 || !LICENSE_KEY_PATTERN.test(safeKey)) {
    throw new Error("Format kode lisensi tidak valid.");
  }

  const docPath = `orders/${safeOrderId}`;
  try {
    await updateDoc(doc(db, "orders", safeOrderId), {
      status: "license_issued" as OrderStatus,
      issuedLicenseKey: safeKey,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

/**
 * Admin Action 2: Update order status (e.g., pending / cancelled) and optional notes
 */
export async function updateCustomerOrderStatus(params: {
  orderId: string;
  status: OrderStatus;
  notes?: string;
}): Promise<void> {
  const safeOrderId = sanitizeText(params.orderId, 64);
  if (!SAFE_ID_PATTERN.test(safeOrderId)) {
    throw new Error("ID pesanan tidak valid.");
  }

  const updatePayload: Record<string, unknown> = {
    status: params.status,
    updatedAt: serverTimestamp(),
  };
  if (params.notes !== undefined) {
    updatePayload.notes = sanitizeText(params.notes, 500);
  }

  const docPath = `orders/${safeOrderId}`;
  try {
    await updateDoc(doc(db, "orders", safeOrderId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

/**
 * Admin Action: Delete an order document from Firestore
 */
export async function deleteCustomerOrder(orderId: string): Promise<void> {
  const safeOrderId = sanitizeText(orderId, 64);
  if (!SAFE_ID_PATTERN.test(safeOrderId)) {
    throw new Error("ID pesanan tidak valid.");
  }
  const docPath = `orders/${safeOrderId}`;
  try {
    await deleteDoc(doc(db, "orders", safeOrderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
