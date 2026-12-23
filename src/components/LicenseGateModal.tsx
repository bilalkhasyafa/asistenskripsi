import React, { useEffect, useState } from "react";
import {
  X,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Cpu,
  CheckCircle2,
  AlertCircle,
  Loader2,
  LogOut,
  Lock,
  UserCheck,
  Settings,
  Terminal,
  Sparkles,
  ExternalLink,
  Check,
  Crown,
  BookOpen,
  Clock,
  Copy,
  Cloud,
  RefreshCw,
} from "lucide-react";
import {
  ActiveLicenseInfo,
  getOrCreateDeviceId,
  getDeviceLabel,
  activateLicenseOnServer,
  deactivateDeviceOnServer,
  getSaasCheckoutUrls,
  isExeClientMode,
  isSellerConsoleEnabled,
} from "../utils/licenseStorage.ts";
import { SAAS_PUBLIC_PLANS, getPlanDefaults } from "../../shared/licensePlans.ts";
import { useFirebase } from "../contexts/FirebaseContext.tsx";

interface LicenseGateModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeLicense: ActiveLicenseInfo | null;
  lockedReason?: string | null;
  onLicenseUpdated: (info: ActiveLicenseInfo | null) => void;
  onOpenSellerPanel: () => void;
  onOpenFirebaseTerminal?: () => void;
}

