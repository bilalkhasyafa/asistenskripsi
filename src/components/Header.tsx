import React from "react";
import {
  Plus,
  FileDown,
  Maximize2,
  Minimize2,
  Menu,
  X,
  Lock,
  Sun,
  Moon,
  Terminal,
  Cloud,
  Loader2,
  UserCheck,
} from "lucide-react";
import { isExeClientMode, isSellerConsoleEnabled } from "../utils/licenseStorage.ts";

interface HeaderProps {
  onNewProject: () => void;
  onOpenStandards: () => void;
  onOpenExeHub: () => void;
  onOpenPrintPreview: () => void;
  onExportDocx: () => void;
  isExportingDocx: boolean;
  isOpenMobileSidebar: boolean;
  onToggleMobileSidebar: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  isLicensed: boolean;
  canExport: boolean;
  onOpenFirebaseTerminal: () => void;
  userEmail?: string | null;
  userDisplayName?: string | null;
  cloudSyncStatus?: "idle" | "syncing" | "synced" | "error";
  onOpenAccountModal?: () => void;
  onOpenLanding?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onNewProject,
  onOpenStandards,
  onOpenExeHub,
  onOpenPrintPreview,
  onExportDocx,
  isExportingDocx,
  isOpenMobileSidebar,
  onToggleMobileSidebar,
  isFullscreen,
  onToggleFullscreen,
  isDarkMode,
  onToggleDarkMode,
  isLicensed,
  canExport,
  onOpenFirebaseTerminal,
  userEmail,
  userDisplayName,
  cloudSyncStatus = "idle",
  onOpenAccountModal,
  onOpenLanding,
}) => {
  const exeMode = isExeClientMode();

  return (
    <header className="sticky top-0 z-30 h-14 flex items-center justify-between gap-4 px-4 sm:px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 select-none transition-colors duration-150">
      {/* Zone 1: Mobile Menu Toggle + Single-Line Brand Wordmark */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          onClick={onToggleMobileSidebar}
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title="Buka Daftar Bab & Proyek"
          aria-label="Toggle Sidebar"
        >
          {isOpenMobileSidebar ? (
            <X className="w-5 h-5" />
          ) : (
            <Menu className="w-5 h-5" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenLanding}
          disabled={exeMode || !onOpenLanding}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left disabled:cursor-default"
          title={!exeMode && onOpenLanding ? "Kembali ke Halaman Depan" : undefined}
        >
          <img
            src="/logo-header.webp"
            alt="Logo Asisten Skripsi"
            width={36}
            height={36}
            decoding="async"
            className="w-9 h-9 rounded-lg object-cover shrink-0 border border-amber-500/30 bg-[#02171d]"
          />
          <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Asisten Skripsi
          </span>
        </button>
      </div>

      {/* Zone 2: Clean Single-Line Navigation Links */}
      <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-600 dark:text-slate-300">
        {!exeMode && onOpenLanding && (
          <button
            onClick={onOpenLanding}
            className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Beranda
          </button>
        )}

        <button
          onClick={onOpenPrintPreview}
          className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
        >
          Pratinjau A4
        </button>

        <button
          onClick={onOpenStandards}
          className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
        >
          Standar Format
        </button>

        {!exeMode && (
          <button
            onClick={onOpenFirebaseTerminal}
            className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <Terminal className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
            <span>Terminal Admin</span>
          </button>
        )}

        {isSellerConsoleEnabled() && (
          <button
            onClick={onOpenExeHub}
            className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Produk .exe
          </button>
        )}
      </nav>

      {/* Zone 3: Compact View Controls + Gmail/Cloud + Export & Primary CTA */}
      <div className="flex items-center gap-2 shrink-0">
        {!exeMode && onOpenAccountModal && (
          <button
            type="button"
            onClick={onOpenAccountModal}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              userEmail
                ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40"
            }`}
            title={
              userEmail
                ? `Masuk sebagai ${userEmail} · Status Cloud: ${
                    cloudSyncStatus === "syncing"
                      ? "Menyimpan..."
                      : cloudSyncStatus === "error"
                      ? "Gagal sinkron"
                      : "Tersinkron"
                  }`
                : "Masuk dengan Gmail untuk sinkronisasi Cloud & bebas pindah perangkat"
            }
          >
            {userEmail ? (
              cloudSyncStatus === "syncing" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700 dark:text-emerald-400" />
              ) : (
                <Cloud
                  className={`w-3.5 h-3.5 ${
                    cloudSyncStatus === "error"
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-emerald-700 dark:text-emerald-400"
                  }`}
                />
              )
            ) : (
              <UserCheck className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline max-w-28 truncate">
              {userEmail
                ? cloudSyncStatus === "syncing"
                  ? "Menyimpan..."
                  : userDisplayName || userEmail.split("@")[0]
                : "Masuk Gmail"}
            </span>
          </button>
        )}

        <button
          onClick={onToggleDarkMode}
          className="p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          title={isDarkMode ? "Mode Terang" : "Mode Gelap"}
          aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
          aria-pressed={isDarkMode}
        >
          {isDarkMode ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>

        <button
          onClick={onToggleFullscreen}
          className="hidden sm:inline-flex p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          title={isFullscreen ? "Keluar Layar Penuh" : "Mode Layar Penuh"}
          aria-label="Toggle Fullscreen"
        >
          {isFullscreen ? (
            <Minimize2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          ) : (
            <Maximize2 className="w-4 h-4" />
          )}
        </button>

        <button
          onClick={onExportDocx}
          disabled={isExportingDocx}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          title={
            canExport
              ? "Ekspor naskah ke Microsoft Word (.docx)"
              : isLicensed
              ? "Ekspor .docx terkunci di paket Uji Coba Gratis (Upgrade ke Reguler/VIP)"
              : "Masuk Gmail & aktifkan paket Reguler/VIP untuk ekspor DOCX"
          }
        >
          {canExport ? (
            <FileDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          ) : (
            <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          )}
          <span className="hidden sm:inline">
            {isExportingDocx ? "Mengekspor..." : "Ekspor DOCX"}
          </span>
        </button>

        <button
          onClick={onNewProject}
          className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-800 dark:bg-emerald-700 rounded-lg hover:bg-emerald-900 dark:hover:bg-emerald-600 transition-colors whitespace-nowrap shrink-0"
          title="Buat Proyek Skripsi Baru"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Proyek Baru</span>
        </button>
      </div>
    </header>
  );
};
