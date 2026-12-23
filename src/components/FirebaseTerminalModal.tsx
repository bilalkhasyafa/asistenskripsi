import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Terminal,
  ShieldCheck,
  ShieldAlert,
  LogIn,
  LogOut,
  Loader2,
  Copy,
  Check,
  Plus,
  Ban,
  RotateCcw,
  Trash2,
  Database,
  History,
  RefreshCw,
  Send,
  ExternalLink,
  ShoppingBag,
  Sparkles,
  Webhook,
  Play,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { useFirebase } from "../contexts/FirebaseContext.tsx";
import { buildApiUrl, getSaasCheckoutUrls } from "../utils/licenseStorage.ts";
import {
  FirestoreLicenseRecord,
  FirestoreTerminalLog,
  LicenseTier,
  subscribeToLicenses,
  subscribeToTerminalLogs,
  issueLicenseViaFirebaseTerminal,
  toggleRevokeInFirestore,
  resetDevicesInFirestore,
  deleteLicenseFromFirestore,
  syncLicensesToServer,
  appendTerminalLog,
} from "../services/firebaseLicenseService.ts";
import {
  CustomerOrderRecord,
  subscribeToCustomerOrders,
  markOrderLicenseIssued,
  updateCustomerOrderStatus,
  deleteCustomerOrder,
} from "../services/firebaseOrderService.ts";

interface FirebaseTerminalModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface CliOutputLine {
  id: string;
  type: "input" | "success" | "error" | "info";
  text: string;
  copyKey?: string;
}

function tokenizeCommandLine(input: string): string[] {
  const tokens: string[] = [];
  const regex = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(input)) !== null) {
    tokens.push(match[1] ?? match[2] ?? match[3]);
  }
  return tokens;
}

function parseCliFlags(tokens: string[]): {
  command: string;
  flags: Record<string, string>;
} {
  const [rawCmd = "", ...rest] = tokens;
  const flags: Record<string, string> = {};
  for (let i = 0; i < rest.length; i++) {
    const tok = rest[i];
    if (tok.startsWith("--")) {
      const k = tok.slice(2).toLowerCase();
      const next = rest[i + 1];
      if (next && !next.startsWith("--")) {
        flags[k] = next;
        i++;
      } else {
        flags[k] = "true";
      }
    }
  }
  return { command: rawCmd.toLowerCase(), flags };
}

