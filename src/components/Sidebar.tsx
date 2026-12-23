import React, { useState, useRef } from "react";
import {
  CheckCircle2,
  Clock,
  Award,
  ChevronDown,
  X,
  ShieldCheck,
  Lock,
  Key,
  FolderOpen,
  Upload,
  Download,
  Plus,
  Terminal,
  Home,
} from "lucide-react";
import { ThesisProject, ChapterData } from "../types/thesis.ts";
import { exportProjectFile } from "../utils/storage.ts";
import { ActiveLicenseInfo, isExeClientMode } from "../utils/licenseStorage.ts";
import { getPlanDefaults } from "../../shared/licensePlans.ts";
import { ChapterProgressChart } from "./ChapterProgressChart.tsx";

interface SidebarProps {
  project: ThesisProject;
  projects: ThesisProject[];
  onSelectProject: (id: string) => void;
  onNewProject: () => void;
  onImportProject: (file: File) => void;
  activeChapterId: string;
  onSelectChapter: (chapterId: string) => void;
  isOpenMobile?: boolean;
  onCloseMobile?: () => void;
  activeLicense: ActiveLicenseInfo | null;
  onOpenLicenseModal: () => void;
  onRequireUpgrade: (reason: string) => void;
  hasUserApiKey: boolean;
  onOpenApiKeyModal: () => void;
  onOpenFirebaseTerminal: () => void;
  userEmail?: string | null;
  onOpenLanding?: () => void;
}

