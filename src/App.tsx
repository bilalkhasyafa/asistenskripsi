import React, { useState, useEffect, useRef } from "react";
import { CheckCircle2, AlertTriangle, X } from "lucide-react";
import { Header } from "./components/Header.tsx";
import { Sidebar } from "./components/Sidebar.tsx";
import { ChapterWorkspace } from "./components/ChapterWorkspace.tsx";
import { NewProjectModal } from "./components/NewProjectModal.tsx";
import { PrintPreviewModal } from "./components/PrintPreviewModal.tsx";
import { StandardsModal } from "./components/StandardsModal.tsx";
import { ExecutableHubModal } from "./components/ExecutableHubModal.tsx";
import { ApiKeyModal } from "./components/ApiKeyModal.tsx";
import { LicenseGateModal } from "./components/LicenseGateModal.tsx";
import { FirebaseTerminalModal } from "./components/FirebaseTerminalModal.tsx";
import { LandingPage } from "./components/LandingPage.tsx";
import { FirebaseErrorBoundary } from "./components/FirebaseErrorBoundary.tsx";
import { FirebaseProvider, useFirebase } from "./contexts/FirebaseContext.tsx";
import { ThesisProject, ChapterData } from "./types/thesis.ts";
import {
  loadProjects,
  saveProject,
  saveProjects,
  getActiveProjectId,
  setActiveProjectId,
  importProjectFile,
} from "./utils/storage.ts";
import { SAMPLE_PROJECTS } from "./data/defaultTemplates.ts";
import {
  exportThesisToDocx,
  downloadDocxBlob,
  LicenseRequiredError,
} from "./utils/docxExporter.ts";
import { hasUserApiKey } from "./utils/apiKeyStorage.ts";
import {
  ActiveLicenseInfo,
  getStoredLicense,
  verifyLicenseOnServer,
  registerProjectOnServer,
  clearStoredLicense,
  isExeClientMode,
  isSellerConsoleEnabled,
} from "./utils/licenseStorage.ts";
import {
  saveProjectToFirestore,
  subscribeToUserProjects,
} from "./services/firestoreProjectService.ts";

