import React, { useState } from "react";
import {
  X,
  Sparkles,
  BookOpen,
  Check,
  ChevronRight,
  ArrowLeft,
  Loader2,
  HelpCircle,
  Lightbulb,
  AlertTriangle,
} from "lucide-react";
import {
  ThesisProject,
  DegreeLevel,
  ResearchMethod,
  TitleIdea,
} from "../types/thesis.ts";
import { createBlankProject } from "../data/defaultTemplates.ts";
import { FACULTY_PROFILES, detectFacultyProfile, FacultyProfile } from "../data/facultyProfiles.ts";
import { apiFetch } from "../utils/apiKeyStorage.ts";
import { ActiveLicenseInfo } from "../utils/licenseStorage.ts";

interface NewProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateProject: (project: ThesisProject) => Promise<boolean> | boolean;
  isLicensed: boolean;
  activeLicense?: ActiveLicenseInfo | null;
  onRequireLicense: (reason: string, code?: string) => void;
}

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  isOpen,
  onClose,
  onCreateProject,
  isLicensed,
  activeLicense,
  onRequireLicense,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Form State
  const [studentName, setStudentName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [university, setUniversity] = useState("");
  const [faculty, setFaculty] = useState("");
  const [department, setDepartment] = useState("");
  const [degree, setDegree] = useState<DegreeLevel>("S1 (Sarjana)");
  const [methodology, setMethodology] = useState<ResearchMethod>(
    "Kuantitatif (Survei / Eksperimen / Regresi)"
  );
  const [academicYear, setAcademicYear] = useState("2025/2026");
  const [advisor1, setAdvisor1] = useState("");
  const [advisor2, setAdvisor2] = useState("");

  // Title Formulation State
  const [titleMode, setTitleMode] = useState<"ai" | "manual">("ai");
  const [chosenTitle, setChosenTitle] = useState("");
  const [topicInterest, setTopicInterest] = useState("");
  const [problemPhenomenon, setProblemPhenomenon] = useState("");
  const [targetObject, setTargetObject] = useState("");

  // AI Title Generation & Validation State
  const [isGeneratingTitles, setIsGeneratingTitles] = useState(false);
  const [generatedTitles, setGeneratedTitles] = useState<TitleIdea[]>([]);
  const [titleAuditResult, setTitleAuditResult] = useState<string | null>(null);
  const [isAuditingTitle, setIsAuditingTitle] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleGenerateTitlesWithAi = async () => {
    setAiError(null);
    setFormError(null);
    if (!isLicensed) {
      onRequireLicense(
        "Fitur Perumus Judul Skripsi AI terkunci. Aktifkan Uji Coba Gratis atau paket lisensi Anda terlebih dahulu.",
        "LICENSE_REQUIRED"
      );
      return;
    }

    if (!department.trim() || !topicInterest.trim()) {
      setAiError("Mohon isi Program Studi (Langkah 1) dan Topik Minat Riset terlebih dahulu.");
      return;
    }

    setIsGeneratingTitles(true);
    setGeneratedTitles([]);

    try {
      const response = await apiFetch("/api/generate-titles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studyField: department,
          faculty,
          degree,
          topicInterest,
          problemPhenomenon,
          researchMethod: methodology,
          targetObject,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (response.status === 403 && data.code === "LICENSE_REQUIRED") {
        onRequireLicense(data.error || "Aktivasi lisensi resmi diperlukan.", data.code);
        return;
      }
      if (!response.ok) {
        setAiError(data.error || data.message || `Gagal memproses permintaan AI (HTTP ${response.status}).`);
        return;
      }
      if (data.titles && Array.isArray(data.titles)) {
        setGeneratedTitles(data.titles);
      } else {
        setAiError("Model AI tidak mengembalikan daftar judul. Silakan coba lagi.");
      }
    } catch (error: any) {
      console.error("Failed to generate titles:", error);
      setAiError("Terjadi gangguan koneksi saat menghubungi server AI.");
    } finally {
      setIsGeneratingTitles(false);
    }
  };

  const handleAuditManualTitle = async () => {
    setAiError(null);
    setFormError(null);
    if (!isLicensed) {
      onRequireLicense(
        "Fitur Audit Judul Skripsi AI terkunci. Aktifkan Uji Coba Gratis atau paket lisensi Anda terlebih dahulu.",
        "LICENSE_REQUIRED"
      );
      return;
    }

    if (!chosenTitle.trim()) {
      setAiError("Masukkan judul skripsi terlebih dahulu untuk diaudit.");
      return;
    }

    setIsAuditingTitle(true);
    setTitleAuditResult(null);

    try {
      const response = await apiFetch("/api/academic-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "formalize_eyd",
          text: chosenTitle,
          context: `Audit judul skripsi jenjang ${degree} Program Studi ${department}. Cek kelayakan variabel, objek penelitian, kejelasan metode, dan kesesuaian kaidah PUEBI.`,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (response.status === 403 && data.code === "LICENSE_REQUIRED") {
        onRequireLicense(data.error || "Aktivasi lisensi resmi diperlukan.", data.code);
        return;
      }
      if (!response.ok) {
        setAiError(data.error || data.message || `Gagal mengaudit judul (HTTP ${response.status}).`);
        return;
      }
      if (data.result) {
        setTitleAuditResult(data.result);
      }
    } catch (error) {
      console.error("Failed to audit title:", error);
      setAiError("Gagal menghubungi server AI untuk audit judul.");
    } finally {
      setIsAuditingTitle(false);
    }
  };

  const handleFinishCreate = async () => {
    setFormError(null);
    if (!chosenTitle.trim()) {
      setFormError("Mohon pilih atau masukkan judul skripsi.");
      return;
    }

    const newProject = createBlankProject({
      title: chosenTitle.trim(),
      studentName: studentName.trim() || "Nama Mahasiswa",
      studentId: studentId.trim() || "00000000",
      university: university.trim() || "Universitas Indonesia",
      faculty: faculty.trim() || "Fakultas Terkait",
      department: department.trim() || "Program Studi",
      degree,
      methodology,
      academicYear,
      advisor1: advisor1.trim(),
      advisor2: advisor2.trim(),
    });

    setIsSubmitting(true);
    try {
      const ok = await Promise.resolve(onCreateProject(newProject));
      if (ok) {
        setStep(1);
        setChosenTitle("");
        setGeneratedTitles([]);
        setTitleAuditResult(null);
        setAiError(null);
        setFormError(null);
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90">
          <div className="flex items-center gap-3">
            <img
              src="/logo-header.webp"
              alt="Logo Asisten Skripsi"
              width={32}
              height={32}
              decoding="async"
              className="w-8 h-8 rounded-lg object-cover shrink-0 border border-amber-500/30 bg-[#02171d]"
            />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Inisialisasi Proyek Skripsi Baru
              </h2>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Langkah {step} dari 3</span>
                <span>·</span>
                <span>
                  {step === 1
                    ? "Identitas Mahasiswa & Kampus"
                    : step === 2
                    ? "Perumusan Judul (Manual / Bantuan AI)"
                    : "Konfirmasi Sistematika Baku BAB I-V"}
                </span>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 text-slate-700 dark:text-slate-300">
          {activeLicense && (
            <div className="mb-4 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] flex items-center justify-between gap-2">
              <span className="text-slate-600 dark:text-slate-300">
                Kuota Judul Paket <strong className="uppercase">{activeLicense.tier}</strong>
              </span>
              <span className="font-mono font-bold text-emerald-800 dark:text-emerald-400">
                Terpakai {activeLicense.usedProjects} / {activeLicense.maxProjects} Judul
              </span>
            </div>
          )}

          {formError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* STEP 1: Student and Academic Meta */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-xl text-xs text-emerald-950 dark:text-emerald-200 flex items-start gap-2.5">
                <Lightbulb className="w-4 h-4 text-emerald-800 dark:text-emerald-400 shrink-0 mt-0.5" />
                <p>
                  Informasi identitas ini akan dicantumkan secara baku pada{" "}
                  <strong>Halaman Sampul (Cover)</strong>,{" "}
                  <strong>Lembar Pengesahan</strong>, dan header naskah resmi
                  skripsi Anda.
                </p>
              </div>

              {/* Faculty Quick Preset Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Pilih Rumpun Fakultas (Otomatis Menyesuaikan Laras Bahasa & Epistemologi Ilmiah):
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {Object.values(FACULTY_PROFILES).map((fp) => {
                    const isSelected =
                      faculty.toLowerCase().includes(fp.shortName.toLowerCase()) ||
                      faculty === fp.name;
                    return (
                      <button
                        key={fp.id}
                        type="button"
                        onClick={() => {
                          setFaculty(fp.name);
                          if (!department || department === "Program Studi") {
                            setDepartment(fp.shortName);
                          }
                          if (fp.recommendedMethodologies[0]) {
                            setMethodology(fp.recommendedMethodologies[0] as any);
                          }
                        }}
                        className={`p-2.5 rounded-xl border text-left text-xs transition-all flex flex-col justify-between ${
                          isSelected
                            ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-700 dark:border-emerald-600 text-emerald-950 dark:text-emerald-200 font-semibold ring-1 ring-emerald-700 dark:ring-emerald-600 shadow-xs"
                            : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600"
                        }`}
                      >
                        <span className="font-bold text-[11px] truncate">{fp.shortName}</span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                          {fp.facultyGroup}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Epistemology Card */}
              {(() => {
                const detected = detectFacultyProfile(faculty, department);
                return (
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs space-y-1">
                    <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center justify-between text-[11px]">
                      <span>Parameter Laras Bahasa: {detected.name}</span>
                      <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-950/70 px-2 py-0.5 rounded">
                        Sitasi Baku: {detected.standardCitation}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                      {detected.epistemologyTone}
                    </p>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 pt-0.5">
                      <strong>Diksi Khas:</strong> {detected.nomenclature.slice(0, 6).join(" · ")}
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama Lengkap Mahasiswa *
                  </label>
                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Contoh: Muhammad Farhan Pratama"
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nomor Induk Mahasiswa (NIM) *
                  </label>
                  <input
                    type="text"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="Contoh: 2022081045"
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Perguruan Tinggi / Universitas *
                  </label>
                  <input
                    type="text"
                    value={university}
                    onChange={(e) => setUniversity(e.target.value)}
                    placeholder="Contoh: Universitas Gadjah Mada"
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Fakultas *
                  </label>
                  <input
                    type="text"
                    value={faculty}
                    onChange={(e) => setFaculty(e.target.value)}
                    placeholder="Contoh: Fakultas Ilmu Komputer / FEB"
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Program Studi / Jurusan *
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Contoh: Teknik Informatika / Manajemen"
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Jenjang Akademik
                  </label>
                  <select
                    value={degree}
                    onChange={(e) => setDegree(e.target.value as DegreeLevel)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="S1 (Sarjana)">S1 (Sarjana - Skripsi)</option>
                    <option value="D4 (Sarjana Terapan)">
                      D4 (Sarjana Terapan - Tugas Akhir)
                    </option>
                    <option value="S2 (Magister)">S2 (Magister - Tesis)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tahun Akademik
                  </label>
                  <input
                    type="text"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    placeholder="2025/2026"
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Metodologi Utama
                  </label>
                  <select
                    value={methodology}
                    onChange={(e) =>
                      setMethodology(e.target.value as ResearchMethod)
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Kuantitatif (Survei / Eksperimen / Regresi)">
                      Kuantitatif (Survei / Eksperimen / Regresi)
                    </option>
                    <option value="Kualitatif (Fenomenologi / Studi Kasus / Etnografi)">
                      Kualitatif (Fenomenologi / Studi Kasus)
                    </option>
                    <option value="Research and Development (R&D / Borg & Gall / Waterfall)">
                      R&D (Pengembangan Sistem / Produk / Waterfall)
                    </option>
                    <option value="Campuran (Mixed Methods / Exploratory / Explanatory)">
                      Campuran (Mixed Methods)
                    </option>
                    <option value="Systematic Literature Review (SLR / PRISMA)">
                      Systematic Literature Review (SLR)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Dosen Pembimbing I (Utama)
                  </label>
                  <input
                    type="text"
                    value={advisor1}
                    onChange={(e) => setAdvisor1(e.target.value)}
                    placeholder="Contoh: Dr. Ir. Hendra Gunawan, M.T."
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Dosen Pembimbing II (Pendamping)
                  </label>
                  <input
                    type="text"
                    value={advisor2}
                    onChange={(e) => setAdvisor2(e.target.value)}
                    placeholder="Contoh: Rini Anggraini, S.Kom., M.Cs."
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-700"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Title Formulation (AI or Manual) */}
          {step === 2 && (
            <div className="space-y-4">
              {/* Mode Toggle */}
              <div className="flex items-center gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setTitleMode("ai")}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                    titleMode === "ai"
                      ? "bg-white dark:bg-slate-900 text-emerald-950 dark:text-emerald-300 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-800 dark:text-emerald-400" />
                  <span>Formulasi Judul Cerdas dengan Bantuan AI</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTitleMode("manual")}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                    titleMode === "manual"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                  <span>Tulis / Input Judul Sendiri</span>
                </button>
              </div>

              {titleMode === "ai" ? (
                <div className="space-y-3">
                  {/* Faculty Topic Inspirations */}
                  {(() => {
                    const detected = detectFacultyProfile(faculty, department);
                    return (
                      <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-xl space-y-1.5">
                        <div className="text-[11px] font-bold text-emerald-950 dark:text-emerald-200 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <Lightbulb className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                            Inspirasi Topik Baku {detected.shortName}:
                          </span>
                          <span className="text-[10px] text-emerald-800 dark:text-emerald-400 font-medium">Klik untuk terapkan</span>
                        </div>
                        <div className="flex flex-col gap-1">
                          {detected.sampleTitles.map((st, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => {
                                setChosenTitle(st);
                                setTopicInterest(st.slice(0, 45));
                              }}
                              className="text-[11px] text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 hover:text-emerald-950 dark:hover:text-emerald-200 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 rounded-lg text-left transition-colors truncate"
                            >
                              💡 {st}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Topik Minat / Bidang Kajian *
                      </label>
                      <input
                        type="text"
                        value={topicInterest}
                        onChange={(e) => setTopicInterest(e.target.value)}
                        placeholder="Contoh: Keamanan Siber / Kepuasan Konsumen / Model PBL"
                        className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Objek / Lokasi / Target Subjek
                      </label>
                      <input
                        type="text"
                        value={targetObject}
                        onChange={(e) => setTargetObject(e.target.value)}
                        placeholder="Contoh: PT Telkom Indonesia / Siswa Kelas XI SMA / Puskesmas X"
                        className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-700"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Masalah / Fenomena Nyata di Lapangan (Research Gap)
                    </label>
                    <textarea
                      rows={2}
                      value={problemPhenomenon}
                      onChange={(e) => setProblemPhenomenon(e.target.value)}
                      placeholder="Contoh: Alur persetujuan masih manual dan sering tertunda; penurunan omset 20% pasca regulasi baru..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-700"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleGenerateTitlesWithAi}
                    disabled={isGeneratingTitles}
                    className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-emerald-800 dark:bg-emerald-700 rounded-xl hover:bg-emerald-900 dark:hover:bg-emerald-600 transition-colors flex items-center justify-center gap-2 shadow-xs disabled:opacity-50"
                  >
                    {isGeneratingTitles ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Dosen AI Sedang Memformulasikan 5 Judul Skripsi...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>Hasilkan Rekomendasi 5 Judul Skripsi Berbobot</span>
                      </>
                    )}
                  </button>

                  {/* Generated Titles Cards */}
                  {generatedTitles.length > 0 && (
                    <div className="space-y-2.5 mt-3">
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Pilih Salah Satu Judul Rekomendasi Dosen AI:
                      </div>
                      {generatedTitles.map((item, idx) => {
                        const isSelected = chosenTitle === item.title;
                        return (
                          <div
                            key={idx}
                            onClick={() => setChosenTitle(item.title)}
                            className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
                              isSelected
                                ? "bg-emerald-50/80 dark:bg-emerald-950/50 border-emerald-700 dark:border-emerald-600 shadow-xs ring-1 ring-emerald-700 dark:ring-emerald-600"
                                : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50/70 dark:hover:bg-slate-800/80"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                                {idx + 1}. {item.title}
                              </h4>
                              {isSelected ? (
                                <span className="p-1 rounded-full bg-emerald-800 dark:bg-emerald-700 text-white shrink-0">
                                  <Check className="w-3.5 h-3.5" />
                                </span>
                              ) : (
                                <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-400 hover:underline shrink-0">
                                  Pilih
                                </span>
                              )}
                            </div>

                            <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                              <div>
                                <span className="font-semibold text-slate-700 dark:text-slate-200">Kebaruan (Novelty): </span>
                                {item.novelty}
                              </div>
                              <div>
                                <span className="font-semibold text-slate-700 dark:text-slate-200">Kelayakan: </span>
                                {item.feasibility}
                              </div>
                            </div>

                            <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="font-semibold text-slate-700 dark:text-slate-200">Variabel: </span>
                              {item.variables.join(" · ")}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                /* Manual Title Input */
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Judul Skripsi yang Anda Kehendaki *
                    </label>
                    <textarea
                      rows={3}
                      value={chosenTitle}
                      onChange={(e) => setChosenTitle(e.target.value)}
                      placeholder="Masukkan judul skripsi lengkap sesuai kaidah baku universitas..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-hidden focus:ring-2 focus:ring-emerald-700"
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={handleAuditManualTitle}
                      disabled={isAuditingTitle}
                      className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-950 dark:text-emerald-200 bg-emerald-100 dark:bg-emerald-950/70 hover:bg-emerald-200/80 dark:hover:bg-emerald-900/60 rounded-lg transition-colors disabled:opacity-50"
                    >
                      {isAuditingTitle ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Memeriksa Kaidah Ilmiah...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5 text-emerald-800 dark:text-emerald-400" />
                          <span>Audit & Uji Kaidah Baku Judul</span>
                        </>
                      )}
                    </button>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      Disarankan 12 - 20 kata
                    </span>
                  </div>

                  {titleAuditResult && (
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      <div className="font-bold text-slate-900 dark:text-slate-100 mb-1 flex items-center gap-1.5">
                        <Lightbulb className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        Catatan Telaah Dosen Pembimbing:
                      </div>
                      {titleAuditResult}
                    </div>
                  )}
                </div>
              )}

              {aiError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{aiError}</span>
                </div>
              )}

              {/* Selected Title Display Preview */}
              {chosenTitle && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-400 mb-1">
                    Judul Terpilih untuk Proyek:
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {chosenTitle}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: Confirmation and Standard Chapter Breakdown */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl">
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 mb-1">
                  Ringkasan Proyek Skripsi
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  <div>
                    <strong>Judul:</strong> {chosenTitle}
                  </div>
                  <div>
                    <strong>Mahasiswa:</strong> {studentName} ({studentId}) · {department}
                  </div>
                  <div>
                    <strong>Perguruan Tinggi:</strong> {university}
                  </div>
                  <div>
                    <strong>Metodologi:</strong> {methodology}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 mb-2">
                  Struktur Sistematika Baku BAB I s/d BAB V yang Akan Dibuat:
                </div>
                <div className="space-y-2 text-xs">
                  <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-slate-100">BAB I: PENDAHULUAN</span>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Latar Belakang (Piramida Terbalik), Rumusan Masalah, Tujuan & Manfaat Riset
                      </div>
                    </div>
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>

                  <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-slate-100">BAB II: TINJAUAN PUSTAKA</span>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Kajian Teori, Matriks Penelitian Terdahulu, Kerangka Berpikir, Hipotesis
                      </div>
                    </div>
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>

                  <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-slate-100">BAB III: METODOLOGI PENELITIAN</span>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Desain Riset, Populasi & Sampel, Tabel DOV, Uji Instrumen & Analisis Statistik
                      </div>
                    </div>
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>

                  <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-slate-100">BAB IV: HASIL DAN PEMBAHASAN</span>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Penyajian Data Empiris, Analisis Uji Hipotesis, dan Sintesis Pembahasan Kritis
                      </div>
                    </div>
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>

                  <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-slate-100">BAB V: KESIMPULAN DAN SARAN</span>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Jawaban Tuntas Rumusan Masalah, Implikasi Teoritis/Praktis, dan Rekomendasi
                      </div>
                    </div>
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                </div>
              </div>

              <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-xl text-xs text-emerald-950 dark:text-emerald-200">
                Setiap bab dapat Anda <strong>tulis manual sendiri</strong> atau di-<strong>generate otomatis oleh Dosen AI</strong> secara bertahap dengan asistensi akademik terintegrasi.
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s - 1) as any)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 transition-colors"
            >
              Batal
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setAiError(null);
                if (step === 1 && !department.trim()) {
                  setFormError("Mohon isi Program Studi / Jurusan terlebih dahulu sebelum melanjutkan.");
                  return;
                }
                if (step === 2 && !chosenTitle.trim()) {
                  setFormError("Mohon pilih atau masukkan judul skripsi terlebih dahulu.");
                  return;
                }
                setStep((s) => (s + 1) as any);
              }}
              className="px-5 py-2 text-xs font-semibold text-white bg-emerald-800 dark:bg-emerald-700 hover:bg-emerald-900 dark:hover:bg-emerald-600 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <span>Lanjut ke Langkah {step + 1}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinishCreate}
              disabled={isSubmitting}
              className="px-5 py-2 text-xs font-semibold text-white bg-emerald-800 dark:bg-emerald-700 hover:bg-emerald-900 dark:hover:bg-emerald-600 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>{isSubmitting ? "Memeriksa Kuota..." : "Inisialisasi Proyek Skripsi Sekarang"}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