export const LicenseGateModal: React.FC<LicenseGateModalProps> = ({
  isOpen,
  onClose,
  activeLicense,
  lockedReason,
  onLicenseUpdated,
  onOpenSellerPanel,
  onOpenFirebaseTerminal,
}) => {
  const exeMode = isExeClientMode();
  const {
    user,
    saasReady,
    isSigningIn,
    authError,
    sessionNotice,
    canClaimTrial,
    subscriptionMessage,
    clearSessionNotice,
    signInWithGoogle,
    signOutUser,
    claimGmailTrial,
    redeemGmailKey,
    refreshSubscription,
  } = useFirebase();

  const [activeTab, setActiveTab] = useState<"plans" | "activate">("plans");
  const [licenseKeyInput, setLicenseKeyInput] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");

  const [isProcessing, setIsProcessing] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const wasLoggedOutOnOpenRef = React.useRef(false);

  useEffect(() => {
    if (isOpen) {
      setFeedback(null);
      if (!user || !saasReady || !activeLicense) {
        wasLoggedOutOnOpenRef.current = true;
      }
      if (lockedReason && activeLicense?.tier === "trial") {
        setActiveTab("plans");
      }
    } else {
      wasLoggedOutOnOpenRef.current = false;
    }
  }, [isOpen, lockedReason, activeLicense?.tier]);

  // Auto-close modal right after Gmail sign-in activates Trial / Reguler / VIP / Admin VIP
  useEffect(() => {
    if (!isOpen || exeMode || !wasLoggedOutOnOpenRef.current) return;
    if (!user || !saasReady || !activeLicense) return;

    const lowerReason = lockedReason?.toLowerCase() || "";
    const isExportLockOnTrial =
      (lowerReason.includes("ekspor") || lowerReason.includes("cetak")) &&
      !activeLicense.allowExport;

    wasLoggedOutOnOpenRef.current = false;
    if (!isExportLockOnTrial) {
      onClose();
    }
  }, [isOpen, exeMode, user, saasReady, activeLicense, lockedReason, onClose]);

  if (!isOpen) return null;

  const deviceId = getOrCreateDeviceId();
  const deviceLabel = getDeviceLabel();
  const { regulerUrl, vipUrl, whatsappUrl } = getSaasCheckoutUrls();
  const activePlanSpec = activeLicense ? getPlanDefaults(activeLicense.tier) : null;

  const quotaMetrics = (() => {
    if (!activeLicense) return null;
    const maxProjects = Math.max(1, activeLicense.maxProjects);
    const usedProjects = Math.max(0, activeLicense.usedProjects);
    const remainingProjects = Math.max(0, maxProjects - usedProjects);
    const remainingPct = Math.min(
      100,
      Math.max(0, Math.round((remainingProjects / maxProjects) * 100))
    );
    const usedPct = Math.min(100, Math.max(0, Math.round((usedProjects / maxProjects) * 100)));
    const isFull = remainingProjects === 0;
    const isLow = !isFull && (remainingProjects === 1 || remainingPct <= 25);
    return {
      maxProjects,
      usedProjects,
      remainingProjects,
      remainingPct,
      usedPct,
      isFull,
      isLow,
    };
  })();

  const durationMetrics = (() => {
    if (!activeLicense) return null;
    if (!activeLicense.expiresAt) {
      return {
        isLifetime: true,
        isExpired: false,
        isExpiringSoon: false,
        headline: "Seumur Hidup",
        subtext: "Masa aktif permanen tanpa batas waktu",
        remainingPct: 100,
      };
    }

    const expMs = new Date(activeLicense.expiresAt).getTime();
    const diffMs = Math.max(0, expMs - Date.now());
    const hoursLeft = Math.ceil(diffMs / (1000 * 60 * 60));
    const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    const totalDays = Math.max(daysLeft, activePlanSpec?.durationDays || 30);
    const remainingPct =
      diffMs <= 0 ? 0 : Math.min(100, Math.max(2, Math.round((daysLeft / totalDays) * 100)));
    const isExpired = diffMs <= 0;
    const isExpiringSoon = !isExpired && (daysLeft <= 3 || remainingPct <= 15);
    const formattedDate = new Date(activeLicense.expiresAt).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

    const headline = isExpired
      ? "Kedaluwarsa"
      : daysLeft <= 1 && hoursLeft < 24
      ? `${hoursLeft} Jam Tersisa`
      : `${daysLeft} Hari Tersisa`;

    return {
      isLifetime: false,
      isExpired,
      isExpiringSoon,
      headline,
      subtext: `Berakhir ${formattedDate} · durasi paket ${totalDays} hari`,
      remainingPct,
    };
  })();

  const handleCopyLicenseKey = () => {
    if (!activeLicense?.licenseKey) return;
    navigator.clipboard?.writeText(activeLicense.licenseKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 1800);
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseKeyInput.trim()) {
      setFeedback({
        type: "error",
        text: "Silakan masukkan Kode Lisensi resmi terlebih dahulu.",
      });
      return;
    }

    setIsProcessing(true);
    setFeedback(null);

    if (!exeMode) {
      const res = await redeemGmailKey(licenseKeyInput.trim());
      setIsProcessing(false);
      if (res.success) {
        setFeedback({ type: "success", text: res.message });
        setLicenseKeyInput("");
        setTimeout(() => {
          setFeedback(null);
          onClose();
        }, 900);
      } else {
        setFeedback({ type: "error", text: res.message });
      }
      return;
    }

    const res = await activateLicenseOnServer({
      licenseKey: licenseKeyInput.trim(),
      ownerName: ownerName.trim() || undefined,
      ownerEmail: ownerEmail.trim() || undefined,
    });

    setIsProcessing(false);

    if (res.success && res.licenseInfo) {
      setFeedback({ type: "success", text: res.message });
      onLicenseUpdated(res.licenseInfo);
      setTimeout(() => {
        setFeedback(null);
        onClose();
      }, 900);
    } else {
      setFeedback({
        type: "error",
        text: res.message || "Aktivasi gagal. Periksa kembali kode lisensi Anda.",
      });
    }
  };

  const handleClaimTrialGmail = async () => {
    setIsProcessing(true);
    setFeedback(null);
    const res = await claimGmailTrial();
    setIsProcessing(false);

    if (res.success) {
      setFeedback({
        type: "success",
        text: res.message || "Paket Uji Coba Gratis (2 Judul · 2 Minggu) berhasil diaktifkan!",
      });
      setTimeout(() => {
        setFeedback(null);
        onClose();
      }, 900);
    } else {
      setFeedback({
        type: "error",
        text: res.message || "Gagal mengaktifkan Uji Coba Gratis.",
      });
    }
  };

  const handleSignOutOrDeactivate = async () => {
    setIsProcessing(true);
    setFeedback(null);
    if (!exeMode) {
      await signOutUser();
      setIsProcessing(false);
      setFeedback({
        type: "success",
        text: "Anda telah keluar dari akun Gmail di browser ini.",
      });
      return;
    }

    const res = await deactivateDeviceOnServer();
    setIsProcessing(false);
    onLicenseUpdated(null);
    setFeedback({
      type: res.success ? "success" : "error",
      text: res.message,
    });
  };

  const renderPaidPlanAction = (planTier: "reguler" | "vip") => {
    const checkoutUrl = planTier === "vip" ? vipUrl : regulerUrl;
    const label = planTier === "vip" ? "Beli VIP (Rp 199.000)" : "Beli Reguler (Rp 99.000)";

    if (checkoutUrl) {
      return (
        <a
          href={checkoutUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`w-full py-2 px-3 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors ${
            planTier === "reguler"
              ? "bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white"
              : "bg-amber-600 hover:bg-amber-700 text-white"
          }`}
        >
          <span>{label}</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      );
    }

    if (whatsappUrl) {
      return (
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`w-full py-2 px-3 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors ${
            planTier === "reguler"
              ? "bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white"
              : "bg-amber-600 hover:bg-amber-700 text-white"
          }`}
        >
          <span>Order via WhatsApp</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      );
    }

    return (
      <button
        type="button"
        onClick={() => setActiveTab("activate")}
        className={`w-full py-2 px-3 rounded-xl text-[11px] font-bold transition-colors ${
          planTier === "reguler"
            ? "bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white"
            : "bg-amber-600 hover:bg-amber-700 text-white"
        }`}
      >
        Tautkan Kode {planTier === "vip" ? "VIP" : "Reguler"}
      </button>
    );
  };

  const renderPlanCards = () => (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      {SAAS_PUBLIC_PLANS.map((plan) => {
        const isPopular = plan.tier === "reguler";
        const isVip = plan.tier === "vip";
        return (
          <div
            key={plan.tier}
            className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
              isPopular
                ? "border-emerald-500 dark:border-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/30 ring-1 ring-emerald-500/30"
                : isVip
                ? "border-amber-400 dark:border-amber-700 bg-amber-50/30 dark:bg-amber-950/20"
                : "border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40"
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                  {plan.name}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[9px] font-extrabold ${
                    isPopular
                      ? "bg-emerald-800 text-white"
                      : isVip
                      ? "bg-amber-600 text-white"
                      : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {plan.badge}
                </span>
              </div>

              <div className="mt-1.5">
                <span className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {plan.priceDisplay}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-1">
                  / {plan.durationLabel}
                </span>
              </div>

              <ul className="mt-3 space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                {plan.highlights.map((h, idx) => {
                  const isBlockedFeature = h.toLowerCase().includes("tanpa ekspor");
                  return (
                    <li key={idx} className="flex items-start gap-1.5">
                      {isBlockedFeature ? (
                        <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      ) : (
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      )}
                      <span
                        className={
                          isBlockedFeature ? "text-amber-800 dark:text-amber-300 font-medium" : ""
                        }
                      >
                        {h}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            {plan.tier === "trial" ? (
              !exeMode && !user ? (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  disabled={isSigningIn}
                  className="w-full py-2 px-3 rounded-xl text-[11px] font-bold bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Masuk Gmail untuk Uji Coba</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleClaimTrialGmail()}
                  disabled={isProcessing || (!exeMode && !canClaimTrial)}
                  className="w-full py-2 px-3 rounded-xl text-[11px] font-bold bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {isProcessing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {!exeMode && !canClaimTrial
                      ? "Uji Coba Sudah Diklaim"
                      : "Aktifkan Uji Coba Gratis"}
                  </span>
                </button>
              )
            ) : (
              renderPaidPlanAction(plan.tier as "reguler" | "vip")
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/75 dark:bg-black/80 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
        {/* Header */}
        <div
          className={`flex items-center justify-between px-5 py-4 border-b ${
            activeLicense
              ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/80"
              : "bg-slate-50 dark:bg-slate-900/90 border-slate-200 dark:border-slate-800"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                activeLicense
                  ? "bg-emerald-800 dark:bg-emerald-700 text-white"
                  : "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-400"
              }`}
            >
              {activeLicense ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {activeLicense
                  ? `Paket ${activePlanSpec?.name || activeLicense.tier} Aktif`
                  : !exeMode && !user
                  ? "Masuk Akun Gmail · Sinkron Cloud Skripsi"
                  : "Pilih Paket SaaS atau Tautkan Kode Lisensi"}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Bebas Pindah PC/Browser · 1 Sesi Aktif Bergantian · Naskah Tersimpan di Cloud
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
            aria-label="Tutup Modal Lisensi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 text-xs text-slate-700 dark:text-slate-300">
          {/* Session Replaced Notice */}
          {sessionNotice && (
            <div className="p-3.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 rounded-xl flex items-start justify-between gap-2.5 text-rose-900 dark:text-rose-200">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-xs">Sesi Otomatis Keluar (Login di Perangkat Lain)</div>
                  <p className="text-[11px] mt-0.5 leading-relaxed">{sessionNotice}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearSessionNotice}
                className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-900 hover:bg-rose-200"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Locked Feature / Upgrade Notice */}
          {lockedReason && (
            <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/80 rounded-xl flex items-start gap-2.5 text-amber-950 dark:text-amber-200">
              <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-xs">
                  {activeLicense ? "Perlu Upgrade Paket" : "Akses Memerlukan Akun & Paket Aktif"}
                </div>
                <p className="text-[11px] text-amber-900 dark:text-amber-200/90 mt-0.5 leading-relaxed">
                  {lockedReason}
                </p>
              </div>
            </div>
          )}

          {/* STEP 1 (WEB SAAS): NOT SIGNED IN WITH GMAIL YET */}
          {!exeMode && !user ? (
            <div className="space-y-4">
              <div className="p-5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 flex items-center justify-center mx-auto">
                  <Cloud className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Masuk dengan Akun Gmail Anda
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-lg mx-auto mt-1 leading-relaxed">
                    Satu akun Gmail dapat digunakan di laptop kampus, PC rumah, maupun HP secara{" "}
                    <strong>bergantian (sesi perangkat lama otomatis logout)</strong>, dan seluruh
                    bab skripsi Anda disinkronkan aman ke Cloud Firestore.
                  </p>
                </div>

                {authError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-[11px] text-left">
                    {authError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    wasLoggedOutOnOpenRef.current = true;
                    void signInWithGoogle();
                  }}
                  disabled={isSigningIn}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white font-bold text-xs shadow-sm transition-colors disabled:opacity-50"
                >
                  {isSigningIn ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Menghubungkan ke Gmail...</span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-4 h-4" />
                      <span>Masuk dengan Gmail Sekarang</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Pilihan Paket Tersedia
                </div>
                {renderPlanCards()}
              </div>
            </div>
          ) : !exeMode && user && !saasReady ? (
            <div className="py-12 text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-700 dark:text-emerald-400 mx-auto" />
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Menyiapkan Akun &amp; Paket Anda...
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Memeriksa status lisensi dan menyinkronkan sesi Gmail {user.email}
              </p>
            </div>
          ) : activeLicense ? (
            /* ACTIVE LICENSE COMPACT DASHBOARD */
            <div className="space-y-4">
              <div className="p-4 bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 rounded-2xl space-y-3.5">
                {/* Account Header Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-700/80 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {user?.displayName || activeLicense.ownerName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {user?.email || activeLicense.ownerEmail}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold text-white ${
                        activeLicense.tier === "trial" || activeLicense.tier === "vip"
                          ? "bg-amber-600"
                          : "bg-emerald-800 dark:bg-emerald-700"
                      }`}
                    >
                      PAKET {activePlanSpec?.name.toUpperCase()} · AKTIF
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyLicenseKey}
                      title="Salin kode lisensi"
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 transition-colors"
                    >
                      <span>{activeLicense.licenseKey}</span>
                      {copiedKey ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3 text-slate-400" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Visual Progress Bars */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {quotaMetrics && (
                    <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                          <span>Sisa Kuota Judul Skripsi</span>
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            quotaMetrics.isFull
                              ? "bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300"
                              : quotaMetrics.isLow
                              ? "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300"
                              : "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300"
                          }`}
                        >
                          {quotaMetrics.isFull
                            ? "Penuh"
                            : quotaMetrics.isLow
                            ? "Hampir Penuh"
                            : "Tersedia"}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {quotaMetrics.remainingProjects}{" "}
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            dari {quotaMetrics.maxProjects} Judul Tersisa
                          </span>
                        </div>
                        <span className="text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                          {quotaMetrics.remainingPct}%
                        </span>
                      </div>

                      <div
                        role="progressbar"
                        aria-label="Sisa kuota judul skripsi"
                        aria-valuemin={0}
                        aria-valuemax={quotaMetrics.maxProjects}
                        aria-valuenow={quotaMetrics.remainingProjects}
                        className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            quotaMetrics.isFull
                              ? "bg-rose-500"
                              : quotaMetrics.isLow
                              ? "bg-amber-500"
                              : "bg-emerald-600 dark:bg-emerald-500"
                          }`}
                          style={{
                            width: `${quotaMetrics.isFull ? 100 : Math.max(6, quotaMetrics.remainingPct)}%`,
                          }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                        <span>Terpakai: {quotaMetrics.usedProjects} judul</span>
                        <span>Maks. {quotaMetrics.maxProjects} judul</span>
                      </div>
                    </div>
                  )}

                  {durationMetrics && (
                    <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                          <span>Sisa Masa Aktif Lisensi</span>
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            durationMetrics.isExpired
                              ? "bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300"
                              : durationMetrics.isExpiringSoon
                              ? "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300"
                              : "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300"
                          }`}
                        >
                          {durationMetrics.isExpired
                            ? "Habis"
                            : durationMetrics.isExpiringSoon
                            ? "Segera Berakhir"
                            : "Aktif"}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {durationMetrics.headline}
                        </div>
                        <span className="text-[11px] font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                          {durationMetrics.remainingPct}%
                        </span>
                      </div>

                      <div
                        role="progressbar"
                        aria-label="Sisa masa aktif lisensi"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={durationMetrics.remainingPct}
                        className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            durationMetrics.isExpired
                              ? "bg-rose-500"
                              : durationMetrics.isExpiringSoon
                              ? "bg-amber-500"
                              : "bg-emerald-600 dark:bg-emerald-500"
                          }`}
                          style={{
                            width: `${durationMetrics.isExpired ? 100 : durationMetrics.remainingPct}%`,
                          }}
                        />
                      </div>

                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {durationMetrics.subtext}
                      </div>
                    </div>
                  )}
                </div>

                {/* Compact Capability & Single-Session Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] pt-0.5">
                  <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Ekspor .docx &amp; PDF:</span>
                    <span
                      className={`font-bold ${
                        activeLicense.allowExport
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-amber-700 dark:text-amber-400"
                      }`}
                    >
                      {activeLicense.allowExport ? "Terbuka" : "Terkunci (Uji Coba)"}
                    </span>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Sistem Login:</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {exeMode
                        ? `${activeLicense.usedDevices}/${activeLicense.maxDevices} PC`
                        : "Bebas Perangkat · 1 Sesi Aktif"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Upgrade Section if on Trial OR Quota almost full */}
              {(activeLicense.tier === "trial" ||
                !activeLicense.allowExport ||
                activeLicense.usedProjects >= activeLicense.maxProjects) && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Crown className="w-4 h-4 text-amber-600" />
                      <span>Upgrade Paket untuk Buka Ekspor &amp; Tambah Kuota Judul</span>
                    </h3>
                    <div className="flex items-center gap-3">
                      {!exeMode && (
                        <button
                          type="button"
                          onClick={() => void refreshSubscription()}
                          className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-800 flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Cek Status Paket</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveTab(activeTab === "activate" ? "plans" : "activate")}
                        className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-400 hover:underline"
                      >
                        {activeTab === "activate" ? "Lihat Daftar Paket" : "Sudah Beli? Tautkan Kode"}
                      </button>
                    </div>
                  </div>

                  {activeTab === "activate" ? (
                    <form
                      onSubmit={handleActivate}
                      className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl space-y-3"
                    >
                      <label className="block font-bold text-slate-800 dark:text-slate-200">
                        Masukkan Kode Lisensi Reguler / VIP Anda:
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={licenseKeyInput}
                          onChange={(e) => {
                            setLicenseKeyInput(e.target.value.toUpperCase());
                            setFeedback(null);
                          }}
                          placeholder="AD-REG7S-... / AD-VIP20S-..."
                          className="flex-1 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono uppercase"
                        />
                        <button
                          type="submit"
                          disabled={isProcessing}
                          className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white font-bold rounded-xl text-xs disabled:opacity-50"
                        >
                          {isProcessing ? "Memproses..." : "Tautkan Paket Baru"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {SAAS_PUBLIC_PLANS.filter((p) => p.tier !== "trial").map((plan) => (
                        <div
                          key={plan.tier}
                          className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                            plan.tier === "reguler"
                              ? "border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/25"
                              : "border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20"
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                                {plan.name}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                                {plan.durationLabel}
                              </span>
                            </div>
                            <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-1">
                              {plan.priceDisplay}
                            </div>
                            <ul className="mt-2.5 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                              {plan.highlights.map((h, i) => (
                                <li key={i} className="flex items-start gap-1.5">
                                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                  <span>{h}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          {renderPaidPlanAction(plan.tier as "reguler" | "vip")}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {feedback && (
                <div
                  className={`p-3 rounded-xl border flex items-start gap-2 ${
                    feedback.type === "success"
                      ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                      : "bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200"
                  }`}
                >
                  {feedback.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <span className="text-xs">{feedback.text}</span>
                </div>
              )}

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleSignOutOrDeactivate()}
                  disabled={isProcessing}
                  className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-800 rounded-xl transition-colors"
                >
                  {isProcessing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LogOut className="w-3.5 h-3.5" />
                  )}
                  <span>{exeMode ? "Lepas Browser/Perangkat Ini" : "Keluar Akun Gmail"}</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-800 dark:bg-emerald-700 hover:bg-emerald-900 dark:hover:bg-emerald-600 rounded-xl transition-colors"
                >
                  Lanjutkan Menulis
                </button>
              </div>
            </div>
          ) : (
            /* SIGNED IN WITH GMAIL BUT NO ACTIVE PLAN YET (OR LEGACY .EXE) */
            <div className="space-y-4">
              {!exeMode && user && (
                <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        Masuk sebagai {user.displayName || user.email}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {user.email} · Sinkron Cloud Skripsi Aktif
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void refreshSubscription()}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-50 flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Cek Paket</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void signOutUser()}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50"
                    >
                      Ganti Gmail
                    </button>
                  </div>
                </div>
              )}

              {subscriptionMessage && !lockedReason && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-300">
                  {subscriptionMessage}
                </div>
              )}

              {/* Mode Switcher */}
              <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("plans");
                    setFeedback(null);
                  }}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
                    activeTab === "plans"
                      ? "bg-white dark:bg-slate-900 text-emerald-900 dark:text-emerald-300 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  1. Pilih Paket SaaS / Uji Coba Gratis
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("activate");
                    setFeedback(null);
                  }}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
                    activeTab === "activate"
                      ? "bg-white dark:bg-slate-900 text-emerald-900 dark:text-emerald-300 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  }`}
                >
                  2. Tautkan Kode Lisensi (Email Checkout Beda)
                </button>
              </div>

              {activeTab === "plans" ? (
                <div className="space-y-4">
                  {renderPlanCards()}

                  {!exeMode && (
                    <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-[11px] text-blue-900 dark:text-blue-200">
                      <strong>Tips Otomatis:</strong> Saat membeli paket Reguler atau VIP di
                      Scalev, masukkan alamat Gmail yang sama (<strong>{user?.email}</strong>) agar
                      paket langsung aktif otomatis tanpa perlu mengetik kode lisensi.
                    </div>
                  )}

                  {feedback && (
                    <div
                      className={`p-3 rounded-xl border flex items-start gap-2 ${
                        feedback.type === "success"
                          ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                          : "bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200"
                      }`}
                    >
                      {feedback.type === "success" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
                      )}
                      <span className="text-xs leading-relaxed">{feedback.text}</span>
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleActivate} className="space-y-3.5">
                  {exeMode && (
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Cpu className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                            ID Perangkat Desktop
                          </div>
                          <div className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                            {deviceId}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {deviceLabel}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                      Kode Lisensi Resmi *
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={licenseKeyInput}
                        onChange={(e) => {
                          setLicenseKeyInput(e.target.value.toUpperCase());
                          setFeedback(null);
                        }}
                        placeholder="Contoh: AD-REG7S-... atau AD-VIP20S-..."
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 uppercase tracking-wider focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                      />
                    </div>
                  </div>

                  {exeMode && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Nama Lengkap Pembeli
                        </label>
                        <input
                          type="text"
                          value={ownerName}
                          onChange={(e) => setOwnerName(e.target.value)}
                          placeholder="Sesuai pembelian"
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Email Terdaftar
                        </label>
                        <input
                          type="email"
                          value={ownerEmail}
                          onChange={(e) => setOwnerEmail(e.target.value)}
                          placeholder="email@kampus.ac.id"
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  )}

                  {feedback && (
                    <div
                      className={`p-3 rounded-xl border flex items-start gap-2 ${
                        feedback.type === "success"
                          ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                          : "bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200"
                      }`}
                    >
                      {feedback.type === "success" ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
                      )}
                      <span className="text-xs leading-relaxed">{feedback.text}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isProcessing}
                    className="w-full py-2.5 px-4 bg-emerald-800 dark:bg-emerald-700 hover:bg-emerald-900 dark:hover:bg-emerald-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors shadow-xs disabled:opacity-50"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Memverifikasi Kode Lisensi...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>{exeMode ? "Aktivasi Lisensi Sekarang" : "Tautkan ke Akun Gmail"}</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-500 dark:text-slate-400">
            1 Akun Gmail · Bebas PC/Browser (Gantian 1 Sesi Aktif) · Sinkron Cloud Firestore
          </span>
          <div className="flex items-center gap-3 shrink-0">
            {!exeMode && onOpenFirebaseTerminal && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFirebaseTerminal();
                }}
                className="text-emerald-800 dark:text-emerald-400 hover:text-emerald-950 dark:hover:text-emerald-300 font-bold flex items-center gap-1"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>
            )}
            {isSellerConsoleEnabled() && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSellerPanel();
                }}
                className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-semibold flex items-center gap-1"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Panel Penjual</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
