import React, { useState, useEffect } from "react";
import {
  Sparkles,
  BookOpen,
  Award,
  CheckCircle2,
  Loader2,
  Copy,
  Check,
  HelpCircle,
  AlertTriangle,
  Lightbulb,
  Edit3,
} from "lucide-react";
import {
  ThesisProject,
  ChapterData,
  LecturerReview,
} from "../types/thesis.ts";
import { CHAPTER_GUIDELINES } from "../data/standardGuidelines.ts";
import { detectFacultyProfile } from "../data/facultyProfiles.ts";
import { apiFetch } from "../utils/apiKeyStorage.ts";
import {
  getChapterTargetWords,
  getSubChapterTargetWords,
  THESIS_MIN_TOTAL_WORDS,
} from "../../shared/chapterTargets.ts";
import { renderAcademicMarkdownBlocks } from "../utils/academicMarkdownPreview.tsx";

interface ChapterWorkspaceProps {
  project: ThesisProject;
  chapter: ChapterData;
  onUpdateChapter: (updated: ChapterData) => void;
  onSaveProject: () => void;
  isLicensed: boolean;
  onRequireLicense: (reason: string, code?: string) => void;
}

export const ChapterWorkspace: React.FC<ChapterWorkspaceProps> = ({
  project,
  chapter,
  onUpdateChapter,
  onSaveProject,
  isLicensed,
  onRequireLicense,
}) => {
  const [activeTab, setActiveTab] = useState<
    "editor" | "ai_generate" | "lecturer_review" | "guidelines"
  >("editor");

  const [editorMode, setEditorMode] = useState<"edit" | "preview" | "split">(
    "split"
  );
  const [content, setContent] = useState(chapter.content || "");
  const [copied, setCopied] = useState(false);

  // AI Generator Form State
  const [scopeType, setScopeType] = useState<"full" | "subchapter">("full");
  const [depthMode, setDepthMode] = useState<"deep" | "standard">("deep");
  const [selectedSubChapter, setSelectedSubChapter] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedDraft, setGeneratedDraft] = useState<string | null>(null);
  const [suggestedRefs, setSuggestedRefs] = useState<string[]>([]);
  const [academicNotes, setAcademicNotes] = useState<string | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);

  // Review & Defense Simulation State
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewResult, setReviewResult] = useState<LecturerReview | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Quick Academic Assist Floating Tool State
  const [quickToolAction, setQuickToolAction] = useState<string | null>(null);
  const [isExecutingQuickTool, setIsExecutingQuickTool] = useState(false);
  const [quickToolOutput, setQuickToolOutput] = useState<string | null>(null);
  const [quickToolError, setQuickToolError] = useState<string | null>(null);

  // Sync content when chapter changes
  useEffect(() => {
    setContent(chapter.content || "");
    setGeneratedDraft(null);
    setGenerateError(null);
    setReviewResult(null);
    setReviewError(null);
    setQuickToolOutput(null);
    setQuickToolError(null);
    if (chapter.subChapters && chapter.subChapters.length > 0) {
      setSelectedSubChapter(
        `${chapter.subChapters[0].code} ${chapter.subChapters[0].title}`
      );
    } else {
      setSelectedSubChapter("");
      setScopeType("full");
    }
  }, [chapter.id, project.id]);

  // Auto-update parent state when content changes
  const handleContentChange = (newText: string) => {
    setContent(newText);
    onUpdateChapter({
      ...chapter,
      content: newText,
      status: chapter.status === "draft" ? "in_progress" : chapter.status,
    });
  };

  const handleStatusChange = (status: ChapterData["status"]) => {
    onUpdateChapter({
      ...chapter,
      status,
    });
  };

  // Calculate words and paragraphs
  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;
  const paragraphCount = content.trim()
    ? content.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length
    : 0;

  // Formatting toolbar helpers
  const insertTextAtCursor = (prefix: string, suffix = "") => {
    const textarea = document.getElementById(
      "chapter-editor-textarea"
    ) as HTMLTextAreaElement;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = content.substring(start, end);
    const replacement = `${prefix}${selected || "teks"}${suffix}`;

    const newContent =
      content.substring(0, start) + replacement + content.substring(end);
    handleContentChange(newContent);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(
        start + prefix.length,
        start + prefix.length + (selected ? selected.length : 4)
      );
    }, 50);
  };

  // Target kata per bab & sub-bab untuk memenuhi minimal 9.800 kata total skripsi
  const chapterTargetWords = getChapterTargetWords(chapter.id, project.degree);
  const subChapterTargetWords = getSubChapterTargetWords(
    chapter.id,
    selectedSubChapter,
    project.degree
  );
  const activeTargetWords =
    scopeType === "subchapter" ? subChapterTargetWords : chapterTargetWords;
  const effectiveRequestTargetWords =
    depthMode === "deep"
      ? activeTargetWords
      : Math.max(300, Math.round(activeTargetWords * 0.55));
  const totalThesisWords = Object.values(project.chapters || {}).reduce((sum, ch) => {
    const txt = (ch?.id === chapter.id ? content : ch?.content) || "";
    const trimmed = txt.trim();
    return sum + (trimmed ? trimmed.split(/\s+/).length : 0);
  }, 0);
  const generatedWordCount = generatedDraft?.trim()
    ? generatedDraft.trim().split(/\s+/).length
    : 0;

  // Generate Chapter via Server AI
  const handleGenerateChapter = async () => {
    setGenerateError(null);
    if (!isLicensed) {
      onRequireLicense(
        "Fitur Generate Otomatis BAB Skripsi (AI) terkunci hingga aplikasi diaktivasi dengan Uji Coba Gratis atau Kode Lisensi resmi.",
        "LICENSE_REQUIRED"
      );
      return;
    }

    setIsGenerating(true);
    setGeneratedDraft(null);

    // Build context summary from prior chapters if available
    let priorSummary = "";
    if (chapter.id === "bab2") {
      priorSummary = `Rumusan Masalah BAB I: ${project.chapters.bab1?.content.slice(0, 1200) || "Terkait judul skripsi"}`;
    } else if (chapter.id === "bab3") {
      priorSummary = `Topik dan Hipotesis BAB II: ${project.chapters.bab2?.content.slice(0, 1200) || "Kajian Teori"}`;
    } else if (chapter.id === "bab4") {
      priorSummary = `Metode BAB III: ${project.chapters.bab3?.content.slice(0, 1200) || "Metodologi Riset"}`;
    } else if (chapter.id === "bab5") {
      priorSummary = `Hasil Temuan BAB IV: ${project.chapters.bab4?.content.slice(0, 1200) || "Hasil Pengujian"}`;
    }

    try {
      const response = await apiFetch("/api/generate-chapter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          projectMeta: {
            id: project.id,
            title: project.title,
            studentName: project.studentName,
            department: project.department,
            university: project.university,
            degree: project.degree,
            methodology: project.methodology,
          },
          chapterId: chapter.id,
          subChapterTitle: scopeType === "subchapter" ? selectedSubChapter : undefined,
          customFocusPrompt: customPrompt,
          existingContext: content.slice(-1800),
          previousChaptersSummary: priorSummary,
          depthMode,
          targetWords: effectiveRequestTargetWords,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (
        response.status === 403 &&
        (data.code === "LICENSE_REQUIRED" || data.code === "PROJECT_QUOTA_EXCEEDED")
      ) {
        onRequireLicense(data.error || "Lisensi resmi atau kuota judul tambahan diperlukan.", data.code);
        return;
      }
      if (!response.ok) {
        setGenerateError(
          data.error || data.message || `Gagal memproses permintaan ke server AI (HTTP ${response.status}).`
        );
        return;
      }
      if (data.content) {
        setGeneratedDraft(data.content);
        setSuggestedRefs(data.suggestedReferences || []);
        setAcademicNotes(data.academicNotes || null);
      } else {
        setGenerateError("Model AI tidak mengembalikan draf naskah. Silakan coba lagi.");
      }
    } catch (error: any) {
      console.error("Generate error:", error);
      setGenerateError("Terjadi gangguan koneksi saat memproses permintaan ke server AI.");
    } finally {
      setIsGenerating(false);
    }
  };

  // Apply Generated Draft to Main Editor
  const handleApplyDraft = (mode: "replace" | "append") => {
    if (!generatedDraft) return;

    if (mode === "replace") {
      handleContentChange(generatedDraft);
    } else {
      const merged = content.trim()
        ? `${content.trim()}\n\n${generatedDraft}`
        : generatedDraft;
      handleContentChange(merged);
    }

    setActiveTab("editor");
    setGeneratedDraft(null);
  };

  // Review Naskah Dosen Pembimbing AI
  const handleReviewChapter = async () => {
    setReviewError(null);
    if (!isLicensed) {
      onRequireLicense(
        "Fitur Review Dosen & Simulasi Sidang AI terkunci hingga aplikasi diaktivasi dengan Uji Coba Gratis atau Kode Lisensi resmi.",
        "LICENSE_REQUIRED"
      );
      return;
    }

    if (!content.trim()) {
      setReviewError("Naskah bab ini masih kosong. Silakan tulis atau generate naskah terlebih dahulu.");
      return;
    }

    setIsReviewing(true);
    setReviewResult(null);

    try {
      const response = await apiFetch("/api/review-thesis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          projectTitle: project.title,
          department: project.department,
          methodology: project.methodology,
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          content: content,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (
        response.status === 403 &&
        (data.code === "LICENSE_REQUIRED" || data.code === "PROJECT_QUOTA_EXCEEDED")
      ) {
        onRequireLicense(data.error || "Lisensi resmi atau kuota judul tambahan diperlukan.", data.code);
        return;
      }
      if (!response.ok) {
        setReviewError(
          data.error || data.message || `Gagal melakukan telaah review skripsi (HTTP ${response.status}).`
        );
        return;
      }
      if (data.review) {
        setReviewResult(data.review);
      } else {
        setReviewError("Hasil review AI belum diterima. Silakan coba lagi.");
      }
    } catch (error: any) {
      console.error("Review error:", error);
      setReviewError("Gagal menghubungi server AI untuk melakukan telaah review skripsi.");
    } finally {
      setIsReviewing(false);
    }
  };

  // Quick Academic Assist Tool (Parafrase, EYD, Perdalam, Tanya-Jawab Sidang) with Live SSE Streaming
  const handleRunQuickTool = async (action: string) => {
    if (!isLicensed) {
      onRequireLicense(
        "Fitur Asisten Cepat Akademik (Parafrase, EYD V, Sitasi AI) terkunci hingga lisensi diaktifkan.",
        "LICENSE_REQUIRED"
      );
      return;
    }

    if (!content.trim()) {
      setQuickToolAction(action);
      setQuickToolOutput(null);
      setQuickToolError("Naskah di editor masih kosong. Masukkan atau tulis teks terlebih dahulu sebelum menjalankan Asisten AI.");
      return;
    }

    setQuickToolAction(action);
    setIsExecutingQuickTool(true);
    setQuickToolOutput("");
    setQuickToolError(null);

    // Smart target selection:
    // 1. Highlighted text if any
    // 2. Active paragraph around cursor
    // 3. First ~1,200 chars for fast processing
    const textarea = document.getElementById(
      "chapter-editor-textarea"
    ) as HTMLTextAreaElement | null;
    let targetText = "";
    if (textarea && textarea.selectionStart !== textarea.selectionEnd) {
      targetText = content.substring(textarea.selectionStart, textarea.selectionEnd).trim();
    } else if (textarea && typeof textarea.selectionStart === "number") {
      const pos = textarea.selectionStart;
      const before = content.lastIndexOf("\n\n", pos);
      const after = content.indexOf("\n\n", pos);
      const paraStart = before === -1 ? 0 : before + 2;
      const paraEnd = after === -1 ? content.length : after;
      const activePara = content.slice(paraStart, paraEnd).trim();
      targetText = activePara.length >= 40 ? activePara : content.slice(0, 1200);
    } else {
      targetText = content.slice(0, 1200);
    }

    targetText = targetText.slice(0, 1600);

    try {
      const response = await apiFetch("/api/academic-assist/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          text: targetText,
          context: `Fakultas: ${facultyProfile.shortName}, Bab: ${chapter.title}, Judul: ${project.title}, Metode: ${project.methodology}`,
        }),
      });

      if (!response.ok) {
        const rawErr = await response.text().catch(() => "");
        let parsedErr: any = {};
        try {
          parsedErr = rawErr ? JSON.parse(rawErr) : {};
        } catch {
          parsedErr = {};
        }

        if (
          response.status === 403 &&
          (parsedErr.code === "LICENSE_REQUIRED" || parsedErr.code === "PROJECT_QUOTA_EXCEEDED")
        ) {
          setQuickToolOutput(null);
          setQuickToolError(null);
          onRequireLicense(
            parsedErr.error ||
              "Sesi lisensi tidak valid atau perlu aktivasi ulang di server.",
            parsedErr.code
          );
          return;
        }

        throw new Error(
          parsedErr.error ||
            parsedErr.message ||
            (response.status === 403
              ? "Akses ditolak (HTTP 403). Periksa aktivasi lisensi atau API Key Gemini Anda."
              : `HTTP ${response.status}`)
        );
      }

      if (!response.body) {
        const fallbackRes = await apiFetch("/api/academic-assist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            text: targetText,
            context: `Fakultas: ${facultyProfile.shortName}, Bab: ${chapter.title}, Judul: ${project.title}, Metode: ${project.methodology}`,
          }),
        });
        const fallbackData = await fallbackRes.json().catch(() => ({}));
        if (!fallbackRes.ok) {
          throw new Error(fallbackData.error || `HTTP ${fallbackRes.status}`);
        }
        setQuickToolOutput(fallbackData.result || "");
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const evt of events) {
          const line = evt
            .split("\n")
            .find((l) => l.startsWith("data: "));
          if (!line) continue;
          const payloadStr = line.slice(6).trim();
          if (!payloadStr) continue;
          try {
            const parsed = JSON.parse(payloadStr);
            if (parsed.error) {
              throw new Error(parsed.error);
            }
            if (parsed.chunk) {
              accumulated += parsed.chunk;
              setQuickToolOutput(accumulated);
            }
          } catch (parseErr: any) {
            if (parseErr?.message && !parseErr.message.includes("JSON")) {
              throw parseErr;
            }
          }
        }
      }

      if (!accumulated.trim()) {
        setQuickToolOutput(null);
        setQuickToolError("Model AI tidak mengembalikan teks. Pastikan API Key Gemini Anda aktif.");
      }
    } catch (error: any) {
      console.error("Quick tool stream error:", error);
      setQuickToolOutput(null);
      setQuickToolError(error?.message || "Gagal memproses permintaan ke server AI.");
    } finally {
      setIsExecutingQuickTool(false);
    }
  };

  const handleCopyQuickOutput = () => {
    if (!quickToolOutput) return;
    navigator.clipboard.writeText(quickToolOutput);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const currentGuideline = CHAPTER_GUIDELINES[chapter.id];
  const facultyProfile = detectFacultyProfile(project.faculty, project.department);

  return (
    <main className="flex-1 flex flex-col h-full overflow-hidden bg-slate-100/60 dark:bg-slate-950 transition-colors duration-150">
      {/* Unified Chapter Header & Workflow Tabs */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 pt-3 pb-2.5 space-y-2.5 shrink-0">
        {/* Row 1: Chapter Title, Quiet Metadata, & Status */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex items-baseline gap-2.5 flex-wrap">
            <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
              {chapter.title}
            </h1>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>{facultyProfile.shortName}</span>
              <span aria-hidden="true">·</span>
              <span>{facultyProfile.standardCitation}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {wordCount.toLocaleString()} kata
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden md:inline">
              Tersimpan otomatis
            </span>
            <select
              value={chapter.status}
              onChange={(e) =>
                handleStatusChange(e.target.value as ChapterData["status"])
              }
              aria-label="Status pengerjaan bab"
              className={`text-xs font-semibold px-2.5 py-1 rounded-lg border transition-colors ${
                chapter.status === "completed"
                  ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                  : chapter.status === "reviewed"
                  ? "bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                  : chapter.status === "in_progress"
                  ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                  : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
              }`}
            >
              <option value="draft">Draf</option>
              <option value="in_progress">Proses</option>
              <option value="reviewed">Direview</option>
              <option value="completed">Selesai</option>
            </select>
          </div>
        </div>

        {/* Row 2: Segmented Workflow Tabs & Editor View Mode */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto max-w-full">
            <button
              onClick={() => setActiveTab("editor")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeTab === "editor"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Editor</span>
            </button>

            <button
              onClick={() => setActiveTab("ai_generate")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeTab === "ai_generate"
                  ? "bg-white dark:bg-slate-900 text-emerald-900 dark:text-emerald-300 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>Generate AI</span>
            </button>

            <button
              onClick={() => setActiveTab("lecturer_review")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                activeTab === "lecturer_review"
                  ? "bg-white dark:bg-slate-900 text-blue-900 dark:text-blue-300 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <Award className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Review &amp; Sidang</span>
            </button>

            {currentGuideline && (
              <button
                onClick={() => setActiveTab("guidelines")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  activeTab === "guidelines"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Panduan Bab</span>
              </button>
            )}
          </div>

          {activeTab === "editor" && (
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg shrink-0">
              <button
                onClick={() => setEditorMode("edit")}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  editorMode === "edit"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                Tulis
              </button>
              <button
                onClick={() => setEditorMode("split")}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors hidden sm:block whitespace-nowrap ${
                  editorMode === "split"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                Berdampingan
              </button>
              <button
                onClick={() => setEditorMode("preview")}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  editorMode === "preview"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                Kertas
              </button>
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: DRAFT EDITOR */}
      {activeTab === "editor" && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Contextual Quick AI Strip (Only shown in Editor tab) */}
          <div className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-1.5 flex items-center justify-between gap-2 overflow-x-auto text-xs shrink-0">
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-medium text-slate-500 dark:text-slate-400 text-[11px] flex items-center gap-1 mr-1">
                <Sparkles className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                <span>Asisten AI:</span>
              </span>

              {[
                {
                  id: "paraphrase",
                  label: "Parafrase",
                  title: "Parafrase Anti-Plagiasi agar skor Turnitin turun",
                },
                {
                  id: "formalize_eyd",
                  label: "EYD V & Diksi",
                  title: "Perbaiki tata bahasa, diksi ilmiah, dan EYD V baku",
                },
                {
                  id: "expand_paragraph",
                  label: "Perdalam",
                  title: "Perdalam argumentasi dan kajian empiris",
                },
                {
                  id: "generate_references",
                  label: "Rujukan APA",
                  title: "Hasilkan rujukan jurnal ilmiah format APA 7th",
                },
                {
                  id: "defense_qa",
                  label: "Tanya-Jawab Sidang",
                  title: "Simulasi pertanyaan penguji sidang dari paragraf ini",
                },
              ].map((tool) => {
                const isActiveLoading = isExecutingQuickTool && quickToolAction === tool.id;
                return (
                  <button
                    key={tool.id}
                    onClick={() => handleRunQuickTool(tool.id)}
                    disabled={isExecutingQuickTool}
                    className={`px-2.5 py-1 border rounded-md text-[11px] font-medium transition-colors flex items-center gap-1 whitespace-nowrap ${
                      isActiveLoading
                        ? "bg-emerald-800 dark:bg-emerald-700 text-white border-emerald-800 dark:border-emerald-700"
                        : "bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-50"
                    }`}
                    title={tool.title}
                  >
                    {isActiveLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>{tool.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onSaveProject}
              className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-emerald-800 dark:hover:text-emerald-400 whitespace-nowrap shrink-0"
            >
              Simpan sekarang
            </button>
          </div>

          {/* QUICK TOOL RESULT / STREAMING DRAWER */}
          {(isExecutingQuickTool || quickToolOutput !== null || quickToolError) && (
            <div
              className={`px-6 py-3 border-b flex items-start justify-between gap-4 text-xs shrink-0 ${
                quickToolError
                  ? "bg-rose-950 text-rose-50 border-rose-900"
                  : "bg-emerald-950 text-emerald-50 border-emerald-900"
              }`}
            >
              <div className="space-y-1 max-h-40 overflow-y-auto flex-1">
                <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                  {isExecutingQuickTool ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-300" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {quickToolError
                      ? "Gagal Memproses Asisten Akademik:"
                      : isExecutingQuickTool
                      ? "Sedang Memproses & Streaming Hasil..."
                      : "Hasil Asistensi Akademik:"}
                  </span>
                </div>
                {quickToolError ? (
                  <p className="text-rose-200 text-[11px]">{quickToolError}</p>
                ) : (
                  <p className="leading-relaxed whitespace-pre-wrap font-sans text-emerald-100 text-[11px]">
                    {quickToolOutput || "Menghubungkan ke model AI..."}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0 pt-1">
                {quickToolOutput && !isExecutingQuickTool && (
                  <>
                    <button
                      onClick={handleCopyQuickOutput}
                      className="px-2.5 py-1 bg-emerald-800 hover:bg-emerald-700 text-white rounded text-[11px] font-medium flex items-center gap-1"
                    >
                      {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copied ? "Tersalin" : "Salin"}</span>
                    </button>
                    <button
                      onClick={() => {
                        const merged = `${content.trim()}\n\n${quickToolOutput}`;
                        handleContentChange(merged);
                        setQuickToolOutput(null);
                      }}
                      className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-900 rounded text-[11px] font-semibold"
                    >
                      Sisipkan ke Draf
                    </button>
                  </>
                )}
                <button
                  onClick={() => {
                    setQuickToolOutput(null);
                    setQuickToolError(null);
                  }}
                  className="text-emerald-400 hover:text-white text-xs px-1"
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          <div className="flex-1 flex overflow-hidden">
          {/* Left Column: Markdown & Raw Editor */}
          {(editorMode === "edit" || editorMode === "split") && (
            <div
              className={`flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-full ${
                editorMode === "split" ? "w-full lg:w-1/2" : "w-full"
              }`}
            >
              {/* Toolbar */}
              <div className="p-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/90 flex flex-wrap items-center gap-1 text-xs text-slate-700 dark:text-slate-300">
                <button
                  type="button"
                  onClick={() => insertTextAtCursor("# ", "\n")}
                  className="px-2 py-1 font-bold rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                  title="Heading 1 (Judul Bab)"
                >
                  H1
                </button>
                <button
                  type="button"
                  onClick={() => insertTextAtCursor("## ", "\n")}
                  className="px-2 py-1 font-semibold rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                  title="Heading 2 (Sub-bab Utama, misal: 1.1)"
                >
                  H2
                </button>
                <button
                  type="button"
                  onClick={() => insertTextAtCursor("### ", "\n")}
                  className="px-2 py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                  title="Heading 3 (Sub-sub-bab, misal: 1.1.1)"
                >
                  H3
                </button>
                <div className="h-3.5 w-px bg-slate-300 dark:bg-slate-700 mx-1" />
                <button
                  type="button"
                  onClick={() => insertTextAtCursor("**", "**")}
                  className="px-2 py-1 font-bold rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                  title="Tebal (Bold)"
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => insertTextAtCursor("*", "*")}
                  className="px-2 py-1 italic rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                  title="Miring (Italic / Istilah Asing)"
                >
                  I
                </button>
                <button
                  type="button"
                  onClick={() => insertTextAtCursor("> ", "\n")}
                  className="px-2 py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                  title="Kutipan Langsung (Blockquote)"
                >
                  “ ”
                </button>
                <div className="h-3.5 w-px bg-slate-300 dark:bg-slate-700 mx-1" />
                <button
                  type="button"
                  onClick={() => insertTextAtCursor("- ")}
                  className="px-2 py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                  title="Daftar Poin (Bullet List)"
                >
                  • Poin
                </button>
                <button
                  type="button"
                  onClick={() => insertTextAtCursor("1. ")}
                  className="px-2 py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                  title="Daftar Bernomor (Numbered List)"
                >
                  1. Nomor
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertTextAtCursor(
                      "\n| No | Variabel / Indikator | Definisi | Skala |\n| :--- | :--- | :--- | :--- |\n| 1 | Variabel X | Keterangan | Likert |\n"
                    )
                  }
                  className="px-2 py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                  title="Sisipkan Tabel Standar Skripsi"
                >
                  Tabel
                </button>
                <button
                  type="button"
                  onClick={() => insertTextAtCursor("(Sugiyono, 2022)")}
                  className="px-2 py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors text-emerald-800 dark:text-emerald-400 font-medium"
                  title="Sisipkan Sitasi Standar APA"
                >
                  (Sitasi)
                </button>
              </div>

              {/* Textarea */}
              <textarea
                id="chapter-editor-textarea"
                value={content}
                onChange={(e) => handleContentChange(e.target.value)}
                placeholder={`Tuliskan naskah ${chapter.title} di sini... Gunakan format Markdown (## 1.1 Latar Belakang Masalah, paragraf baku, dan sitasi)`}
                className="flex-1 w-full p-6 text-sm font-mono leading-relaxed resize-none focus:outline-hidden bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>
          )}

          {/* Right Column: Live Academic Paper Preview (A4 4-4-3-3 Proportions) */}
          {(editorMode === "preview" || editorMode === "split") && (
            <div
              className={`h-full overflow-y-auto px-4 py-6 sm:px-8 sm:py-8 bg-slate-200/70 dark:bg-slate-950 ${
                editorMode === "split" ? "hidden lg:block lg:w-1/2" : "block w-full"
              }`}
            >
              {/* Paper Document Preview Simulation — block-level mx-auto grows naturally with content */}
              <div className="mx-auto w-full max-w-[740px] bg-white dark:bg-slate-900 print:bg-white rounded-lg academic-page pt-10 pb-8 pl-10 pr-8 sm:pt-14 sm:pb-12 sm:pl-16 sm:pr-12 min-h-[760px] h-auto font-academic text-slate-900 dark:text-slate-100 print:text-black border border-slate-200 dark:border-slate-800 shadow-sm">
                <div className="text-[11px] font-sans font-medium text-slate-400 dark:text-slate-500 text-center uppercase tracking-widest pb-4 mb-6 border-b border-slate-100 dark:border-slate-800">
                  Pratinjau Kertas A4 (Times New Roman 12pt · Spasi 1.5 · Margin 4-4-3-3 cm)
                </div>

                <div className="space-y-3.5">
                  {content.trim() ? (
                    renderAcademicMarkdownBlocks(content)
                  ) : (
                    <div className="text-center py-20 text-slate-400 dark:text-slate-500 font-sans text-sm">
                      <p className="font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Naskah Masih Kosong
                      </p>
                      <p className="text-xs">
                        Silakan mulai mengetik di editor atau gunakan tab{" "}
                        <strong className="text-emerald-800 dark:text-emerald-400">
                          "Generate Otomatis BAB (AI)"
                        </strong>{" "}
                        untuk membuat draf awal akademik secara instan.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          </div>
        </div>
      )}

      {/* TAB 2: AI GENERATOR */}
      {activeTab === "ai_generate" && (
        <div className="flex-1 overflow-y-auto p-6 max-w-4xl mx-auto w-full space-y-6">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 flex items-center justify-center text-emerald-800 dark:text-emerald-400">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Generate Naskah {chapter.title} oleh Dosen AI
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sistem AI akan menyusun naskah ilmiah baku sesuai metodologi{" "}
                  <strong className="text-slate-700 dark:text-slate-200">{project.methodology}</strong> dan menyelaraskannya dengan
                  judul skripsi Anda.
                </p>
              </div>
            </div>

            {/* Faculty Epistemology Info Banner */}
            <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-xl text-xs space-y-1">
              <div className="font-bold text-emerald-950 dark:text-emerald-200 flex items-center justify-between text-[11px]">
                <span>Laras Bahasa & Epistemologi: {facultyProfile.name}</span>
                <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 px-2 py-0.5 rounded">
                  Format Sitasi: {facultyProfile.standardCitation}
                </span>
              </div>
              <p className="text-emerald-900 dark:text-emerald-200/90 text-[11px] leading-relaxed">
                {facultyProfile.epistemologyTone}
              </p>
              <div className="text-[10px] text-emerald-800 dark:text-emerald-300/90 pt-0.5">
                <strong>Diksi Akademik Wajib:</strong> {facultyProfile.nomenclature.slice(0, 7).join(" · ")}
              </div>
            </div>

            {/* Word Target Progress Banner (>= 9,800 words standard) */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  Target Panjang Naskah (Standar ≥ {THESIS_MIN_TOTAL_WORDS.toLocaleString("id-ID")} Kata Total)
                </span>
                <span className="font-mono font-bold text-emerald-800 dark:text-emerald-400 tabular-nums">
                  {chapter.shortTitle}: {wordCount.toLocaleString("id-ID")} / {chapterTargetWords.toLocaleString("id-ID")} kata · Total:{" "}
                  {totalThesisWords.toLocaleString("id-ID")} / {THESIS_MIN_TOTAL_WORDS.toLocaleString("id-ID")} kata
                </span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-700 dark:bg-emerald-500 h-full transition-all duration-300"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((totalThesisWords / THESIS_MIN_TOTAL_WORDS) * 100)
                    )}%`,
                  }}
                />
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Tip Dosen Pembimbing: Untuk hasil terbaik mencapai 9.800+ kata, gunakan{" "}
                <strong>Mode Mendalam</strong> lalu generate per <strong>Sub-Bab Spesifik</strong> dan klik{" "}
                <em>&ldquo;Sisipkan di Akhir Draf&rdquo;</em> agar setiap sub-bab terurai tuntas (600–1.200 kata).
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Cakupan Naskah yang Ingin Dibuat:
                </label>
                <div className="flex items-center gap-2">
                  <label className="flex-1 flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-xs">
                    <input
                      type="radio"
                      name="scope"
                      checked={scopeType === "full"}
                      onChange={() => setScopeType("full")}
                    />
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      Seluruh {chapter.shortTitle} Lengkap
                    </span>
                  </label>

                  {chapter.subChapters && chapter.subChapters.length > 0 && (
                    <label className="flex-1 flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-xs">
                      <input
                        type="radio"
                        name="scope"
                        checked={scopeType === "subchapter"}
                        onChange={() => setScopeType("subchapter")}
                      />
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        Sub-Bab Spesifik
                      </span>
                    </label>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mode Kedalaman Penulisan AI:
                </label>
                <div className="flex items-center gap-2">
                  <label
                    className={`flex-1 flex items-center justify-between gap-2 p-2.5 rounded-lg border cursor-pointer text-xs transition-colors ${
                      depthMode === "deep"
                        ? "border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 dark:border-emerald-700"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="depthMode"
                        checked={depthMode === "deep"}
                        onChange={() => setDepthMode("deep")}
                      />
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Mendalam (~{activeTargetWords.toLocaleString("id-ID")} kata)
                      </span>
                    </div>
                  </label>

                  <label
                    className={`flex-1 flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer text-xs transition-colors ${
                      depthMode === "standard"
                        ? "border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 dark:border-emerald-700"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <input
                      type="radio"
                      name="depthMode"
                      checked={depthMode === "standard"}
                      onChange={() => setDepthMode("standard")}
                    />
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      Standar Cepat
                    </span>
                  </label>
                </div>
              </div>

              {scopeType === "subchapter" &&
                chapter.subChapters &&
                chapter.subChapters.length > 0 && (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Pilih Sub-Bab yang Ingin Di-generate (Target:{" "}
                      {effectiveRequestTargetWords.toLocaleString("id-ID")} kata):
                    </label>
                    <select
                      value={selectedSubChapter}
                      onChange={(e) => setSelectedSubChapter(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                    >
                      {chapter.subChapters.map((s) => (
                        <option key={s.id} value={`${s.code} ${s.title}`}>
                          {s.code} {s.title} (~
                          {getSubChapterTargetWords(
                            chapter.id,
                            `${s.code} ${s.title}`,
                            project.degree
                          ).toLocaleString("id-ID")}{" "}
                          kata)
                        </option>
                      ))}
                    </select>
                  </div>
                )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Petunjuk Khusus & Penekanan Kajian (Opsional):
              </label>
              <textarea
                rows={2}
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="Contoh: Fokuskan pada metode Agile Scrum; Sertakan data prasurvei terhadap 50 responden; Masukkan kajian teori SERVQUAL..."
                className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>

            <button
              onClick={handleGenerateChapter}
              disabled={isGenerating}
              className="w-full py-3 px-4 text-xs font-bold text-white bg-emerald-800 dark:bg-emerald-700 rounded-xl hover:bg-emerald-900 dark:hover:bg-emerald-600 transition-colors flex items-center justify-center gap-2 shadow-xs disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {depthMode === "deep"
                      ? `Dosen AI Sedang Menulis Naskah Mendalam (~${effectiveRequestTargetWords.toLocaleString("id-ID")} kata)...`
                      : "Dosen AI Sedang Merumuskan Naskah Akademik Baku (EYD V & Sitasi APA)..."}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {depthMode === "deep"
                      ? `Generate Mendalam ${chapter.shortTitle} (Target ~${effectiveRequestTargetWords.toLocaleString("id-ID")} Kata)`
                      : `Mulai Generate Naskah ${chapter.shortTitle} Sekarang`}
                  </span>
                </>
              )}
            </button>

            {generateError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{generateError}</span>
              </div>
            )}
          </div>

          {/* Generated Draft Output Card */}
          {generatedDraft && (
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-emerald-300 dark:border-emerald-800 shadow-sm space-y-4 animate-in fade-in duration-300">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Hasil Naskah Akademik yang Di-generate:
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-300 text-[11px] font-mono font-bold tabular-nums">
                    +{generatedWordCount.toLocaleString("id-ID")} kata
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleApplyDraft("replace")}
                    className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-800 dark:bg-emerald-700 hover:bg-emerald-900 dark:hover:bg-emerald-600 rounded-lg transition-colors"
                  >
                    Terapkan ke Editor (Ganti Naskah)
                  </button>
                  <button
                    onClick={() => handleApplyDraft("append")}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    Sisipkan di Akhir Draf
                  </button>
                </div>
              </div>

              {academicNotes && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-xl text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <strong>Catatan Pembimbing AI: </strong>
                    {academicNotes}
                  </div>
                </div>
              )}

              {/* Text preview */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl text-xs leading-relaxed max-h-96 overflow-y-auto whitespace-pre-wrap font-sans text-slate-800 dark:text-slate-200">
                {generatedDraft}
              </div>

              {suggestedRefs.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-1">
                    Daftar Rujukan Pustaka Terkait (Format APA 7th):
                  </span>
                  <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1 list-disc ml-5">
                    {suggestedRefs.map((ref, idx) => (
                      <li key={idx}>{ref}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: LECTURER REVIEW & DEFENSE SIMULATION */}
      {activeTab === "lecturer_review" && (
        <div className="flex-1 overflow-y-auto p-6 max-w-4xl mx-auto w-full space-y-6">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Award className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                Simulasi Sidang & Evaluasi Kritis Dosen Penguji
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Uji kesiapan naskah {chapter.title} sebelum diserahkan ke Dosen
                Pembimbing. Dapatkan prediksi pertanyaan ujian sidang skripsi.
              </p>
            </div>

            <button
              onClick={handleReviewChapter}
              disabled={isReviewing}
              className="py-2.5 px-5 text-xs font-bold text-white bg-blue-700 dark:bg-blue-600 rounded-xl hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors flex items-center gap-2 shrink-0 shadow-xs disabled:opacity-50"
            >
              {isReviewing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Dosen Penguji Sedang Memeriksa...</span>
                </>
              ) : (
                <>
                  <Award className="w-4 h-4" />
                  <span>Jalankan Review Dosen AI</span>
                </>
              )}
            </button>
          </div>

          {reviewError && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{reviewError}</span>
            </div>
          )}

          {reviewResult ? (
            <div className="space-y-4 animate-in fade-in duration-300">
              {/* Score & Verdict Card */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 text-center">
                  <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    Skor Kelayakan Akademik
                  </span>
                  <div className="text-4xl font-extrabold text-blue-700 dark:text-blue-400 mt-1 tabular-nums">
                    {reviewResult.overallScore}
                    <span className="text-sm font-normal text-slate-400 dark:text-slate-500">/100</span>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 text-center md:col-span-2">
                  <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    Status Kesiapan Sidang
                  </span>
                  <div
                    className={`text-lg font-bold mt-1 ${
                      reviewResult.overallScore >= 80
                        ? "text-emerald-700 dark:text-emerald-400"
                        : reviewResult.overallScore >= 65
                        ? "text-amber-700 dark:text-amber-400"
                        : "text-red-700 dark:text-red-400"
                    }`}
                  >
                    {reviewResult.status}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {reviewResult.overallScore >= 80
                      ? "Naskah telah memenuhi parameter kelogisan argumen dan metode baku."
                      : "Terdapat beberapa poin krusial yang perlu disempurnakan sebelum bimbingan."}
                  </p>
                </div>
              </div>

              {/* Strengths & Weaknesses */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800/80 shadow-xs">
                  <div className="text-xs font-bold text-emerald-900 dark:text-emerald-300 mb-2 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    Keunggulan Naskah (Strengths):
                  </div>
                  <ul className="text-xs text-slate-700 dark:text-slate-300 space-y-1.5 list-disc ml-5">
                    {reviewResult.strengths.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-amber-200 dark:border-amber-800/80 shadow-xs">
                  <div className="text-xs font-bold text-amber-900 dark:text-amber-300 mb-2 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    Kelemahan Kritis yang Berisiko Diserang Penguji:
                  </div>
                  <ul className="text-xs text-slate-700 dark:text-slate-300 space-y-1.5 list-disc ml-5">
                    {reviewResult.criticalWeaknesses.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Defense Questions and Ideal Answers */}
              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  Bocoran Pertanyaan Sidang & Strategi Jawaban:
                </div>

                <div className="space-y-3">
                  {reviewResult.defenseQuestions.map((q, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl space-y-1.5"
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Q{idx + 1}: "{q.question}"
                      </div>
                      <div className="text-xs text-blue-900 dark:text-blue-200 bg-blue-50/70 dark:bg-blue-950/50 p-2.5 rounded-lg border border-blue-200/60 dark:border-blue-800/70">
                        <strong className="text-blue-950 dark:text-blue-100">
                          Kisi-Kisi Jawaban Ideal Mahasiswa:{" "}
                        </strong>
                        {q.idealAnswerTip}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Actionable Revisions */}
              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  Rekomendasi Perbaikan Konkret (Actionable Tasks):
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {reviewResult.actionableRevisions.map((rev, idx) => (
                    <div key={idx} className="py-2.5 space-y-0.5">
                      <div className="font-bold text-slate-800 dark:text-slate-200">
                        Bagian: {rev.section}
                      </div>
                      <div className="text-slate-600 dark:text-slate-400">
                        <strong>Catatan:</strong> {rev.feedback}
                      </div>
                      <div className="text-emerald-900 dark:text-emerald-300 font-medium">
                        <strong>Solusi:</strong> {rev.suggestion}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              <Award className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">
                Belum Ada Riwayat Review untuk Bab Ini
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-md mx-auto">
                Klik tombol <strong>"Jalankan Review Dosen AI"</strong> di atas untuk
                meminta simulasi evaluasi sidang dan kisi-kisi pertanyaan penguji.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: OFFICIAL CHAPTER GUIDELINES */}
      {activeTab === "guidelines" && currentGuideline && (
        <div className="flex-1 overflow-y-auto p-6 max-w-4xl mx-auto w-full space-y-6">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div>
              <span className="text-[10px] font-bold tracking-wider text-emerald-800 dark:text-emerald-400 uppercase">
                Buku Pedoman Penulisan Skripsi
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {currentGuideline.title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                {currentGuideline.purpose}
              </p>
            </div>

            <div className="space-y-3 pt-2">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                Struktur Sub-Bab Baku yang Wajib Ada:
              </h3>
              <div className="grid grid-cols-1 gap-2.5">
                {currentGuideline.standardSubChapters.map((sub, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {sub.code} {sub.title}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {sub.explanation}
                    </p>
                    <div className="text-[11px] text-emerald-900 dark:text-emerald-300 font-medium flex items-start gap-1.5">
                      <Lightbulb className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>
                        <strong>Tips Pembimbing:</strong> {sub.tips}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-xl space-y-2">
                <div className="text-xs font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-800 dark:text-emerald-400" />
                  Kaidah Pokok Penulisan:
                </div>
                <ul className="text-xs text-slate-700 dark:text-slate-300 space-y-1 list-disc ml-4">
                  {currentGuideline.keyRules.map((rule, idx) => (
                    <li key={idx}>{rule}</li>
                  ))}
                </ul>
              </div>

              <div className="p-4 bg-red-50/70 dark:bg-rose-950/40 border border-red-200 dark:border-rose-800/80 rounded-xl space-y-2">
                <div className="text-xs font-bold text-red-950 dark:text-rose-200 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-red-600 dark:text-rose-400" />
                  Kesalahan Umum Mahasiswa:
                </div>
                <ul className="text-xs text-slate-700 dark:text-slate-300 space-y-1 list-disc ml-4">
                  {currentGuideline.commonMistakes.map((mis, idx) => (
                    <li key={idx}>{mis}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