const CHAPTER_GROUPS: {
  label: string;
  keys: (keyof ThesisProject["chapters"])[];
}[] = [
  {
    label: "Bagian Awal",
    keys: ["cover", "abstrak"],
  },
  {
    label: "Isi Utama (BAB I–V)",
    keys: ["bab1", "bab2", "bab3", "bab4", "bab5"],
  },
  {
    label: "Bagian Akhir",
    keys: ["daftpustaka"],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  project,
  projects,
  onSelectProject,
  onNewProject,
  onImportProject,
  activeChapterId,
  onSelectChapter,
  isOpenMobile = false,
  onCloseMobile,
  activeLicense,
  onOpenLicenseModal,
  onRequireUpgrade,
  hasUserApiKey,
  onOpenApiKeyModal,
  onOpenFirebaseTerminal,
  userEmail,
  onOpenLanding,
}) => {
  const canExport = Boolean(activeLicense && activeLicense.allowExport && activeLicense.tier !== "trial");
  const [showProjectMenu, setShowProjectMenu] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Calculate completion percentage across core 7 sections
  const progressKeys: (keyof ThesisProject["chapters"])[] = [
    "cover",
    "abstrak",
    "bab1",
    "bab2",
    "bab3",
    "bab4",
    "bab5",
  ];
  const completedCount = progressKeys.filter(
    (k) => project.chapters[k]?.status === "completed"
  ).length;
  const progressPercent = Math.min(
    100,
    Math.round((completedCount / progressKeys.length) * 100)
  );

  const getWordCount = (text?: string) => {
    const trimmed = (text || "").trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  };

  const getStatusIcon = (status: ChapterData["status"], isActive: boolean) => {
    switch (status) {
      case "completed":
        return (
          <CheckCircle2
            className={`w-3.5 h-3.5 shrink-0 ${
              isActive ? "text-emerald-200" : "text-emerald-600 dark:text-emerald-400"
            }`}
          />
        );
      case "reviewed":
        return (
          <Award
            className={`w-3.5 h-3.5 shrink-0 ${
              isActive ? "text-blue-200" : "text-blue-600 dark:text-blue-400"
            }`}
          />
        );
      case "in_progress":
        return (
          <Clock
            className={`w-3.5 h-3.5 shrink-0 ${
              isActive ? "text-amber-200" : "text-amber-500 dark:text-amber-400"
            }`}
          />
        );
      default:
        return (
          <span
            className={`w-1.5 h-1.5 rounded-full ml-1 mr-1 shrink-0 ${
              isActive ? "bg-emerald-200" : "bg-slate-300 dark:bg-slate-600"
            }`}
          />
        );
    }
  };

  const handleChapterClick = (key: string) => {
    onSelectChapter(key);
    if (onCloseMobile) onCloseMobile();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportProject(file);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 select-none transition-colors duration-150">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".asistenskripsi,.asistendosen,.json"
        className="hidden"
      />

      {/* Mobile Drawer Header */}
      <div className="lg:hidden px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <img
            src="/logo-header.webp"
            alt="Logo Asisten Skripsi"
            width={28}
            height={28}
            decoding="async"
            className="w-7 h-7 rounded-lg object-cover shrink-0 border border-amber-500/30 bg-[#02171d]"
          />
          <span className="font-bold text-xs text-slate-900 dark:text-slate-100">
            Navigasi Skripsi
          </span>
        </div>
        <button
          onClick={onCloseMobile}
          className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800"
          aria-label="Tutup Menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Section 1: Active Thesis Project Switcher & Progress */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 relative">
        <button
          type="button"
          onClick={() => setShowProjectMenu((prev) => !prev)}
          className="w-full text-left group flex items-start justify-between gap-2 rounded-lg p-1.5 -m-1.5 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-colors"
          title="Klik untuk beralih proyek atau cadangkan berkas"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-400 mb-0.5">
              <FolderOpen className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {project.degree} · {project.department}
              </span>
            </div>
            <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
              {project.title}
            </h2>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-1 transition-transform ${
              showProjectMenu ? "rotate-180" : ""
            }`}
          />
        </button>

        {/* Project Switcher Popover */}
        {showProjectMenu && (
          <div className="absolute left-3 right-3 top-[calc(100%-4px)] z-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-2 text-xs">
            <div className="px-3 py-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
              Proyek Tersimpan ({projects.length})
            </div>
            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSelectProject(p.id);
                    setShowProjectMenu(false);
                  }}
                  className={`w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${
                    p.id === project.id
                      ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-300 font-semibold"
                      : "text-slate-700 dark:text-slate-200"
                  }`}
                >
                  <div className="line-clamp-1 text-xs">{p.title}</div>
                  <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                    {p.studentName} · {p.academicYear}
                  </div>
                </button>
              ))}
            </div>
            <div className="mt-1.5 pt-2 px-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  fileInputRef.current?.click();
                  setShowProjectMenu(false);
                }}
                className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center gap-1"
              >
                <Upload className="w-3 h-3" /> Impor
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowProjectMenu(false);
                  if (!canExport) {
                    onRequireUpgrade(
                      "Fitur Unduh & Cadangkan berkas (.asistenskripsi) tidak tersedia pada paket Uji Coba Gratis. Upgrade ke paket Reguler atau VIP untuk mengunduh cadangan proyek."
                    );
                    return;
                  }
                  exportProjectFile(project);
                }}
                className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center gap-1"
              >
                {canExport ? <Download className="w-3 h-3" /> : <Lock className="w-3 h-3 text-amber-600" />}
                <span>Cadangkan</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowProjectMenu(false);
                  onNewProject();
                }}
                className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-400 hover:underline flex items-center gap-0.5"
              >
                <Plus className="w-3 h-3" /> Baru
              </button>
            </div>
          </div>
        )}

        {/* Quiet 1-line author metadata & progress */}
        <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span className="truncate">{project.studentName}</span>
            <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums shrink-0">
              {completedCount}/{progressKeys.length} bab ({progressPercent}%)
            </span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-emerald-700 dark:bg-emerald-500 h-full transition-all duration-300 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Section 2: Recharts Word Progress Widget + Grouped Chapter List */}
      <nav
        aria-label="Sistematika Skripsi"
        className="flex-1 overflow-y-auto px-3 py-3 space-y-4"
      >
        <ChapterProgressChart
          project={project}
          activeChapterId={activeChapterId}
          onSelectChapter={handleChapterClick}
        />

        {CHAPTER_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            <div className="px-2 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.keys.map((key) => {
                const chapter = project.chapters[key];
                if (!chapter) return null;
                const isActive = activeChapterId === key;
                const words = getWordCount(chapter.content);

                return (
                  <button
                    key={key}
                    onClick={() => handleChapterClick(key)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 ${
                      isActive
                        ? "bg-emerald-800 dark:bg-emerald-700 text-white font-semibold"
                        : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {getStatusIcon(chapter.status, isActive)}
                      <span className="truncate">
                        <span
                          className={
                            isActive
                              ? "text-emerald-100 font-medium"
                              : "text-slate-400 dark:text-slate-500 font-medium"
                          }
                        >
                          {chapter.shortTitle}
                        </span>
                        <span className="mx-1 opacity-40">·</span>
                        <span>{chapter.subtitle}</span>
                      </span>
                    </div>
                    {words > 0 && (
                      <span
                        className={`text-[10px] font-mono tabular-nums shrink-0 ${
                          isActive
                            ? "text-emerald-100"
                            : "text-slate-400 dark:text-slate-500"
                        }`}
                      >
                        {words}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Section 3: Compact Settings & Status Footer */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-1 text-xs">
        <button
          onClick={() => {
            onOpenApiKeyModal();
            if (onCloseMobile) onCloseMobile();
          }}
          className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Key
              className={`w-3.5 h-3.5 shrink-0 ${
                hasUserApiKey
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-slate-400 dark:text-slate-500"
              }`}
            />
            <span className="truncate font-medium">
              {hasUserApiKey ? "Gemini API Mandiri" : "Pasang API Key"}
            </span>
          </div>
          <span
            className={`text-[11px] font-medium shrink-0 ${
              hasUserApiKey
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-slate-400 dark:text-slate-500"
            }`}
          >
            {hasUserApiKey ? "Aktif" : "Atur"}
          </span>
        </button>

        <button
          onClick={() => {
            onOpenLicenseModal();
            if (onCloseMobile) onCloseMobile();
          }}
          className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            {activeLicense ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            )}
            <span className="truncate font-medium">
              {activeLicense
                ? `${getPlanDefaults(activeLicense.tier).name} · ${activeLicense.ownerName}`
                : userEmail
                ? userEmail
                : "Masuk Gmail & Paket"}
            </span>
          </div>
          <span
            className={`text-[11px] font-medium shrink-0 ${
              activeLicense
                ? activeLicense.tier === "trial"
                  ? "text-amber-700 dark:text-amber-400"
                  : "text-emerald-700 dark:text-emerald-400"
                : "text-amber-700 dark:text-amber-400"
            }`}
          >
            {activeLicense
              ? `${activeLicense.usedProjects}/${activeLicense.maxProjects} Judul`
              : userEmail
              ? "Pilih Paket"
              : "Masuk"}
          </span>
        </button>

        {!isExeClientMode() && onOpenLanding && (
          <button
            onClick={() => {
              onOpenLanding();
              if (onCloseMobile) onCloseMobile();
            }}
            className="md:hidden w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
          >
            <div className="flex items-center gap-2">
              <Home className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
              <span className="font-medium">Halaman Depan</span>
            </div>
          </button>
        )}

        {!isExeClientMode() && (
          <button
            onClick={() => {
              onOpenFirebaseTerminal();
              if (onCloseMobile) onCloseMobile();
            }}
            className="md:hidden w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
          >
            <div className="flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
              <span className="font-medium">Terminal Admin Firebase</span>
            </div>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex flex-col w-68 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-[calc(100vh-56px)] shrink-0">
        {sidebarContent}
      </aside>

      {/* Mobile Off-canvas Sliding Drawer */}
      {isOpenMobile && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-slate-900/60 dark:bg-black/70 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 w-72 max-w-[85vw] h-full shadow-2xl flex flex-col bg-white dark:bg-slate-900">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
