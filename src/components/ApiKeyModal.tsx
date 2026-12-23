import React, { useState, useEffect } from "react";
import {
  X,
  Key,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Eye,
  EyeOff,
  Copy,
  Check,
  RefreshCw,
  Trash2,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  getUserApiKey,
  setUserApiKey,
  removeUserApiKey,
  validateApiKeyOnServer,
} from "../utils/apiKeyStorage.ts";

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onKeyChanged?: () => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  onClose,
  onKeyChanged,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    success?: boolean;
    message?: string;
  } | null>(null);
  const [hasCopiedUrl, setHasCopiedUrl] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setApiKeyInput(getUserApiKey());
      setTestResult(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const currentStoredKey = getUserApiKey();
  const isKeySaved = Boolean(currentStoredKey);

  const handleTestConnection = async () => {
    if (!apiKeyInput.trim()) {
      setTestResult({
        success: false,
        message: "Silakan masukkan API Key Gemini terlebih dahulu.",
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);

    const res = await validateApiKeyOnServer(apiKeyInput.trim());
    setIsTesting(false);
    if (res.valid) {
      setTestResult({
        success: true,
        message: res.message || "Koneksi sukses! API Key valid dan siap digunakan.",
      });
    } else {
      setTestResult({
        success: false,
        message: res.message || "Gagal memverifikasi API Key.",
      });
    }
  };

  const handleSave = () => {
    const trimmed = apiKeyInput.trim();
    setUserApiKey(trimmed);
    if (onKeyChanged) onKeyChanged();
    onClose();
  };

  const handleRemove = () => {
    removeUserApiKey();
    setApiKeyInput("");
    setTestResult({
      success: true,
      message: "API Key pribadi telah dihapus. Sistem kembali ke Server AI bawaan.",
    });
    if (onKeyChanged) onKeyChanged();
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setApiKeyInput(text.trim());
        setTestResult(null);
      }
    } catch {
      // Fallback
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 dark:bg-black/75 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-400 flex items-center justify-center">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Pengaturan API Key Mandiri (BYOK)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Gunakan Google Gemini API Key Anda sendiri untuk menyusun skripsi
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-xs text-slate-700 dark:text-slate-300">
          {/* Status Badge */}
          <div
            className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
              isKeySaved
                ? "bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-950 dark:text-emerald-200"
                : "bg-blue-50/70 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/80 text-blue-950 dark:text-blue-200"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {isKeySaved ? (
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-pulse" />
              ) : (
                <Zap className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              )}
              <div>
                <div className="font-bold text-xs">
                  {isKeySaved
                    ? "Status: API Key Mandiri Aktif"
                    : "Status: Server AI Bawaan Aktif"}
                </div>
                <div className="text-[11px] opacity-80">
                  {isKeySaved
                    ? "Seluruh pembuatan naskah & telaah AI menggunakan kuota mandiri Anda."
                    : "Aplikasi menggunakan server default. Anda dapat memasang kunci sendiri di bawah."}
                </div>
              </div>
            </div>

            {isKeySaved && (
              <button
                onClick={handleRemove}
                className="px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/60 rounded-lg border border-rose-300 dark:border-rose-800 transition-colors flex items-center gap-1 shrink-0"
                title="Hapus API Key mandiri dan kembali ke server default"
              >
                <Trash2 className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {/* Key Input Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-800 dark:text-slate-200">
                Google Gemini API Key
              </label>
              <button
                type="button"
                onClick={handlePaste}
                className="text-emerald-800 dark:text-emerald-400 hover:text-emerald-900 dark:hover:text-emerald-300 font-semibold text-[11px] flex items-center gap-1"
              >
                Tempel dari Clipboard
              </button>
            </div>

            <div className="relative flex items-center">
              <input
                type={showKey ? "text" : "password"}
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  setTestResult(null);
                }}
                placeholder="Contoh: AIzaSyB..."
                className="w-full px-3.5 py-2.5 pr-20 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:border-transparent transition-all"
              />

              <div className="absolute right-2 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-md"
                  title={showKey ? "Sembunyikan Kunci" : "Tampilkan Kunci"}
                >
                  {showKey ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>
                Kunci Anda disimpan dengan aman di perangkat lokal (browser / .exe)
                dan tidak dibagikan ke pengguna lain.
              </span>
            </p>
          </div>

          {/* Connection Test Feedback */}
          {testResult && (
            <div
              className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                testResult.success
                  ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                  : "bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200"
              }`}
            >
              {testResult.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
              )}
              <div className="text-xs leading-relaxed">
                {testResult.message}
              </div>
            </div>
          )}

          {/* Tutorial / Steps to get free API key */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-slate-100 text-xs flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                Cara Mendapatkan API Key Gratis (100% Free):
              </span>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] font-bold text-emerald-800 dark:text-emerald-400 hover:underline flex items-center gap-1"
              >
                <span>Buka Google AI Studio</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <ol className="list-decimal list-inside space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <li>
                Buka situs resmi <strong>aistudio.google.com/app/apikey</strong> lalu login menggunakan akun Google Anda.
              </li>
              <li>
                Klik tombol biru <strong>"Create API key"</strong> dan pilih proyek baru (*Create key in new project*).
              </li>
              <li>
                Salin teks kunci API yang diawali <code className="px-1 py-0.5 bg-slate-200/70 dark:bg-slate-900 rounded">AIzaSy...</code>, lalu tempelkan di kolom input di atas.
              </li>
            </ol>

            <div className="pt-1 text-[10px] text-slate-400 dark:text-slate-500">
              *Catatan: Google AI Studio menyediakan kuota gratis harian yang sangat melimpah untuk kebutuhan pengerjaan skripsi & tugas akhir mahasiswa.
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={isTesting || !apiKeyInput.trim()}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? "animate-spin text-emerald-700 dark:text-emerald-400" : ""}`} />
            <span>{isTesting ? "Menguji Koneksi..." : "Uji Koneksi"}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-xl hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 dark:bg-emerald-700 hover:bg-emerald-900 dark:hover:bg-emerald-600 rounded-xl transition-colors shadow-xs"
            >
              Simpan & Terapkan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
