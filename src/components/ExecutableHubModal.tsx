import React, { useState, useEffect } from "react";
import {
  X,
  Monitor,
  Check,
  Copy,
  Terminal,
  ShieldCheck,
  KeyRound,
  Plus,
  Ban,
  RotateCcw,
  Lock,
  Loader2,
  Cpu,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  Server,
  Play,
  ShieldAlert,
} from "lucide-react";
import { buildApiUrl } from "../utils/licenseStorage.ts";

interface ExecutableHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  onQuickFillLicense?: (key: string) => void;
}

interface AdminLicenseItem {
  licenseKey: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
  tier: "personal" | "duo" | "campus" | "trial";
  maxDevices: number;
  boundDevices: { deviceId: string; deviceLabel: string; activatedAt: string }[];
  createdAt: string;
  expiresAt: string | null;
  revoked: boolean;
  provider?: "manual" | "mayar" | "lynk" | "scalev";
  externalOrderId?: string;
}

export const ExecutableHubModal: React.FC<ExecutableHubModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<
    "seller_keygen" | "payment_gateway" | "exe_blueprint"
  >("seller_keygen");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Seller Admin State (never pre-fill or hardcode admin secrets in client code)
  const [adminPin, setAdminPin] = useState("");
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isLoadingLicenses, setIsLoadingLicenses] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [licenses, setLicenses] = useState<AdminLicenseItem[]>([]);

  // New License Form
  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [tier, setTier] = useState<"personal" | "duo" | "campus" | "trial">("personal");
  const [durationDays, setDurationDays] = useState<string>("lifetime");
  const [isCreatingKey, setIsCreatingKey] = useState(false);

  // Payment Webhook Simulator State
  const [simProvider, setSimProvider] = useState<"mayar" | "lynk" | "scalev">("mayar");
  const [simProduct, setSimProduct] = useState("Asisten Skripsi Personal Lifetime");
  const [simName, setSimName] = useState("Rina Maharani");
  const [simEmail, setSimEmail] = useState("rina@mahasiswa.ac.id");
  const [simPhone, setSimPhone] = useState("081234567890");
  const [isSimulating, setIsSimulating] = useState(false);
  const [simResult, setSimResult] = useState<{
    success: boolean;
    message: string;
    licenseKey?: string;
    deliveryDetails?: string[];
  } | null>(null);

  const loadLicenses = async (pinToUse: string) => {
    setIsLoadingLicenses(true);
    setAdminError(null);
    try {
      const res = await fetch(buildApiUrl("/api/license/admin/list"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-secret": pinToUse,
        },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setIsUnlocked(false);
        setAdminError(data.error || "PIN Admin Penjual tidak valid.");
        return;
      }
      setIsUnlocked(true);
      setLicenses(data.licenses || []);
    } catch (err: any) {
      setAdminError("Gagal terhubung ke server lisensi: " + (err?.message || ""));
    } finally {
      setIsLoadingLicenses(false);
    }
  };

  useEffect(() => {
    if (isOpen && isUnlocked) {
      loadLicenses(adminPin);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyerName.trim() || !buyerEmail.trim()) {
      setAdminError("Nama pembeli dan email wajib diisi untuk mencatat sertifikat lisensi.");
      return;
    }

    setIsCreatingKey(true);
    setAdminError(null);
    try {
      const parsedDuration =
        durationDays === "lifetime" ? null : Number(durationDays) || 365;
      const res = await fetch(buildApiUrl("/api/license/admin/generate"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-secret": adminPin,
        },
        body: JSON.stringify({
          ownerName: buyerName.trim(),
          ownerEmail: buyerEmail.trim(),
          tier,
          durationDays: parsedDuration,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setAdminError(data.error || "Gagal membuat kode lisensi.");
        return;
      }
      setBuyerName("");
      setBuyerEmail("");
      await loadLicenses(adminPin);
    } catch (err: any) {
      setAdminError(err?.message || "Gagal membuat lisensi baru.");
    } finally {
      setIsCreatingKey(false);
    }
  };

  const handleToggleRevoke = async (licenseKey: string, revoke: boolean) => {
    try {
      const res = await fetch(buildApiUrl("/api/license/admin/revoke"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-secret": adminPin,
        },
        body: JSON.stringify({ licenseKey, revoke }),
      });
      if (res.ok) {
        await loadLicenses(adminPin);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleResetDevices = async (licenseKey: string) => {
    try {
      const res = await fetch(buildApiUrl("/api/license/admin/reset-devices"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-secret": adminPin,
        },
        body: JSON.stringify({ licenseKey }),
      });
      if (res.ok) {
        await loadLicenses(adminPin);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleSimulateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSimulating(true);
    setSimResult(null);
    try {
      const res = await fetch(buildApiUrl("/api/license/admin/test-webhook"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-secret": adminPin,
        },
        body: JSON.stringify({
          provider: simProvider,
          buyerName: simName,
          buyerEmail: simEmail,
          buyerPhone: simPhone,
          productName: simProduct,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setSimResult({
          success: false,
          message: data.error || data.message || "Simulasi webhook gagal.",
        });
        return;
      }
      setSimResult({
        success: true,
        message: data.message,
        licenseKey: data.license?.licenseKey,
        deliveryDetails: data.delivery?.details || [],
      });
      await loadLicenses(adminPin);
    } catch (err: any) {
      setSimResult({
        success: false,
        message: "Gagal menjalankan simulasi: " + (err?.message || ""),
      });
    } finally {
      setIsSimulating(false);
    }
  };

  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCode(id);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const originUrl =
    typeof window !== "undefined" ? window.location.origin : "https://license.domain-anda.com";

  const webhookEndpoints = [
    {
      id: "mayar",
      name: "Mayar.id Webhook",
      url: `${originUrl}/api/webhooks/mayar`,
      header: "x-callback-token (atau Bearer token)",
      envVar: "MAYAR_WEBHOOK_TOKEN",
      eventName: "payment.received",
    },
    {
      id: "lynk",
      name: "Lynk.id Webhook",
      url: `${originUrl}/api/webhooks/lynk`,
      header: "x-lynk-signature (SHA-256)",
      envVar: "LYNK_MERCHANT_KEY",
      eventName: "payment.received",
    },
    {
      id: "scalev",
      name: "Scalev.id Webhook (v3)",
      url: `${originUrl}/api/webhooks/scalev`,
      header: "X-Scalev-Hmac-Sha256 (Base64)",
      envVar: "SCALEV_WEBHOOK_SECRET",
      eventName: "order.payment_status_changed",
    },
  ];

  const electronAntiPiracyBlueprint = `// electron/preload.cjs — Ekstrak Hardware ID (Motherboard/OS UUID)
const { contextBridge } = require("electron");
const { machineIdSync } = require("node-machine-id");

contextBridge.exposeInMainWorld("electronAPI", {
  getMachineIdSync: () => machineIdSync(true) // ID Perangkat Unik Permanen
});

// electron/main.cjs — Konfigurasi Produksi Anti-Inspect
const win = new BrowserWindow({
  width: 1366, height: 860,
  webPreferences: {
    preload: path.join(__dirname, "preload.cjs"),
    devTools: false, // Matikan Ctrl+Shift+I / DevTools di versi .EXE jualan!
    contextIsolation: true
  }
});`;

  const buildCommandScript = `# 1. ISOLASI TOTAL (WAJIB!): JANGAN masukkan .env server, MAYAR/LYNK/SCALEV secret,
#    atau LICENSE_SECRET ke dalam folder build .EXE! Biarkan pembeli pakai mode BYOK API Key.
# 2. Arahkan klien .EXE ke Cloud License Server milik Anda & aktifkan mode pembeli:
VITE_EXE_CLIENT_MODE=true VITE_LICENSE_SERVER_URL=https://license.domain-anda.com npm run build

# 3. Compile kode inti Electron dengan Bytenode agar tidak bisa dibaca dari app.asar:
npx bytenode --compile electron/main.cjs

# 4. Kemas installer Windows (.exe) TANPA menyertakan folder server/ atau data/:
npx electron-builder --win --x64`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 dark:bg-black/80 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-400 flex items-center justify-center">
              <Monitor className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                Pusat Lisensi Anti-Pembajakan, Payment Gateway & Pengemasan .EXE
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Keygen Pembeli, Integrasi Mayar/Lynk/Scalev Terisolasi, & Panduan Build .EXE
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 sm:px-6 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab("seller_keygen")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              activeTab === "seller_keygen"
                ? "bg-emerald-800 dark:bg-emerald-700 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Panel Penjual (Keygen)</span>
          </button>

          <button
            onClick={() => setActiveTab("payment_gateway")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              activeTab === "payment_gateway"
                ? "bg-emerald-800 dark:bg-emerald-700 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Payment Gateway (Mayar/Lynk/Scalev)</span>
          </button>

          <button
            onClick={() => setActiveTab("exe_blueprint")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              activeTab === "exe_blueprint"
                ? "bg-emerald-800 dark:bg-emerald-700 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Arsitektur .EXE Anti-Crack</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-xs text-slate-700 dark:text-slate-300">
          {activeTab === "seller_keygen" && (
            <div className="space-y-5">
              {!isUnlocked ? (
                /* Admin PIN Unlock Box */
                <div className="p-5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md mx-auto space-y-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-400 flex items-center justify-center">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                        Otentikasi Pemilik Produk (Seller PIN)
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Hanya penjual yang dapat menerbitkan & mencabut lisensi.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Seller Admin Key (`SELLER_ADMIN_KEY`)
                    </label>
                    <input
                      type="password"
                      value={adminPin}
                      onChange={(e) => setAdminPin(e.target.value)}
                      placeholder="Masukkan SELLER_ADMIN_KEY dari .env server..."
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl font-mono text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                    />
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                      Untuk keamanan produksi, disarankan membuat lisensi lewat terminal privat:{" "}
                      <code className="px-1 py-0.5 bg-slate-200/70 dark:bg-slate-900 rounded">npm run keygen</code> tanpa membuka admin web.
                    </p>
                  </div>

                  {adminError && (
                    <div className="p-2.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-lg text-[11px] flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{adminError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => loadLicenses(adminPin)}
                    disabled={isLoadingLicenses}
                    className="w-full py-2.5 bg-emerald-800 dark:bg-emerald-700 hover:bg-emerald-900 dark:hover:bg-emerald-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-colors"
                  >
                    {isLoadingLicenses ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    <span>Buka Konsol Manajemen Lisensi</span>
                  </button>
                </div>
              ) : (
                /* Unlocked Seller Dashboard */
                <>
                  {/* Generate New Buyer Key Form */}
                  <form
                    onSubmit={handleGenerateKey}
                    className="p-4 bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-xl space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-emerald-950 dark:text-emerald-200 text-xs flex items-center gap-1.5">
                        <Plus className="w-4 h-4 text-emerald-800 dark:text-emerald-400" />
                        Terbitkan Kode Lisensi Manual untuk Pembeli
                      </h3>
                      <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                        HMAC-SHA256 Signed
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        placeholder="Nama Pembeli (cth: Budi Santoso)"
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      />
                      <input
                        type="email"
                        placeholder="Email Pembeli"
                        value={buyerEmail}
                        onChange={(e) => setBuyerEmail(e.target.value)}
                        className="px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      />
                      <select
                        value={tier}
                        onChange={(e) => setTier(e.target.value as any)}
                        className="px-2.5 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      >
                        <option value="personal">Personal (Maks 1 Laptop)</option>
                        <option value="duo">Duo (Maks 2 Laptop)</option>
                        <option value="campus">Lab Kampus (Maks 5 Laptop)</option>
                        <option value="trial">Trial (1 Laptop)</option>
                      </select>
                      <select
                        value={durationDays}
                        onChange={(e) => setDurationDays(e.target.value)}
                        className="px-2.5 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      >
                        <option value="lifetime">Seumur Hidup (Lifetime)</option>
                        <option value="365">1 Tahun (365 Hari)</option>
                        <option value="180">1 Semester (180 Hari)</option>
                        <option value="14">Uji Coba (2 Minggu / 14 Hari)</option>
                      </select>
                    </div>

                    {adminError && (
                      <div className="text-[11px] text-rose-700 dark:text-rose-400 font-medium">
                        {adminError}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={isCreatingKey}
                        className="px-4 py-2 bg-emerald-800 dark:bg-emerald-700 hover:bg-emerald-900 dark:hover:bg-emerald-600 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        {isCreatingKey ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        <span>Generate Kode Lisensi Pembeli</span>
                      </button>
                    </div>
                  </form>

                  {/* Issued Licenses Registry */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                        Daftar Lisensi Terdaftar ({licenses.length})
                      </h3>
                      <button
                        onClick={() => loadLicenses(adminPin)}
                        className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-400 hover:underline flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> Segarkan Data
                      </button>
                    </div>

                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {licenses.map((item) => (
                        <div
                          key={item.licenseKey}
                          className={`p-3 rounded-xl border transition-colors ${
                            item.revoked
                              ? "bg-rose-50/50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70 opacity-80"
                              : "bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <code className="px-2 py-1 bg-slate-100 dark:bg-slate-900 rounded-md font-mono font-bold text-xs text-slate-900 dark:text-slate-100">
                                {item.licenseKey}
                              </code>
                              <button
                                onClick={() => copyText(item.licenseKey, item.licenseKey)}
                                className="p-1 text-slate-400 hover:text-emerald-800 dark:hover:text-emerald-400 rounded"
                                title="Salin Kode Lisensi"
                              >
                                {copiedCode === item.licenseKey ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {item.revoked ? (
                                <span className="px-2 py-0.5 bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 font-bold text-[10px] rounded">
                                  DIBLOKIR
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-bold text-[10px] rounded flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" /> AKTIF
                                </span>
                              )}
                              {item.provider && item.provider !== "manual" && (
                                <span className="px-2 py-0.5 bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 font-bold text-[10px] rounded uppercase">
                                  via {item.provider}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {item.boundDevices.length > 0 && (
                                <button
                                  onClick={() => handleResetDevices(item.licenseKey)}
                                  className="px-2 py-1 text-[10px] font-semibold bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg flex items-center gap-1"
                                  title="Kosongkan slot perangkat jika pembeli ganti laptop"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Reset Slot ({item.boundDevices.length}/{item.maxDevices})</span>
                                </button>
                              )}
                              <button
                                onClick={() =>
                                  handleToggleRevoke(item.licenseKey, !item.revoked)
                                }
                                className={`px-2 py-1 text-[10px] font-semibold rounded-lg flex items-center gap-1 ${
                                  item.revoked
                                    ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800"
                                    : "bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800"
                                }`}
                              >
                                <Ban className="w-3 h-3" />
                                <span>{item.revoked ? "Buka Blokir" : "Blokir Kunci"}</span>
                              </button>
                            </div>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <div>
                              <strong className="text-slate-700 dark:text-slate-200">{item.ownerName}</strong> ({item.ownerEmail}) ·{" "}
                              <span className="uppercase font-semibold">{item.tier}</span>
                            </div>
                            <div className="flex items-center gap-1 text-[10px]">
                              <Cpu className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                              <span>
                                Perangkat: {item.boundDevices.length}/{item.maxDevices}
                              </span>
                              {item.boundDevices.length > 0 && (
                                <span className="font-mono text-slate-400 dark:text-slate-500">
                                  ({item.boundDevices.map((d) => d.deviceId).join(", ")})
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === "payment_gateway" && (
            <div className="space-y-5">
              {/* Zero-Secret Isolation Architecture Banner */}
              <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/80 rounded-xl flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-amber-800 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <h4 className="font-bold text-amber-950 dark:text-amber-200 text-xs">
                    Arsitektur Isolasi Anti-Bocor (Server Rahasia vs Klien .EXE Pembeli)
                  </h4>
                  <p className="text-[11px] text-amber-900 dark:text-amber-200/90 leading-relaxed">
                    Seluruh secret gateway (<code>MAYAR_WEBHOOK_TOKEN</code>, <code>LYNK_MERCHANT_KEY</code>,{" "}
                    <code>SCALEV_WEBHOOK_SECRET</code>), <code>LICENSE_SECRET</code>, dan token{" "}
                    <code>FONNTE_TOKEN</code> / <code>RESEND_API_KEY</code> disimpan{" "}
                    <strong>eksklusif di Server Cloud Backend</strong>, tidak pernah dikirim ke browser atau dibundel ke file <code>.EXE</code> pembeli.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px]">
                    <div className="p-2.5 bg-white/80 dark:bg-slate-900/90 border border-amber-200 dark:border-amber-800/70 rounded-lg">
                      <div className="font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1">
                        <Server className="w-3.5 h-3.5" /> Server Cloud Penjual (Privat)
                      </div>
                      <ul className="list-disc list-inside text-slate-700 dark:text-slate-300 mt-1 space-y-0.5 text-[10px]">
                        <li>Verifikasi HMAC/SHA-256 Mayar, Lynk, Scalev</li>
                        <li>Generate & simpan database <code>licenses.json</code></li>
                        <li>Kirim kunci otomatis via WA (Fonnte) & Email</li>
                      </ul>
                    </div>
                    <div className="p-2.5 bg-white/80 dark:bg-slate-900/90 border border-amber-200 dark:border-amber-800/70 rounded-lg">
                      <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1">
                        <Monitor className="w-3.5 h-3.5" /> Aplikasi .EXE Pembeli (Publik)
                      </div>
                      <ul className="list-disc list-inside text-slate-700 dark:text-slate-300 mt-1 space-y-0.5 text-[10px]">
                        <li>Build dengan <code>VITE_EXE_CLIENT_MODE=true</code></li>
                        <li>Nihil secret gateway & panel keygen disembunyikan</li>
                        <li>Hanya menembak <code>VITE_LICENSE_SERVER_URL</code></li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>

              {/* Copyable Webhook Endpoints */}
              <div className="space-y-2.5">
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                  1. URL Webhook Server-Only untuk Dashboard Mayar / Lynk.id / Scalev:
                </h3>
                <div className="space-y-2">
                  {webhookEndpoints.map((ep) => (
                    <div
                      key={ep.id}
                      className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-slate-100">{ep.name}</span>
                          <span className="text-[10px] px-1.5 py-0.5 bg-slate-200 dark:bg-slate-900 text-slate-700 dark:text-slate-300 rounded font-mono">
                            {ep.eventName}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-emerald-900 dark:text-emerald-400 truncate mt-0.5">
                          {ep.url}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Header: <code>{ep.header}</code> · Env Server: <code>{ep.envVar}</code>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(ep.url, `wh-${ep.id}`)}
                        className="px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 shrink-0"
                      >
                        {copiedCode === `wh-${ep.id}` ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                            <span className="text-emerald-700 dark:text-emerald-400">Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Salin URL</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Webhook Simulator */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs flex items-center gap-1.5">
                    <Play className="w-3.5 h-3.5 text-emerald-800 dark:text-emerald-400" />
                    2. Simulator Pembelian Otomatis (Uji Penerbitan Lisensi Webhook)
                  </h3>
                  {!isUnlocked && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("seller_keygen")}
                      className="text-[11px] font-bold text-amber-800 dark:text-amber-400 hover:underline"
                    >
                      Buka PIN Admin dulu →
                    </button>
                  )}
                </div>

                {!isUnlocked ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Untuk keamanan, masukkan <strong>Seller Admin Key</strong> di tab{" "}
                    <em>Panel Penjual</em> terlebih dahulu sebelum menjalankan simulator webhook.
                  </p>
                ) : (
                  <form onSubmit={handleSimulateWebhook} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          Gateway Pembayaran
                        </label>
                        <select
                          value={simProvider}
                          onChange={(e) => setSimProvider(e.target.value as any)}
                          className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100"
                        >
                          <option value="mayar">Mayar.id (payment.received)</option>
                          <option value="lynk">Lynk.id (payment.received)</option>
                          <option value="scalev">Scalev.id (order.payment_status_changed)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          Nama Produk (Otomatis Deteksi Tier)
                        </label>
                        <select
                          value={simProduct}
                          onChange={(e) => setSimProduct(e.target.value)}
                          className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100"
                        >
                          <option value="Asisten Skripsi Personal Lifetime">
                            Asisten Skripsi Personal Lifetime (1 Laptop)
                          </option>
                          <option value="Asisten Skripsi Duo 2 Laptop">
                            Asisten Skripsi Duo 2 Laptop (2 Laptop)
                          </option>
                          <option value="Asisten Skripsi Lab Kampus 5 Laptop">
                            Asisten Skripsi Lab Kampus 5 Laptop (5 Laptop)
                          </option>
                        </select>
                      </div>
                      <input
                        type="text"
                        placeholder="Nama Pembeli"
                        value={simName}
                        onChange={(e) => setSimName(e.target.value)}
                        className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100"
                      />
                      <input
                        type="email"
                        placeholder="Email Pembeli"
                        value={simEmail}
                        onChange={(e) => setSimEmail(e.target.value)}
                        className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <input
                        type="text"
                        placeholder="No. WhatsApp Pembeli (opsional, cth: 0812xxx)"
                        value={simPhone}
                        onChange={(e) => setSimPhone(e.target.value)}
                        className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        disabled={isSimulating}
                        className="px-4 py-2 bg-emerald-800 dark:bg-emerald-700 hover:bg-emerald-900 dark:hover:bg-emerald-600 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        {isSimulating ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>Simulasikan Pembayaran Lunas</span>
                      </button>
                    </div>

                    {simResult && (
                      <div
                        className={`p-3 rounded-xl border text-[11px] space-y-1 ${
                          simResult.success
                            ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200"
                            : "bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200"
                        }`}
                      >
                        <div className="font-bold">{simResult.message}</div>
                        {simResult.licenseKey && (
                          <div className="flex items-center gap-2 pt-1">
                            <code className="px-2 py-1 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded font-mono font-bold text-xs">
                              {simResult.licenseKey}
                            </code>
                            <button
                              type="button"
                              onClick={() => copyText(simResult.licenseKey!, "sim-key")}
                              className="text-emerald-800 dark:text-emerald-400 hover:underline font-semibold"
                            >
                              {copiedCode === "sim-key" ? "Tersalin!" : "Salin Kunci"}
                            </button>
                          </div>
                        )}
                        {simResult.deliveryDetails && simResult.deliveryDetails.length > 0 && (
                          <div className="text-[10px] text-slate-600 dark:text-slate-400 pt-1">
                            Status Auto-Delivery: {simResult.deliveryDetails.join(" · ")}
                          </div>
                        )}
                      </div>
                    )}
                  </form>
                )}
              </div>
            </div>
          )}

          {activeTab === "exe_blueprint" && (
            <div className="space-y-5">
              {/* Anti-Piracy Strategy Summary */}
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-xl flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-800 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-emerald-950 dark:text-emerald-200 text-xs">
                    Protokol Wajib Sebelum Menjual File .EXE
                  </h4>
                  <ul className="list-disc list-inside text-emerald-900 dark:text-emerald-200/90 text-[11px] mt-1 space-y-1">
                    <li>
                      <strong>Jangan sertakan .env Server atau GEMINI_API_KEY di dalam .EXE:</strong> Gunakan mode{" "}
                      <code>VITE_EXE_CLIENT_MODE=true</code> dan{" "}
                      <em>API Key Mandiri (BYOK)</em> agar 0 biaya API &amp; 0 kebocoran secret gateway.
                    </li>
                    <li>
                      <strong>Kunci Gerbang Lisensi Aktif:</strong> Semua fitur AI &amp; Ekspor Word
                      terkunci oleh Cloud License Server Anda (<code>VITE_LICENSE_SERVER_URL</code>) dan terikat HWID.
                    </li>
                    <li>
                      <strong>Kompilasi Bytecode (Bytenode / Rust):</strong> Lindungi kode dari
                      ekstraksi <code>app.asar</code> serta matikan <code>devTools</code>.
                    </li>
                  </ul>
                </div>
              </div>

              {/* Electron HWID Bridge Blueprint */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                    1. Bridge Hardware ID Asli Windows (Electron Preload + Anti-DevTools):
                  </h3>
                  <button
                    onClick={() => copyText(electronAntiPiracyBlueprint, "electron")}
                    className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-400 hover:underline flex items-center gap-1"
                  >
                    {copiedCode === "electron" ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedCode === "electron" ? "Tersalin" : "Salin Kode"}</span>
                  </button>
                </div>
                <pre className="p-3.5 bg-slate-900 dark:bg-slate-950 text-slate-100 rounded-xl font-mono text-[11px] overflow-x-auto leading-relaxed border border-slate-800">
                  {electronAntiPiracyBlueprint}
                </pre>
              </div>

              {/* Build Script */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                    2. Perintah Build Installer .EXE Pembeli (Terisolasi dari Secret Server):
                  </h3>
                  <button
                    onClick={() => copyText(buildCommandScript, "build")}
                    className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-400 hover:underline flex items-center gap-1"
                  >
                    {copiedCode === "build" ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedCode === "build" ? "Tersalin" : "Salin Perintah"}</span>
                  </button>
                </div>
                <pre className="p-3.5 bg-slate-900 dark:bg-slate-950 text-slate-100 rounded-xl font-mono text-[11px] overflow-x-auto leading-relaxed border border-slate-800">
                  {buildCommandScript}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 text-[11px] text-slate-500 dark:text-slate-400">
          <span>Webhook Mayar.id, Lynk.id &amp; Scalev terisolasi aman di sisi server backend</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