function AppShell() {
  const [projects, setProjects] = useState<ThesisProject[]>(() => loadProjects());
  const [activeProjectId, setActiveId] = useState<string>(() => getActiveProjectId());

  // Find active project or fallback to first
  const currentProject =
    projects.find((p) => p.id === activeProjectId) || projects[0];

  const [activeChapterId, setActiveChapterId] = useState<string>(
    currentProject?.lastActiveChapterId || "bab1"
  );

  // Modals state
  const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
  const [isStandardsOpen, setIsStandardsOpen] = useState(false);
  const [isExeHubOpen, setIsExeHubOpen] = useState(false);
  const [isPrintPreviewOpen, setIsPrintPreviewOpen] = useState(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [isLicenseModalOpen, setIsLicenseModalOpen] = useState(false);
  const [isFirebaseTerminalOpen, setIsFirebaseTerminalOpen] = useState<boolean>(() => {
    if (isExeClientMode()) return false;
    try {
      return typeof window !== "undefined" && new URLSearchParams(window.location.search).get("admin") === "1";
    } catch {
      return false;
    }
  });
  const [lockedFeatureReason, setLockedFeatureReason] = useState<string | null>(null);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Responsive, Fullscreen, Landing Page, BYOK, & License state
  const [isOpenMobileSidebar, setIsOpenMobileSidebar] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("asisten_dosen_theme");
      if (saved === "dark") return true;
      if (saved === "light") return false;
      return (
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches
      );
    } catch {
      return false;
    }
  });
  const exeMode = isExeClientMode();
  const [showLanding, setShowLanding] = useState<boolean>(() => !exeMode);
  const hasAutoEnteredWorkspaceRef = useRef(false);
  const wasLoggedInLandingRef = useRef(false);
  const isFirebaseTerminalOpenRef = useRef(isFirebaseTerminalOpen);
  isFirebaseTerminalOpenRef.current = isFirebaseTerminalOpen;
  const {
    user,
    authReady,
    saasReady,
    isSigningIn,
    activeSubscription,
    setActiveSubscription,
    signInWithGoogle,
    sessionNotice,
  } = useFirebase();

  const [userHasApiKey, setUserHasApiKey] = useState(() => hasUserApiKey());
  const [exeLicense, setExeLicense] = useState<ActiveLicenseInfo | null>(() =>
    exeMode ? getStoredLicense() : null
  );
  const activeLicense = exeMode ? exeLicense : activeSubscription;

  const [cloudSyncStatus, setCloudSyncStatus] = useState<
    "idle" | "syncing" | "synced" | "error"
  >("idle");
  const hasInitialCloudSnapshotRef = useRef(false);
  const wasSignedInRef = useRef(false);
  const pendingSyncTimerRef = useRef<number | null>(null);
  const pendingProjectIdsRef = useRef<Set<string>>(new Set());

  // Sync dark mode class on <html> and persist user preference
  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDarkMode);
    try {
      localStorage.setItem("asisten_dosen_theme", isDarkMode ? "dark" : "light");
    } catch {
      // Ignore storage write errors
    }
  }, [isDarkMode]);

  // Verify stored license against server registry on mount in .EXE mode
  useEffect(() => {
    if (exeMode && getStoredLicense()) {
      verifyLicenseOnServer().then((res) => {
        if (res.valid && res.licenseInfo) {
          setExeLicense(res.licenseInfo);
        } else {
          setExeLicense(null);
        }
      });
    }
  }, [exeMode]);

  // Notify and open modal if this session was kicked out by a newer login on another PC/browser
  useEffect(() => {
    if (sessionNotice) {
      showToast("error", sessionNotice);
      setLockedFeatureReason(sessionNotice);
      setIsLicenseModalOpen(true);
    }
  }, [sessionNotice]);

  // Cloud Firestore thesis manuscript sync when signed in with Gmail
  useEffect(() => {
    if (exeMode) return;

    if (!authReady || !saasReady) return;

    if (!user || !user.emailVerified) {
      hasInitialCloudSnapshotRef.current = false;
      if (pendingSyncTimerRef.current) {
        window.clearTimeout(pendingSyncTimerRef.current);
        pendingSyncTimerRef.current = null;
      }
      pendingProjectIdsRef.current.clear();
      setCloudSyncStatus("idle");

      if (wasSignedInRef.current) {
        wasSignedInRef.current = false;
        saveProjects(SAMPLE_PROJECTS);
        setProjects(SAMPLE_PROJECTS);
        setActiveId(SAMPLE_PROJECTS[0]?.id || "");
      }
      return;
    }

    wasSignedInRef.current = true;
    setCloudSyncStatus("syncing");

    const unsub = subscribeToUserProjects(
      user.uid,
      (cloudProjects) => {
        const isInitial = !hasInitialCloudSnapshotRef.current;
        hasInitialCloudSnapshotRef.current = true;

        if (cloudProjects.length === 0) {
          if (isInitial) {
            saveProjects(SAMPLE_PROJECTS);
            setProjects(SAMPLE_PROJECTS);
            setActiveId(SAMPLE_PROJECTS[0]?.id || "");
          }
          setCloudSyncStatus("synced");
          return;
        }

        setProjects((prevLocal) => {
          const mergedCloud = cloudProjects.map((cp) => {
            if (pendingProjectIdsRef.current.has(cp.id)) {
              const localMatch = prevLocal.find((lp) => lp.id === cp.id);
              if (localMatch) return localMatch;
            }
            return cp;
          });

          const hasSampleInCloud = mergedCloud.some((p) => p.id === "sample_ti_1");
          const nextList = hasSampleInCloud
            ? mergedCloud
            : [...mergedCloud, ...SAMPLE_PROJECTS];
          saveProjects(nextList);
          return nextList;
        });

        if (isInitial && cloudProjects[0]?.id) {
          setActiveId((prevId) => {
            if (cloudProjects.some((cp) => cp.id === prevId)) return prevId;
            return cloudProjects[0].id;
          });
        }

        setCloudSyncStatus("synced");
      },
      (err) => {
        console.error("Cloud project sync subscription error:", err);
        setCloudSyncStatus("error");
      }
    );

    return () => {
      unsub();
    };
  }, [exeMode, user?.uid, authReady, saasReady]);

  const canExport = Boolean(
    activeLicense && activeLicense.allowExport && activeLicense.tier !== "trial"
  );

  // Sync print lock CSS class & prevent Ctrl+P / Cmd+P on Trial or unlicensed sessions
  useEffect(() => {
    document.body.classList.toggle("print-export-locked", !canExport);
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p" && !canExport) {
        e.preventDefault();
        openLicenseGate(
          "Fitur Cetak & Simpan PDF tidak tersedia pada paket Uji Coba Gratis. Upgrade ke paket Reguler (Rp 99.000) atau VIP (Rp 199.000) untuk membuka fitur ekspor dan cetak.",
          false
        );
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [canExport]);

  // Listen to browser fullscreen changes (F11 or Esc) and pseudo-fullscreen Escape
  useEffect(() => {
    const handleFullscreenChange = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsFullscreen(fsActive);
      if (fsActive) {
        setIsPseudoFullscreen(false);
      }
    };
    const handleEscKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isPseudoFullscreen) {
        setIsPseudoFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("keydown", handleEscKey);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("keydown", handleEscKey);
    };
  }, [isPseudoFullscreen]);

  // Auto-enter workspace after Google Sign-In unless ?view=landing or Admin modal is open
  useEffect(() => {
    if (exeMode || !authReady) return;
    const params =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const forceLandingParam =
      params?.get("view") === "landing" || params?.get("admin") === "1";

    if (user && user.emailVerified) {
      wasLoggedInLandingRef.current = true;
      if (isFirebaseTerminalOpenRef.current) {
        hasAutoEnteredWorkspaceRef.current = true;
        return;
      }
      if (!hasAutoEnteredWorkspaceRef.current && !forceLandingParam) {
        hasAutoEnteredWorkspaceRef.current = true;
        setShowLanding(false);
      }
    } else if (wasLoggedInLandingRef.current) {
      wasLoggedInLandingRef.current = false;
      hasAutoEnteredWorkspaceRef.current = false;
      setShowLanding(true);
    }
  }, [exeMode, authReady, user]);

  // Save current project when active project ID changes
  useEffect(() => {
    if (currentProject) {
      setActiveProjectId(currentProject.id);
      setActiveChapterId(currentProject.lastActiveChapterId || "bab1");
    }
  }, [currentProject?.id]);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 5000);
  };

  const updateActiveLicenseState = (info: ActiveLicenseInfo | null) => {
    if (exeMode) {
      setExeLicense(info);
    } else {
      setActiveSubscription(info);
    }
  };

  const openLicenseGate = (reason?: string, invalidateExisting = false) => {
    if (invalidateExisting) {
      if (exeMode) {
        clearStoredLicense();
        setExeLicense(null);
      } else {
        setActiveSubscription(null);
      }
    }
    setLockedFeatureReason(reason || null);
    setIsLicenseModalOpen(true);
  };

  const handleRequireLicenseFromChild = (reason: string, code?: string) => {
    openLicenseGate(reason, code === "LICENSE_REQUIRED");
  };

  const flushProjectToCloud = async (proj: ThesisProject) => {
    if (exeMode || !user || !user.emailVerified || !authReady || !saasReady) return;
    if (pendingSyncTimerRef.current) {
      window.clearTimeout(pendingSyncTimerRef.current);
      pendingSyncTimerRef.current = null;
    }
    pendingProjectIdsRef.current.add(proj.id);
    setCloudSyncStatus("syncing");
    try {
      await saveProjectToFirestore(user.uid, proj);
      setCloudSyncStatus("synced");
    } catch (err) {
      console.error("Failed flushing project to Cloud Firestore:", err);
      setCloudSyncStatus("error");
    } finally {
      pendingProjectIdsRef.current.delete(proj.id);
    }
  };

  const scheduleCloudSync = (proj: ThesisProject) => {
    if (exeMode || !user || !user.emailVerified || !authReady || !saasReady) return;
    pendingProjectIdsRef.current.add(proj.id);
    setCloudSyncStatus("syncing");
    if (pendingSyncTimerRef.current) {
      window.clearTimeout(pendingSyncTimerRef.current);
    }
    pendingSyncTimerRef.current = window.setTimeout(() => {
      pendingSyncTimerRef.current = null;
      void flushProjectToCloud(proj);
    }, 1500);
  };

  const handleOpenNewProject = () => {
    if (!activeLicense) {
      openLicenseGate(
        "Masuk dengan akun Gmail dan pilih paket Uji Coba Gratis (2 judul, 2 minggu), Reguler (7 judul), atau VIP (20 judul) untuk membuat judul skripsi baru.",
        false
      );
      return;
    }
    if (activeLicense.usedProjects >= activeLicense.maxProjects) {
      openLicenseGate(
        `Kuota judul skripsi untuk paket ${activeLicense.tier.toUpperCase()} (${activeLicense.usedProjects}/${activeLicense.maxProjects} judul) sudah terpakai penuh. Upgrade ke paket Reguler (7 judul) atau VIP (20 judul) untuk menambah proyek baru.`,
        false
      );
      return;
    }
    setIsNewProjectOpen(true);
  };

  const effectiveFullscreen = isFullscreen || isPseudoFullscreen;

  const handleToggleFullscreen = async () => {
    const canNativeFs =
      typeof document !== "undefined" &&
      document.fullscreenEnabled &&
      typeof document.documentElement.requestFullscreen === "function";

    if (!canNativeFs) {
      const next = !isPseudoFullscreen;
      setIsPseudoFullscreen(next);
      showToast(
        "success",
        next
          ? "Mode fokus layar penuh aktif (Fullscreen bawaan dibatasi di mode preview)."
          : "Keluar dari mode fokus layar penuh."
      );
      return;
    }

    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else if (typeof document.exitFullscreen === "function") {
        await document.exitFullscreen();
      }
    } catch {
      const next = !isPseudoFullscreen;
      setIsPseudoFullscreen(next);
      showToast(
        "success",
        next
          ? "Mode fokus layar penuh aktif (Fullscreen bawaan dibatasi di mode preview)."
          : "Keluar dari mode fokus layar penuh."
      );
    }
  };

  const handleToggleDarkMode = () => {
    setIsDarkMode((prev) => !prev);
  };

  const handleSelectProject = (id: string) => {
    setActiveId(id);
    setActiveProjectId(id);
    setIsOpenMobileSidebar(false);
  };

  const handleCreateProject = async (newProject: ThesisProject): Promise<boolean> => {
    const reg = await registerProjectOnServer(newProject.id);
    if (!reg.success) {
      openLicenseGate(
        reg.message,
        reg.code === "LICENSE_REQUIRED" || reg.code === "SESSION_REPLACED"
      );
      return false;
    }
    if (reg.licenseInfo) {
      updateActiveLicenseState(reg.licenseInfo);
    }

    const updated = saveProject(newProject);
    setProjects(updated);
    setActiveId(newProject.id);
    setActiveProjectId(newProject.id);
    setActiveChapterId("bab1");
    setIsOpenMobileSidebar(false);
    void flushProjectToCloud(newProject);
    showToast("success", `Proyek skripsi "${newProject.title}" berhasil dibuat.`);
    return true;
  };

  const handleUpdateChapter = (updatedChapter: ChapterData) => {
    if (!currentProject) return;

    const updatedProject: ThesisProject = {
      ...currentProject,
      lastActiveChapterId: updatedChapter.id,
      chapters: {
        ...currentProject.chapters,
        [updatedChapter.id]: updatedChapter,
      },
      updatedAt: new Date().toISOString(),
    };

    const updatedProjects = saveProject(updatedProject);
    setProjects(updatedProjects);
    scheduleCloudSync(updatedProject);
  };

  const handleSelectChapter = (chapterId: string) => {
    setActiveChapterId(chapterId);
    if (currentProject) {
      const updatedProject: ThesisProject = {
        ...currentProject,
        lastActiveChapterId: chapterId,
      };
      saveProject(updatedProject);
      if (currentProject.id !== "sample_ti_1") {
        scheduleCloudSync(updatedProject);
      }
    }
    setIsOpenMobileSidebar(false);
  };

  const handleExportDocx = async () => {
    if (!activeLicense) {
      openLicenseGate(
        "Fitur Ekspor Microsoft Word (.docx) memerlukan paket Reguler atau VIP yang aktif.",
        false
      );
      return;
    }

    if (!canExport) {
      openLicenseGate(
        "Fitur Ekspor Microsoft Word (.docx) & Unduhan tidak tersedia pada paket Uji Coba Gratis. Upgrade ke paket Reguler (Rp 99.000) atau VIP (Rp 199.000) untuk membuka seluruh fitur.",
        false
      );
      return;
    }

    if (!currentProject) return;
    setIsExportingDocx(true);
    try {
      const blob = await exportThesisToDocx(currentProject);
      const cleanName = (currentProject.title || "Skripsi")
        .slice(0, 45)
        .replace(/[^a-zA-Z0-9]/g, "_");
      downloadDocxBlob(blob, `Skripsi_${cleanName}_Baku.docx`);
      showToast("success", "Berkas Microsoft Word (.docx) berhasil diekspor.");
    } catch (error: any) {
      if (
        error instanceof LicenseRequiredError ||
        error?.code === "LICENSE_REQUIRED" ||
        error?.code === "UPGRADE_REQUIRED"
      ) {
        const errCode = error?.code;
        openLicenseGate(
          error.message ||
            "Fitur Ekspor Microsoft Word (.docx) memerlukan paket Reguler atau VIP yang aktif.",
          errCode === "LICENSE_REQUIRED"
        );
        return;
      }
      console.error("Export DOCX error:", error);
      showToast(
        "error",
        error?.message || "Gagal mengekspor berkas DOCX. Pastikan koneksi dan izin unduhan aktif."
      );
    } finally {
      setIsExportingDocx(false);
    }
  };

  const handleImportProject = async (file: File) => {
    if (!activeLicense) {
      openLicenseGate(
        "Aktifkan paket Uji Coba Gratis, Reguler, atau VIP terlebih dahulu sebelum mengimpor berkas proyek.",
        false
      );
      return;
    }

    try {
      const imported = await importProjectFile(file);
      const reg = await registerProjectOnServer(imported.id);
      if (!reg.success) {
        openLicenseGate(
          reg.message,
          reg.code === "LICENSE_REQUIRED" || reg.code === "SESSION_REPLACED"
        );
        return;
      }
      if (reg.licenseInfo) {
        updateActiveLicenseState(reg.licenseInfo);
      }

      const updated = saveProject(imported);
      setProjects(updated);
      setActiveId(imported.id);
      setActiveProjectId(imported.id);
      void flushProjectToCloud(imported);
      showToast("success", `Berhasil mengimpor proyek skripsi: "${imported.title}"`);
    } catch (err: any) {
      showToast("error", `Gagal mengimpor berkas: ${err?.message || "Format berkas tidak valid"}`);
    }
  };

  // Current chapter data
  const currentChapter =
    currentProject?.chapters[activeChapterId] ||
    currentProject?.chapters["bab1"];

  const isLicensed = Boolean(activeLicense);

  if (!currentProject) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-100 dark:bg-slate-950 p-4">
        <div className="text-center p-8 bg-white dark:bg-slate-900 rounded-2xl shadow-lg border border-slate-200 dark:border-slate-800 max-w-md w-full">
          <img
            src="/logo-brand.webp"
            alt="Logo Asisten Skripsi"
            width={88}
            height={88}
            decoding="async"
            className="w-22 h-22 rounded-2xl mx-auto mb-4 object-cover border border-amber-500/30 bg-[#02171d]"
          />
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">Tidak ada proyek aktif</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Mulai susun naskah skripsi Anda dengan membuat proyek baru.
          </p>
          <button
            onClick={handleOpenNewProject}
            className="mt-4 px-4 py-2 bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white rounded-xl text-xs font-bold transition-colors"
          >
            Buat Proyek Baru
          </button>
        </div>
      </div>
    );
  }

  const toastBanner = toast ? (
    <div
      role="status"
      className={`fixed bottom-4 right-4 z-[60] max-w-md px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200 ${
        toast.type === "success"
          ? "bg-emerald-950 text-emerald-50 border-emerald-700"
          : "bg-rose-950 text-rose-50 border-rose-700"
      }`}
    >
      {toast.type === "success" ? (
        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
      ) : (
        <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
      )}
      <span className="leading-snug">{toast.text}</span>
      <button
        type="button"
        onClick={() => setToast(null)}
        className="p-0.5 rounded hover:bg-white/10 shrink-0"
        aria-label="Tutup notifikasi"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  ) : null;

  if (!exeMode && showLanding) {
    return (
      <>
        <LandingPage
          userEmail={user?.email || null}
          userDisplayName={user?.displayName || null}
          isSigningIn={isSigningIn}
          activeLicense={activeLicense}
          isFullscreen={effectiveFullscreen}
          isDarkMode={isDarkMode}
          onToggleFullscreen={() => void handleToggleFullscreen()}
          onToggleDarkMode={handleToggleDarkMode}
          onSignInGoogle={signInWithGoogle}
          onEnterWorkspace={() => {
            hasAutoEnteredWorkspaceRef.current = true;
            setShowLanding(false);
          }}
          onOpenLicenseInWorkspace={() => {
            hasAutoEnteredWorkspaceRef.current = true;
            setShowLanding(false);
            openLicenseGate(undefined, false);
          }}
          onOpenAdminTerminal={() => setIsFirebaseTerminalOpen(true)}
        />
        {toastBanner}
        <FirebaseTerminalModal
          isOpen={isFirebaseTerminalOpen}
          onClose={() => setIsFirebaseTerminalOpen(false)}
        />
      </>
    );
  }

  return (
    <div className="flex flex-col h-screen w-full overflow-hidden bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans transition-colors duration-150">
      {/* Header Bar */}
      <Header
        onNewProject={handleOpenNewProject}
        onOpenStandards={() => setIsStandardsOpen(true)}
        onOpenExeHub={() => setIsExeHubOpen(true)}
        onOpenPrintPreview={() => setIsPrintPreviewOpen(true)}
        onExportDocx={handleExportDocx}
        isExportingDocx={isExportingDocx}
        isOpenMobileSidebar={isOpenMobileSidebar}
        onToggleMobileSidebar={() => setIsOpenMobileSidebar(!isOpenMobileSidebar)}
        isFullscreen={effectiveFullscreen}
        onToggleFullscreen={() => void handleToggleFullscreen()}
        isDarkMode={isDarkMode}
        onToggleDarkMode={handleToggleDarkMode}
        isLicensed={isLicensed}
        canExport={canExport}
        onOpenFirebaseTerminal={() => setIsFirebaseTerminalOpen(true)}
        userEmail={user?.email || null}
        userDisplayName={user?.displayName || null}
        cloudSyncStatus={cloudSyncStatus}
        onOpenAccountModal={() => openLicenseGate()}
        onOpenLanding={() => {
          hasAutoEnteredWorkspaceRef.current = true;
          setShowLanding(true);
        }}
      />

      {/* Non-blocking In-App Toast Banner */}
      {toastBanner}

      {/* Main Two-Column Application Shell */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Sidebar (Desktop Persistent + Mobile Drawer) */}
        <Sidebar
          project={currentProject}
          projects={projects}
          onSelectProject={handleSelectProject}
          onNewProject={handleOpenNewProject}
          onImportProject={handleImportProject}
          activeChapterId={activeChapterId}
          onSelectChapter={handleSelectChapter}
          isOpenMobile={isOpenMobileSidebar}
          onCloseMobile={() => setIsOpenMobileSidebar(false)}
          activeLicense={activeLicense}
          onOpenLicenseModal={() => openLicenseGate()}
          onRequireUpgrade={(reason) => openLicenseGate(reason, false)}
          hasUserApiKey={userHasApiKey}
          onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
          onOpenFirebaseTerminal={() => setIsFirebaseTerminalOpen(true)}
          userEmail={user?.email || null}
          onOpenLanding={() => {
            hasAutoEnteredWorkspaceRef.current = true;
            setShowLanding(true);
          }}
        />

        {/* Central Chapter Workspace */}
        {currentChapter && (
          <ChapterWorkspace
            project={currentProject}
            chapter={currentChapter}
            onUpdateChapter={handleUpdateChapter}
            onSaveProject={() => {
              saveProject(currentProject);
              void flushProjectToCloud(currentProject);
            }}
            isLicensed={isLicensed}
            onRequireLicense={handleRequireLicenseFromChild}
          />
        )}
      </div>

      {/* Modals */}
      <NewProjectModal
        isOpen={isNewProjectOpen}
        onClose={() => setIsNewProjectOpen(false)}
        onCreateProject={handleCreateProject}
        isLicensed={isLicensed}
        activeLicense={activeLicense}
        onRequireLicense={handleRequireLicenseFromChild}
      />

      <PrintPreviewModal
        isOpen={isPrintPreviewOpen}
        onClose={() => setIsPrintPreviewOpen(false)}
        project={currentProject}
        onExportDocx={handleExportDocx}
        isExportingDocx={isExportingDocx}
        canExport={canExport}
        onRequireUpgrade={(reason) => openLicenseGate(reason, false)}
      />

      <StandardsModal
        isOpen={isStandardsOpen}
        onClose={() => setIsStandardsOpen(false)}
      />

      {isSellerConsoleEnabled() && (
        <ExecutableHubModal
          isOpen={isExeHubOpen}
          onClose={() => setIsExeHubOpen(false)}
        />
      )}

      {/* Student BYOK Gemini API Key Settings Modal */}
      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        onKeyChanged={() => setUserHasApiKey(hasUserApiKey())}
      />

      {/* Commercial Anti-Piracy & Gmail SaaS License Gate Modal */}
      <LicenseGateModal
        isOpen={isLicenseModalOpen}
        onClose={() => {
          setIsLicenseModalOpen(false);
          setLockedFeatureReason(null);
        }}
        activeLicense={activeLicense}
        lockedReason={lockedFeatureReason}
        onLicenseUpdated={(info) => updateActiveLicenseState(info)}
        onOpenSellerPanel={() => setIsExeHubOpen(true)}
        onOpenFirebaseTerminal={() => setIsFirebaseTerminalOpen(true)}
      />

      {/* Firebase Private Terminal Modal (Admin Cloud License Vault) */}
      {!exeMode && (
        <FirebaseTerminalModal
          isOpen={isFirebaseTerminalOpen}
          onClose={() => setIsFirebaseTerminalOpen(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <FirebaseErrorBoundary>
      <FirebaseProvider>
        <AppShell />
      </FirebaseProvider>
    </FirebaseErrorBoundary>
  );
}