export const FirebaseTerminalModal: React.FC<FirebaseTerminalModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    user,
    authReady,
    isAdmin,
    isSigningIn,
    authError,
    signInWithGoogle,
    signOutUser,
    getIdToken,
  } = useFirebase();

  const [activeTab, setActiveTab] = useState<"cli" | "registry" | "orders" | "scalev" | "logs">("cli");
  const [licenses, setLicenses] = useState<FirestoreLicenseRecord[]>([]);
  const [orders, setOrders] = useState<CustomerOrderRecord[]>([]);
  const [terminalLogs, setTerminalLogs] = useState<FirestoreTerminalLog[]>([]);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [processingOrderId, setProcessingOrderId] = useState<string | null>(null);

  // Scalev Webhook Readiness & Simulator state
  const [webhookStatus, setWebhookStatus] = useState<{
    licenseSecretConfigured: boolean;
    scalevWebhookSecretConfigured: boolean;
    fonnteConfigured: boolean;
    resendConfigured: boolean;
    totalLicenses: number;
  } | null>(null);
  const [isLoadingWebhookStatus, setIsLoadingWebhookStatus] = useState(false);
  const [simBuyerName, setSimBuyerName] = useState("Mahasiswa Uji Coba");
  const [simBuyerEmail, setSimBuyerEmail] = useState("pembeli@gmail.com");
  const [simBuyerPhone, setSimBuyerPhone] = useState("");
  const [simTier, setSimTier] = useState<"reguler" | "vip">("reguler");
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);
  const [webhookTestResult, setWebhookTestResult] = useState<{
    success: boolean;
    message: string;
    licenseKey?: string;
    deliveryDetails?: string[];
  } | null>(null);

  // Interactive CLI state
  const [cmdInput, setCmdInput] = useState("");
  const [isExecutingCmd, setIsExecutingCmd] = useState(false);
  const [cliLines, setCliLines] = useState<CliOutputLine[]>([
    {
      id: "welcome-1",
      type: "info",
      text: "Terminal Privat Firebase Asisten Skripsi siap digunakan. Ketik 'help' untuk daftar perintah.",
    },
  ]);
  const cliEndRef = useRef<HTMLDivElement>(null);
  const cmdInputRef = useRef<HTMLInputElement>(null);

  // Quick Form state (Registry tab)
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [tier, setTier] = useState<LicenseTier>("reguler");
  const [durationDays, setDurationDays] = useState<string>("180");
  const [isCreating, setIsCreating] = useState(false);

  const loadWebhookStatus = async () => {
    setIsLoadingWebhookStatus(true);
    try {
      const idToken = await getIdToken();
      if (!idToken) return;
      const res = await fetch(buildApiUrl("/api/license/firebase/webhook-status"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && data?.status) {
        setWebhookStatus(data.status);
      }
    } catch {
      // Ignore network hiccup
    } finally {
      setIsLoadingWebhookStatus(false);
    }
  };

  // Attach Firestore listeners ONLY when modal is open and Admin is authenticated
  useEffect(() => {
    if (!isOpen || !authReady || !user || !isAdmin) {
      return;
    }

    setFirestoreError(null);

    const unsubLicenses = subscribeToLicenses(
      (records) => {
        setLicenses(records);
        syncLicensesToServer(records, false)
          .then((res) => {
            setSyncStatus(
              `Tersinkronisasi dengan server aktivasi (${res.syncedCount} lisensi cloud)`
            );
          })
          .catch(() => {
            setSyncStatus("Firestore aktif (sinkronisasi server tertunda)");
          });
      },
      (err: any) => {
        setFirestoreError(err?.message || "Gagal membaca koleksi lisensi Firestore.");
      }
    );

    const unsubOrders = subscribeToCustomerOrders(
      (incomingOrders) => {
        setOrders(incomingOrders);
      },
      (err: any) => {
        setFirestoreError(err?.message || "Gagal membaca koleksi pesanan Firestore.");
      }
    );

    const unsubLogs = subscribeToTerminalLogs(
      (logs) => {
        setTerminalLogs(logs);
      },
      (err: any) => {
        setFirestoreError(err?.message || "Gagal membaca log audit Firestore.");
      }
    );

    void loadWebhookStatus();

    return () => {
      unsubLicenses();
      unsubOrders();
      unsubLogs();
    };
  }, [isOpen, authReady, user, isAdmin]);

  useEffect(() => {
    cliEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [cliLines]);

  useEffect(() => {
    if (isOpen && authReady && user && isAdmin && activeTab === "cli") {
      const timer = setTimeout(() => {
        cmdInputRef.current?.focus();
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [isOpen, authReady, user, isAdmin, activeTab]);

  if (!isOpen) return null;

  const pushCliLine = (line: Omit<CliOutputLine, "id">) => {
    setCliLines((prev) => [
      ...prev,
      { ...line, id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}` },
    ]);
  };

  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleRunCliCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = cmdInput.trim();
    if (!raw || isExecutingCmd) return;

    setCmdInput("");
    pushCliLine({ type: "input", text: `admin@firebase:~$ ${raw}` });

    const tokens = tokenizeCommandLine(raw);
    const { command, flags } = parseCliFlags(tokens);

    if (command === "clear" || command === "cls") {
      setCliLines([]);
      return;
    }

    if (command === "help" || command === "?") {
      pushCliLine({
        type: "info",
        text: [
          "Perintah Terminal Privat Firebase:",
          '  generate --name "Nama Pembeli" --email "email@kampus.ac.id" [--tier trial|reguler|vip] [--days 14|180|365|lifetime] [--phone 0812xxx]',
          "  list",
          '  revoke --key AD-REG7S-... [--reason "Alasan"]',
          "  unrevoke --key AD-REG7S-...",
          "  reset-devices --key AD-REG7S-...",
          "  sync",
          "  clear",
        ].join("\n"),
      });
      return;
    }

    setIsExecutingCmd(true);
    try {
      if (command === "generate") {
        if (!flags.name || !flags.email) {
          pushCliLine({
            type: "error",
            text: 'Error: Wajib menyertakan --name "..." dan --email "...". Contoh: generate --name "Budi" --email "budi@kampus.ac.id" --tier reguler',
          });
          return;
        }
        const rawTier = (flags.tier || "reguler").toLowerCase();
        const tierVal: LicenseTier = [
          "trial",
          "reguler",
          "vip",
          "personal",
          "duo",
          "campus",
        ].includes(rawTier)
          ? (rawTier as LicenseTier)
          : "reguler";
        const defaultDaysMap: Record<LicenseTier, number | null> = {
          trial: 14,
          reguler: 180,
          vip: 365,
          personal: null,
          duo: null,
          campus: null,
        };
        const daysRaw = flags.days?.toLowerCase();
        const parsedDays =
          daysRaw === undefined
            ? defaultDaysMap[tierVal]
            : daysRaw === "lifetime" || daysRaw === "null"
            ? null
            : Number(daysRaw) || defaultDaysMap[tierVal];

        const created = await issueLicenseViaFirebaseTerminal({
          ownerName: flags.name,
          ownerEmail: flags.email,
          ownerPhone: flags.phone,
          tier: tierVal,
          durationDays: parsedDays,
          notes: flags.notes,
          rawCommand: raw,
        });

        pushCliLine({
          type: "success",
          text: `BERHASIL -> Kode Lisensi: ${created.licenseKey}\nPemilik: ${created.ownerName} <${created.ownerEmail}> | Paket: ${created.tier.toUpperCase()} (${
            created.maxProjects ?? "-"
          } judul · ${created.allowExport === false ? "Tanpa Ekspor" : "Semua Fitur"})`,
          copyKey: created.licenseKey,
        });
      } else if (command === "list") {
        await appendTerminalLog({
          command: raw,
          action: "list",
          summary: `Menampilkan ${licenses.length} lisensi dari Firestore.`,
        });
        if (licenses.length === 0) {
          pushCliLine({
            type: "info",
            text: "Belum ada lisensi tersimpan di Firestore.",
          });
        } else {
          const lines = licenses
            .slice(0, 25)
            .map(
              (r) =>
                `- ${r.licenseKey} | ${r.revoked ? "DIBLOKIR" : "AKTIF"} | ${r.tier} (${
                  r.boundDeviceIds?.length || 0
                }/${r.maxDevices}) | ${r.ownerName} <${r.ownerEmail}>`
            );
          pushCliLine({
            type: "info",
            text: `Total Lisensi Firestore: ${licenses.length}\n${lines.join("\n")}`,
          });
        }
      } else if (command === "revoke" || command === "unrevoke") {
        if (!flags.key) {
          pushCliLine({
            type: "error",
            text: "Error: Wajib menyertakan --key AD-PRO1-XXXX-XXXX-XXXXXX",
          });
          return;
        }
        const shouldRevoke = command === "revoke";
        await toggleRevokeInFirestore({
          licenseKey: flags.key,
          revoke: shouldRevoke,
          reason: flags.reason,
          rawCommand: raw,
        });
        pushCliLine({
          type: "success",
          text: shouldRevoke
            ? `Lisensi ${flags.key.toUpperCase()} berhasil DIBLOKIR di Firestore & server.`
            : `Blokir lisensi ${flags.key.toUpperCase()} berhasil dibuka kembali.`,
        });
      } else if (command === "reset-devices") {
        if (!flags.key) {
          pushCliLine({
            type: "error",
            text: "Error: Wajib menyertakan --key AD-PRO1-XXXX-XXXX-XXXXXX",
          });
          return;
        }
        await resetDevicesInFirestore({
          licenseKey: flags.key,
          rawCommand: raw,
        });
        pushCliLine({
          type: "success",
          text: `Slot perangkat untuk ${flags.key.toUpperCase()} berhasil direset menjadi 0.`,
        });
      } else if (command === "sync") {
        const res = await syncLicensesToServer(licenses, true);
        pushCliLine({
          type: "success",
          text: `Sinkronisasi selesai: ${res.syncedCount} lisensi Firestore disinkronkan ke server aktivasi.`,
        });
      } else {
        pushCliLine({
          type: "error",
          text: `Perintah '${command || raw}' tidak dikenali. Ketik 'help' untuk melihat daftar perintah.`,
        });
      }
    } catch (err: any) {
      pushCliLine({
        type: "error",
        text: `Error: ${err?.message || "Gagal mengeksekusi perintah."}`,
      });
    } finally {
      setIsExecutingCmd(false);
      setTimeout(() => cmdInputRef.current?.focus(), 20);
    }
  };

  const handleQuickGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerName.trim() || !ownerEmail.trim()) return;
    setIsCreating(true);
    setFirestoreError(null);
    try {
      const parsedDays =
        durationDays === "lifetime" ? null : Number(durationDays) || 365;
      await issueLicenseViaFirebaseTerminal({
        ownerName: ownerName.trim(),
        ownerEmail: ownerEmail.trim(),
        ownerPhone: ownerPhone.trim() || undefined,
        tier,
        durationDays: parsedDays,
      });
      setOwnerName("");
      setOwnerEmail("");
      setOwnerPhone("");
    } catch (err: any) {
      setFirestoreError(err?.message || "Gagal menerbitkan lisensi ke Firestore.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleFulfillCustomerOrder = async (order: CustomerOrderRecord) => {
    if (processingOrderId) return;
    setProcessingOrderId(order.orderId);
    setFirestoreError(null);
    try {
      const days = order.planTier === "vip" ? 365 : 180;
      const issued = await issueLicenseViaFirebaseTerminal({
        ownerName: order.customerName,
        ownerEmail: order.customerEmail,
        ownerPhone: order.customerPhone,
        tier: order.planTier,
        durationDays: days,
        notes: order.faculty
          ? `Order ${order.orderId} (${order.faculty})`
          : `Order ${order.orderId}`,
        rawCommand: `fulfill-order --order ${order.orderId} --email "${order.customerEmail}" --tier ${order.planTier}`,
      });
      await markOrderLicenseIssued(order.orderId, issued.licenseKey);
    } catch (err: any) {
      setFirestoreError(err?.message || "Gagal menerbitkan lisensi untuk pesanan ini.");
    } finally {
      setProcessingOrderId(null);
    }
  };

  const handleTestScalevWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isTestingWebhook) return;
    setIsTestingWebhook(true);
    setWebhookTestResult(null);
    try {
      const idToken = await getIdToken();
      if (!idToken) {
        setWebhookTestResult({
          success: false,
          message: "Sesi Admin Google tidak valid. Muat ulang halaman.",
        });
        return;
      }
      const res = await fetch(buildApiUrl("/api/license/firebase/test-scalev-webhook"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          buyerName: simBuyerName.trim(),
          buyerEmail: simBuyerEmail.trim(),
          buyerPhone: simBuyerPhone.trim() || undefined,
          tier: simTier,
        }),
      });
      const data = await res.json().catch(() => null);
      if (data?.status) {
        setWebhookStatus(data.status);
      }
      if (!res.ok || !data?.success) {
        setWebhookTestResult({
          success: false,
          message: data?.message || "Gagal menjalankan simulasi webhook Scalev.",
        });
        return;
      }
      setWebhookTestResult({
        success: true,
        message: data.message,
        licenseKey: data.license?.licenseKey,
        deliveryDetails: data.delivery?.details || [],
      });
    } catch (err: any) {
      setWebhookTestResult({
        success: false,
        message: "Gagal menghubungi server: " + (err?.message || ""),
      });
    } finally {
      setIsTestingWebhook(false);
    }
  };

  const scalevWebhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/webhooks/scalev`
      : "/api/webhooks/scalev";
  const checkoutUrls = getSaasCheckoutUrls();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/75 dark:bg-black/80 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/95">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-800 dark:bg-emerald-700 text-white flex items-center justify-center shadow-xs">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 tracking-wide">
                <span>ADMIN ASISTEN SKRIPSI</span>
                {isAdmin && (
                  <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-md">
                    TERHUBUNG
                  </span>
                )}
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
            aria-label="Tutup Terminal Firebase"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Auth Gate OR Authenticated Terminal */}
        {!authReady ? (
          <div className="p-10 flex flex-col items-center justify-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-700 dark:text-emerald-400" />
            <span>Memeriksa sesi Firebase Authentication...</span>
          </div>
        ) : !user ? (
          <div className="p-6 sm:p-10 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-800 dark:text-emerald-400">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Login Google Admin Diperlukan
              </h3>
            </div>

            {authError && (
              <div className="max-w-md w-full p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                {authError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={isSigningIn}
                className="px-5 py-2.5 bg-emerald-800 dark:bg-emerald-700 hover:bg-emerald-900 dark:hover:bg-emerald-600 text-white text-xs font-bold rounded-xl flex items-center gap-2 shadow-sm transition-colors disabled:opacity-50"
              >
                {isSigningIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>Masuk dengan Google (Admin)</span>
              </button>

              {typeof window !== "undefined" && window.self !== window.top && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka di Tab Baru</span>
                </a>
              )}
            </div>
          </div>
        ) : !isAdmin ? (
          <div className="p-6 sm:p-10 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-center text-rose-700 dark:text-rose-400">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Akses Ditolak oleh Firestore Security Rules
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Akun Google yang sedang masuk tidak memiliki hak akses pemilik resmi untuk membuka Terminal Privat Firebase.
              </p>
            </div>
            <button
              type="button"
              onClick={signOutUser}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar &amp; Ganti Akun Google</span>
            </button>
          </div>
        ) : (
          /* AUTHORIZED ADMIN WORKSPACE */
          <>
            {/* Top Status & Tabs Bar */}
            <div className="px-5 sm:px-6 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab("cli")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    activeTab === "cli"
                      ? "bg-emerald-800 dark:bg-emerald-700 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span>Terminal CLI</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("registry")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    activeTab === "registry"
                      ? "bg-emerald-800 dark:bg-emerald-700 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Registri ({licenses.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("orders")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    activeTab === "orders"
                      ? "bg-emerald-800 dark:bg-emerald-700 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>
                    Pesanan ({orders.filter((o) => o.status === "pending").length}/{orders.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("scalev")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    activeTab === "scalev"
                      ? "bg-emerald-800 dark:bg-emerald-700 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Webhook className="w-3.5 h-3.5" />
                  <span>Scalev &amp; Webhook</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("logs")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    activeTab === "logs"
                      ? "bg-emerald-800 dark:bg-emerald-700 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Log ({terminalLogs.length})</span>
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">
                  Admin Terverifikasi
                </span>
                <button
                  type="button"
                  onClick={() => syncLicensesToServer(licenses, true)}
                  className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg font-semibold flex items-center gap-1"
                  title="Sinkronkan ulang seluruh lisensi Firestore ke server aktivasi"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Sync Server</span>
                </button>
                <button
                  type="button"
                  onClick={signOutUser}
                  className="px-2.5 py-1 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg font-semibold flex items-center gap-1"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 text-xs">
              {firestoreError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-800 dark:text-rose-200 font-mono text-[11px]">
                  {firestoreError}
                </div>
              )}

              {activeTab === "cli" && (
                <div className="space-y-3">
                  {/* Quick Command Presets */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400 font-semibold mr-1">
                      Template Cepat:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCmdInput(
                          'generate --name "Nama Mahasiswa" --email "mhs@kampus.ac.id" --tier reguler --days 180'
                        );
                        setTimeout(() => cmdInputRef.current?.focus(), 20);
                      }}
                      className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                    >
                      + reguler (6 bln)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCmdInput(
                          'generate --name "Nama Mahasiswa" --email "mhs@kampus.ac.id" --tier vip --days 365'
                        );
                        setTimeout(() => cmdInputRef.current?.focus(), 20);
                      }}
                      className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                    >
                      + vip (1 thn)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCmdInput("list");
                        setTimeout(() => cmdInputRef.current?.focus(), 20);
                      }}
                      className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                    >
                      list
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCmdInput("sync");
                        setTimeout(() => cmdInputRef.current?.focus(), 20);
                      }}
                      className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                    >
                      sync
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCmdInput("help");
                        setTimeout(() => cmdInputRef.current?.focus(), 20);
                      }}
                      className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                    >
                      help
                    </button>
                  </div>

                  {/* Terminal Screen */}
                  <div className="bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-inner overflow-hidden flex flex-col">
                    <div className="px-4 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>firestore://licenses · sesi privat</span>
                      <span className="text-emerald-400">{syncStatus || "Siap"}</span>
                    </div>

                    <div
                      onClick={() => {
                        if (!window.getSelection()?.toString()) {
                          cmdInputRef.current?.focus();
                        }
                      }}
                      className="p-4 h-44 sm:h-56 overflow-y-auto font-mono text-[11px] space-y-2 leading-relaxed cursor-text"
                    >
                      {cliLines.map((line) => (
                        <div key={line.id} className="space-y-1">
                          <div
                            className={`whitespace-pre-wrap break-words ${
                              line.type === "input"
                                ? "text-emerald-400 font-bold"
                                : line.type === "success"
                                ? "text-emerald-200"
                                : line.type === "error"
                                ? "text-rose-400"
                                : "text-slate-300"
                            }`}
                          >
                            {line.text}
                          </div>
                          {line.copyKey && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                copyText(line.copyKey!, line.id);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-900/70 hover:bg-emerald-800 text-emerald-100 border border-emerald-700 rounded text-[10px]"
                            >
                              {copiedId === line.id ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>
                                {copiedId === line.id ? "Tersalin" : `Salin ${line.copyKey}`}
                              </span>
                            </button>
                          )}
                        </div>
                      ))}
                      <div ref={cliEndRef} />
                    </div>

                    {/* CLI Prompt Input */}
                    <form
                      onSubmit={handleRunCliCommand}
                      onClick={() => cmdInputRef.current?.focus()}
                      className="px-3.5 py-2.5 bg-slate-900 border-t border-emerald-500/30 flex items-center gap-2 focus-within:ring-2 focus-within:ring-emerald-500/70 focus-within:ring-inset cursor-text"
                    >
                      <span className="font-mono text-xs text-emerald-400 font-bold shrink-0 select-none">
                        $
                      </span>
                      <input
                        ref={cmdInputRef}
                        type="text"
                        autoFocus
                        autoComplete="off"
                        spellCheck={false}
                        value={cmdInput}
                        onChange={(e) => setCmdInput(e.target.value)}
                        placeholder='Ketik perintah di sini (cth: generate --name "Budi" --email "budi@kampus.ac.id")'
                        className="flex-1 min-w-0 w-full bg-transparent text-xs font-mono text-slate-100 placeholder:text-slate-400 focus:outline-none caret-emerald-400"
                        disabled={isExecutingCmd}
                      />
                      <button
                        type="submit"
                        disabled={isExecutingCmd || !cmdInput.trim()}
                        className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors shrink-0"
                      >
                        {isExecutingCmd ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>Jalankan</span>
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {activeTab === "registry" && (
                <div className="space-y-4">
                  {/* Quick Create Form */}
                  <form
                    onSubmit={handleQuickGenerate}
                    className="p-4 bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-xl space-y-3"
                  >
                    <div className="font-bold text-emerald-950 dark:text-emerald-200 text-xs flex items-center gap-1.5">
                      <Plus className="w-4 h-4 text-emerald-800 dark:text-emerald-400" />
                      <span>Terbitkan Lisensi Baru ke Firebase Firestore</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                      <input
                        type="text"
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="Nama Pembeli"
                        required
                        className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100"
                      />
                      <input
                        type="email"
                        value={ownerEmail}
                        onChange={(e) => setOwnerEmail(e.target.value)}
                        placeholder="Email Pembeli"
                        required
                        className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        value={ownerPhone}
                        onChange={(e) => setOwnerPhone(e.target.value)}
                        placeholder="No. WA (opsional)"
                        className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100"
                      />
                      <select
                        value={tier}
                        onChange={(e) => {
                          const next = e.target.value as LicenseTier;
                          setTier(next);
                          if (next === "trial") setDurationDays("14");
                          else if (next === "reguler") setDurationDays("180");
                          else if (next === "vip") setDurationDays("365");
                        }}
                        className="px-2.5 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="reguler">Reguler (7 Judul · 6 Bln)</option>
                        <option value="vip">VIP (20 Judul · 1 Thn)</option>
                        <option value="trial">Uji Coba (2 Judul · 2 Mgg)</option>
                        <option value="personal">Personal (Legacy)</option>
                        <option value="duo">Duo (Legacy)</option>
                        <option value="campus">Campus (Legacy)</option>
                      </select>
                      <select
                        value={durationDays}
                        onChange={(e) => setDurationDays(e.target.value)}
                        className="px-2.5 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100"
                      >
                        <option value="180">6 Bulan (180h)</option>
                        <option value="365">1 Tahun (365h)</option>
                        <option value="14">2 Minggu (14h)</option>
                        <option value="lifetime">Lifetime</option>
                      </select>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={isCreating}
                        className="px-4 py-2 bg-emerald-800 dark:bg-emerald-700 hover:bg-emerald-900 dark:hover:bg-emerald-600 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {isCreating ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        <span>Terbitkan &amp; Simpan ke Firestore</span>
                      </button>
                    </div>
                  </form>

                  {/* Realtime Firestore List */}
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {licenses.length === 0 ? (
                      <div className="p-6 text-center text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800">
                        Belum ada lisensi di Firestore. Terbitkan lewat form di atas atau Terminal CLI.
                      </div>
                    ) : (
                      licenses.map((item) => (
                        <div
                          key={item.licenseKey}
                          className={`p-3 rounded-xl border ${
                            item.revoked
                              ? "bg-rose-50/50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70"
                              : "bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <code className="px-2 py-1 bg-slate-100 dark:bg-slate-900 rounded font-mono font-bold text-slate-900 dark:text-slate-100">
                                {item.licenseKey}
                              </code>
                              <button
                                type="button"
                                onClick={() => copyText(item.licenseKey, item.licenseKey)}
                                className="p-1 text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400"
                                title="Salin Kode"
                              >
                                {copiedId === item.licenseKey ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  item.revoked
                                    ? "bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300"
                                    : "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300"
                                }`}
                              >
                                {item.revoked ? "DIBLOKIR" : "AKTIF"}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  resetDevicesInFirestore({ licenseKey: item.licenseKey })
                                }
                                className="px-2 py-1 text-[10px] font-semibold bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>
                                  Reset ({item.boundDeviceIds?.length || 0}/{item.maxDevices})
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  toggleRevokeInFirestore({
                                    licenseKey: item.licenseKey,
                                    revoke: !item.revoked,
                                  })
                                }
                                className={`px-2 py-1 text-[10px] font-semibold rounded-lg flex items-center gap-1 ${
                                  item.revoked
                                    ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                                    : "bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                                }`}
                              >
                                <Ban className="w-3 h-3" />
                                <span>{item.revoked ? "Buka Blokir" : "Blokir"}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteLicenseFromFirestore(item.licenseKey)}
                                className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                                title="Hapus Permanen dari Firestore"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <strong className="text-slate-800 dark:text-slate-200">
                              {item.ownerName}
                            </strong>{" "}
                            ({item.ownerEmail}) ·{" "}
                            <span className="uppercase font-semibold">{item.tier}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {activeTab === "orders" && (
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {orders.length === 0 ? (
                    <div className="p-6 text-center text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800">
                      Belum ada pesanan masuk dari formulir landing page.
                    </div>
                  ) : (
                    orders.map((ord) => {
                      const isPending = ord.status === "pending";
                      const isIssued = ord.status === "license_issued";
                      const isBusy = processingOrderId === ord.orderId;

                      return (
                        <div
                          key={ord.orderId}
                          className={`p-3.5 rounded-xl border ${
                            isIssued
                              ? "bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/70"
                              : ord.status === "cancelled"
                              ? "bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/70"
                              : "bg-white dark:bg-slate-800/80 border-amber-200 dark:border-amber-700/70"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <code className="px-2 py-0.5 bg-slate-100 dark:bg-slate-900 rounded font-mono font-bold text-[11px] text-slate-900 dark:text-slate-100">
                                {ord.orderId}
                              </code>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  isIssued
                                    ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300"
                                    : ord.status === "cancelled"
                                    ? "bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300"
                                    : "bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300"
                                }`}
                              >
                                {isIssued
                                  ? "Lisensi Aktif"
                                  : ord.status === "cancelled"
                                  ? "Dibatalkan"
                                  : "Menunggu Bayar"}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-900 dark:text-indigo-200 text-[10px] font-bold uppercase">
                                {ord.planName} · Rp {ord.amount.toLocaleString("id-ID")}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {isPending && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleFulfillCustomerOrder(ord)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[10px] flex items-center gap-1 disabled:opacity-50"
                                >
                                  {isBusy ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Sparkles className="w-3 h-3" />
                                  )}
                                  <span>Terbitkan Lisensi &amp; Aktifkan</span>
                                </button>
                              )}

                              {isPending && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateCustomerOrderStatus({
                                      orderId: ord.orderId,
                                      status: "cancelled",
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-rose-100 dark:hover:bg-rose-950 text-slate-700 dark:text-slate-200 text-[10px] font-semibold"
                                >
                                  Batalkan
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => void deleteCustomerOrder(ord.orderId)}
                                className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                                title="Hapus Pesanan"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-2 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                            <div>
                              <strong className="text-slate-900 dark:text-white">
                                {ord.customerName}
                              </strong>{" "}
                              · {ord.customerEmail} · WA: {ord.customerPhone}
                            </div>
                            {(ord.faculty || ord.notes) && (
                              <div className="text-slate-500 dark:text-slate-400">
                                {[
                                  ord.faculty ? `Fakultas: ${ord.faculty}` : "",
                                  ord.notes ? `Catatan: ${ord.notes}` : "",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </div>
                            )}
                            {ord.issuedLicenseKey && (
                              <div className="pt-1 flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-mono font-bold">
                                <span>Lisensi: {ord.issuedLicenseKey}</span>
                                <button
                                  type="button"
                                  onClick={() => copyText(ord.issuedLicenseKey!, ord.orderId)}
                                  className="p-0.5 hover:text-emerald-500"
                                  title="Salin Kode Lisensi"
                                >
                                  {copiedId === ord.orderId ? (
                                    <Check className="w-3 h-3" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {activeTab === "scalev" && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                          1. Endpoint Webhook Scalev (Stateless Signed Key + Auto-Delivery)
                        </h3>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                          Tempel URL ini di Dashboard Scalev → Settings → Developers → Webhooks (Event:{" "}
                          <code className="font-mono text-emerald-800 dark:text-emerald-300">
                            order.payment_status_changed
                          </code>
                          ).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(scalevWebhookUrl, "scalev-wh-url")}
                        className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-[11px] font-bold flex items-center gap-1.5"
                      >
                        {copiedId === "scalev-wh-url" ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === "scalev-wh-url" ? "Tersalin" : "Salin URL Webhook"}</span>
                      </button>
                    </div>

                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 font-mono text-[11px] text-emerald-900 dark:text-emerald-300 break-all">
                      {scalevWebhookUrl}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
                        <span className="text-slate-500 dark:text-slate-400 block text-[10px]">
                          Produk Reguler Scalev:
                        </span>
                        <span className="font-mono text-slate-800 dark:text-slate-200 break-all">
                          {checkoutUrls.regulerUrl}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800">
                        <span className="text-slate-500 dark:text-slate-400 block text-[10px]">
                          Produk VIP Scalev:
                        </span>
                        <span className="font-mono text-slate-800 dark:text-slate-200 break-all">
                          {checkoutUrls.vipUrl}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                        2. Status Kesiapan Server Environment
                      </h3>
                      <button
                        type="button"
                        onClick={() => void loadWebhookStatus()}
                        disabled={isLoadingWebhookStatus}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold flex items-center gap-1"
                      >
                        <RefreshCw className={`w-3 h-3 ${isLoadingWebhookStatus ? "animate-spin" : ""}`} />
                        <span>Cek Status</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      {[
                        {
                          label: "LICENSE_SECRET (Kunci Mandiri Permanen)",
                          ok: Boolean(webhookStatus?.licenseSecretConfigured),
                          note: "Wajib >= 16 karakter di Secrets server",
                        },
                        {
                          label: "SCALEV_WEBHOOK_SECRET (Verifikasi HMAC)",
                          ok: Boolean(webhookStatus?.scalevWebhookSecretConfigured),
                          note: "Diambil dari pengaturan Webhook Scalev",
                        },
                        {
                          label: "FONNTE_TOKEN (Auto Kirim WhatsApp)",
                          ok: Boolean(webhookStatus?.fonnteConfigured),
                          note: "Opsional untuk kirim kode via WA",
                        },
                        {
                          label: "RESEND_API_KEY (Auto Kirim Email)",
                          ok: Boolean(webhookStatus?.resendConfigured),
                          note: "Opsional untuk kirim kode via Email",
                        },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-2"
                        >
                          <div>
                            <div className="font-bold text-slate-800 dark:text-slate-100">
                              {item.label}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              {item.note}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                              item.ok
                                ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300"
                                : "bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300"
                            }`}
                          >
                            {item.ok ? "AKTIF" : "BELUM DIISI"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <form
                    onSubmit={handleTestScalevWebhook}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
                  >
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs flex items-center gap-1.5">
                      <Play className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      <span>3. Uji Simulasi Pembayaran Lunas Scalev</span>
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      <input
                        type="text"
                        required
                        value={simBuyerName}
                        onChange={(e) => setSimBuyerName(e.target.value)}
                        placeholder="Nama Pembeli"
                        className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                      />
                      <input
                        type="email"
                        required
                        value={simBuyerEmail}
                        onChange={(e) => setSimBuyerEmail(e.target.value)}
                        placeholder="Email Pembeli"
                        className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                      />
                      <input
                        type="text"
                        value={simBuyerPhone}
                        onChange={(e) => setSimBuyerPhone(e.target.value)}
                        placeholder="No. WA (opsional)"
                        className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                      />
                      <select
                        value={simTier}
                        onChange={(e) => setSimTier(e.target.value as "reguler" | "vip")}
                        className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
                      >
                        <option value="reguler">Reguler (Rp 99.000 · 7 Judul)</option>
                        <option value="vip">VIP (Rp 199.000 · 20 Judul)</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={isTestingWebhook}
                      className="px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {isTestingWebhook ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>Simulasikan Pembelian Scalev</span>
                    </button>

                    {webhookTestResult && (
                      <div
                        className={`p-3 rounded-xl border text-[11px] space-y-2 ${
                          webhookTestResult.success
                            ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                            : "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200"
                        }`}
                      >
                        <div className="flex items-start gap-2 font-bold">
                          {webhookTestResult.success ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                          )}
                          <span>{webhookTestResult.message}</span>
                        </div>
                        {webhookTestResult.licenseKey && (
                          <div className="flex flex-wrap items-center gap-2">
                            <code className="px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 font-mono font-bold text-xs">
                              {webhookTestResult.licenseKey}
                            </code>
                            <button
                              type="button"
                              onClick={() => copyText(webhookTestResult.licenseKey!, "sim-scalev-key")}
                              className="px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
                            >
                              {copiedId === "sim-scalev-key" ? "Tersalin!" : "Salin Kode"}
                            </button>
                          </div>
                        )}
                        {webhookTestResult.deliveryDetails && webhookTestResult.deliveryDetails.length > 0 && (
                          <div className="text-[10px] opacity-80">
                            Status Pengiriman: {webhookTestResult.deliveryDetails.join(" · ")}
                          </div>
                        )}
                      </div>
                    )}
                  </form>
                </div>
              )}

              {activeTab === "logs" && (
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {terminalLogs.length === 0 ? (
                    <div className="p-6 text-center text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800">
                      Belum ada riwayat perintah Terminal Privat.
                    </div>
                  ) : (
                    terminalLogs.map((log) => (
                      <div
                        key={log.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <code className="font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-400">
                            $ {log.command}
                          </code>
                          <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-slate-200 dark:bg-slate-900 text-slate-700 dark:text-slate-300 rounded">
                            {log.action}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-700 dark:text-slate-300">
                          {log.summary}
                        </p>
                        <div className="text-[10px] text-slate-400 dark:text-slate-500">
                          Dieksekusi oleh Admin Terotorisasi
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
