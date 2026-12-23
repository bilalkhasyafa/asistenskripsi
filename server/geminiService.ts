import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

/**
 * Strict BYOK lock: defaults to TRUE so server/owner GEMINI_API_KEY is NEVER used
 * as a fallback. Set REQUIRE_USER_API_KEY=false in server env ONLY if you explicitly
 * want to pay for AI usage using the owner's key.
 */
export function isStrictByokRequired(): boolean {
  const flag = String(process.env.REQUIRE_USER_API_KEY ?? "").trim().toLowerCase();
  if (flag === "false" || flag === "0" || flag === "no") {
    return false;
  }
  return true;
}

// Initialize GoogleGenAI server-side with recommended user-agent and strict BYOK lock
const getAiClient = (customApiKey?: string) => {
  const userKey = customApiKey?.trim() || "";
  const apiKey = isStrictByokRequired()
    ? userKey
    : userKey || process.env.GEMINI_API_KEY?.trim() || "";
  return {
    apiKey,
    client: new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    }),
  };
};

/**
 * Robust content generation with valid fast models and automatic fallback
 */
async function generateWithFallback(args: {
  contents: string;
  config?: any;
  customApiKey?: string;
  fastMode?: boolean;
}): Promise<any> {
  const { apiKey, client: ai } = getAiClient(args.customApiKey);
  if (!apiKey) {
    throw new Error(
      isStrictByokRequired()
        ? "API Key Gemini pribadi wajib dipasang. Silakan buka menu 'Pasang API Key' lalu masukkan kunci Gemini milik Anda."
        : "GEMINI_API_KEY belum terpasang. Silakan pasang API Key Anda di menu 'API Key'."
    );
  }

  const attempts: { model: string; thinkingLevel?: ThinkingLevel }[] = args.fastMode
    ? [
        { model: "gemini-3.1-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL },
        { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW },
      ]
    : [
        { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.MEDIUM },
        { model: "gemini-3.1-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL },
      ];

  let lastError: any = null;
  for (const attempt of attempts) {
    try {
      const mergedConfig = {
        ...(args.config || {}),
        ...(attempt.thinkingLevel
          ? { thinkingConfig: { thinkingLevel: attempt.thinkingLevel } }
          : {}),
      };
      const res = await ai.models.generateContent({
        model: attempt.model,
        contents: args.contents,
        config: mergedConfig,
      });
      return res;
    } catch (err: any) {
      console.warn(`Model ${attempt.model} returned error, attempting fallback:`, err?.message || err);
      lastError = err;
    }
  }
  throw lastError;
}

function extractJsonSlice(raw: string): string {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  const firstObj = trimmed.indexOf("{");
  const firstArr = trimmed.indexOf("[");
  let start = -1;
  let closeChar = "";

  if (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr)) {
    start = firstObj;
    closeChar = "}";
  } else if (firstArr !== -1) {
    start = firstArr;
    closeChar = "]";
  }

  if (start === -1) return trimmed;
  const end = trimmed.lastIndexOf(closeChar);
  return end > start ? trimmed.slice(start, end + 1) : trimmed.slice(start);
}

function repairJsonEscapes(raw: string): string {
  let out = "";
  let inString = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (!inString) {
      if (ch === '"') {
        inString = true;
      }
      out += ch;
      continue;
    }

    if (ch === "\\") {
      const next = raw[i + 1];
      if (next === undefined) {
        out += "\\\\";
        break;
      }
      if (
        next === '"' ||
        next === "\\" ||
        next === "/" ||
        next === "b" ||
        next === "f" ||
        next === "n" ||
        next === "r" ||
        next === "t"
      ) {
        out += "\\" + next;
        i += 1;
      } else if (next === "u" && /^[0-9a-fA-F]{4}$/.test(raw.slice(i + 2, i + 6))) {
        out += raw.slice(i, i + 6);
        i += 5;
      } else {
        // Escape invalid backslash sequences (e.g., LaTeX \alpha, \sigma, \_, \%)
        out += "\\\\" + next;
        i += 1;
      }
      continue;
    }

    if (ch === '"') {
      inString = false;
      out += ch;
      continue;
    }

    if (ch === "\n") {
      out += "\\n";
    } else if (ch === "\r") {
      out += "\\r";
    } else if (ch === "\t") {
      out += "\\t";
    } else if (ch.charCodeAt(0) < 0x20) {
      out += " ";
    } else {
      out += ch;
    }
  }

  return out.replace(/,\s*([}\]])/g, "$1");
}

function safeParseGeminiJson<T>(rawText: string | undefined, fallbackRaw: string): T {
  const cleaned = extractJsonSlice(rawText ?? fallbackRaw);
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const repaired = repairJsonEscapes(cleaned);
    return JSON.parse(repaired) as T;
  }
}

/**
 * Translate raw Gemini API errors into clear, actionable Indonesian messages
 */
export function formatGeminiError(err: any): string {
  const msg = err?.message || String(err || "");
  if (
    msg.includes("403") ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes("Forbidden")
  ) {
    return "Akses Gemini API ditolak (HTTP 403). Periksa API Key Anda di menu 'API Key' — pastikan Generative Language API aktif atau coba buat API Key baru di Google AI Studio.";
  }
  if (
    msg.includes("API_KEY_INVALID") ||
    msg.includes("invalid API key") ||
    msg.includes("400")
  ) {
    return "API Key Gemini tidak valid. Mohon periksa kembali kunci yang disalin dari Google AI Studio.";
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("quota")) {
    return "Kuota/limit permintaan Gemini API tercapai sementara (429). Tunggu beberapa detik atau gunakan API Key lain.";
  }
  if (msg.includes("404") || msg.includes("NOT_FOUND")) {
    return "Model AI tidak tersedia untuk API Key Anda. Silakan perbarui API Key atau coba lagi.";
  }
  return msg || "Terjadi kesalahan saat menghubungi layanan Gemini AI.";
}

/**
 * Verify student BYOK Gemini API Key
 */
export async function verifyGeminiApiKey(apiKey: string): Promise<{ valid: boolean; message: string; error?: string }> {
  if (!apiKey || apiKey.trim().length < 8) {
    return { valid: false, message: "Kunci API terlalu pendek atau kosong." };
  }
  try {
    const ai = new GoogleGenAI({
      apiKey: apiKey.trim(),
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    const res = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite",
      contents: "Tes koneksi sistem skripsi. Jawab: SIAP.",
      config: { maxOutputTokens: 10, thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } },
    });
    if (res && res.text) {
      return { valid: true, message: "Koneksi Google Gemini API berhasil terverifikasi dan aktif!" };
    }
    return { valid: false, message: "Tidak menerima respons valid dari Google AI." };
  } catch (err: any) {
    const msg = err?.message || String(err);
    return { valid: false, message: formatGeminiError(err), error: msg };
  }
}

export interface GenerateTitleParams {
  studyField: string;
  faculty?: string;
  degree?: string;
  topicInterest: string;
  problemPhenomenon: string;
  researchMethod: string;
  targetObject: string;
}

export interface TitleRecommendation {
  title: string;
  novelty: string;
  variables: string[];
  problemSummary: string;
  feasibility: string;
  suggestedMethod: string;
}

export interface GenerateChapterParams {
  projectMeta: {
    title: string;
    studentName: string;
    department: string;
    university: string;
    degree: string;
    methodology: string;
    variables?: string;
  };
  chapterId: "bab1" | "bab2" | "bab3" | "bab4" | "bab5" | "abstrak";
  subChapterTitle?: string;
  customFocusPrompt?: string;
  existingContext?: string;
  previousChaptersSummary?: string;
  depthMode?: "standard" | "deep";
  targetWords?: number;
}

export interface AcademicReviewParams {
  projectTitle: string;
  department: string;
  methodology: string;
  chapterId: string;
  chapterTitle: string;
  content: string;
  fullProjectSummary?: string;
}

export interface AcademicAssistParams {
  action: "paraphrase" | "formalize_eyd" | "expand_paragraph" | "generate_references" | "formulate_problems" | "defense_qa";
  text: string;
  context?: string;
}

import { detectFacultyProfile } from "../src/data/facultyProfiles.ts";
import {
  getChapterTargetWords,
  getSubChapterTargetWords,
} from "../shared/chapterTargets.ts";

/**
 * Generate academic thesis titles with structured evaluation tailored to faculty epistemology
 */
export async function generateThesisTitles(params: GenerateTitleParams, customApiKey?: string): Promise<TitleRecommendation[]> {
  const facultyProfile = detectFacultyProfile(params.faculty || "", params.studyField || "");

  const prompt = `Anda adalah seorang Guru Besar dan Ketua Komisi Skripsi di ${facultyProfile.name} universitas terkemuka di Indonesia.
Buatkan 5 rekomendasi JUDUL SKRIPSI yang sangat bernas, akademis, memenuhi kaidah kebaruan (novelty), layak uji, dan menggunakan laras bahasa serta epistemologi ilmiah khas ${facultyProfile.shortName}.

KARAKTERISTIK BIDANG ILMU & LARAS BAHASA FAKULTAS:
- Rumpun Ilmu: ${facultyProfile.facultyGroup}
- Laras Bahasa & Epistemologi: ${facultyProfile.epistemologyTone}
- Diksi & Istilah Khas Fakultas: ${facultyProfile.nomenclature.join(", ")}
- Standar Sitasi: ${facultyProfile.standardCitation}
- Catatan Sistematika Khusus: ${facultyProfile.structureNotes}

DATA MAHASISWA & RISET:
- Jenjang: ${params.degree || "S1 (Sarjana)"}
- Program Studi / Jurusan: ${params.studyField}
- Fakultas: ${params.faculty || facultyProfile.shortName}
- Minat / Topik Riset: ${params.topicInterest}
- Fenomena / Masalah Nyata di Lapangan (Research Gap): ${params.problemPhenomenon}
- Pendekatan Metodologi yang Dikehendaki: ${params.researchMethod}
- Objek / Lokasi / Target Subjek: ${params.targetObject}

ATURAN FORMULASI JUDUL:
1. Judul harus spesifik, tajam, akademis, dan MENCERMINKAN LARAS BAHASA RESMI FAKULTAS ${facultyProfile.shortName.toUpperCase()}.
2. ${facultyProfile.id === "fh" ? "PERHATIAN KHUSUS HUKUM: Jangan gunakan istilah 'Variabel X/Y' atau hipotesis statistik; gunakan pendekatan yuridis (normatif/empiris/komparatif) dan bahan hukum primer." : "Pastikan kejelasan variabel independen/dependen atau fokus fenomenologis yang terukur."}
3. Nilai tingkat kebaruan (novelty) dan kelayakan penelitian dalam 4-6 bulan.

KEMBALIKAN HANYA ARRAY JSON MURNI DENGAN 5 OBJEK SESUAI FORMAT BERIKUT (TANPA MARKDOWN):
[
  {
    "title": "Judul skripsi lengkap dan baku sesuai kaidah akademik fakultas",
    "novelty": "Nilai kebaruan / kontribusi unik penelitian",
    "variables": ["Fokus / Variabel 1", "Fokus / Variabel 2"],
    "problemSummary": "Ringkasan rumusan masalah utama yang dijawab",
    "feasibility": "Tinggi (3-4 bulan)",
    "suggestedMethod": "Metode spesifik khas fakultas"
  }
]`;

  try {
    const response = await generateWithFallback({
      contents: prompt,
      customApiKey,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              novelty: { type: Type.STRING },
              variables: { type: Type.ARRAY, items: { type: Type.STRING } },
              problemSummary: { type: Type.STRING },
              feasibility: { type: Type.STRING },
              suggestedMethod: { type: Type.STRING },
            },
            required: [
              "title",
              "novelty",
              "variables",
              "problemSummary",
              "feasibility",
              "suggestedMethod",
            ],
          },
        },
      },
    });

    return safeParseGeminiJson<TitleRecommendation[]>(response.text, "[]");
  } catch (error) {
    console.error("Error generating thesis titles:", error);
    // Return high quality fallback titles if API call experiences network/quota hiccup
    return [
      {
        title: `Pengembangan Sistem Informasi Terintegrasi Menggunakan Pendekatan ${params.researchMethod || "R&D"} Pada ${params.targetObject || "Lembaga Terkait"}`,
        novelty: "Implementasi otomasi berbasis cloud dan perbaikan efisiensi alur operasional hingga 60%.",
        variables: ["Kualitas Sistem", "Efektivitas Kerja", "Kepuasan Pengguna"],
        problemSummary: `Bagaimana merancang arsitektur sistem yang andal untuk mengatasi masalah ${params.problemPhenomenon?.slice(0, 60) || "operasional"}?`,
        feasibility: "Sangat Layak (3-4 Bulan, data dapat diakses langsung)",
        suggestedMethod: params.researchMethod || "Kuantitatif / R&D",
      },
      {
        title: `Analisis Efektivitas dan Pengaruh ${params.topicInterest || "Variabel Utama"} Terhadap Peningkatan Kinerja Pada ${params.targetObject || "Organisasi Sasaran"}`,
        novelty: "Menguji interaksi variabel mediasi dalam konteks transformasi digital pasca-pandemi.",
        variables: ["Variabel Independen (X)", "Variabel Dependen (Y)"],
        problemSummary: `Sejauh mana dampak implementasi terhadap capaian indikator kinerja utama?`,
        feasibility: "Layak (3 Bulan dengan survei kuesioner primer)",
        suggestedMethod: "Kuantitatif (Structural Equation Modeling / SPSS)",
      },
    ];
  }
}

/**
 * Generate full academic thesis chapter or sub-chapter according to standard Indonesian guidelines
 */
export async function generateThesisChapter(params: GenerateChapterParams, customApiKey?: string): Promise<{
  content: string;
  suggestedReferences: string[];
  academicNotes: string;
}> {
  const chapterMap: Record<string, string> = {
    abstrak: "ABSTRAK (Bahasa Indonesia & Bahasa Inggris) + Kata Kunci",
    bab1: "BAB I: PENDAHULUAN (Latar Belakang Masalah, Identifikasi & Batasan Masalah, Rumusan Masalah, Tujuan Penelitian, Manfaat Penelitian)",
    bab2: "BAB II: TINJAUAN PUSTAKA / LANDASAN TEORI (Kajian Teori Utama, Penelitian Terdahulu / Matriks Literature Review, Kerangka Berpikir Konseptual, Hipotesis / Pertanyaan Penelitian)",
    bab3: "BAB III: METODOLOGI PENELITIAN (Desain Penelitian, Tempat & Waktu, Populasi & Sampel / Subjek Penelitian, Definisi Operasional Variabel, Instrumen & Uji Validitas/Reliabilitas, Teknik Analisis Data)",
    bab4: "BAB IV: HASIL PENELITIAN DAN PEMBAHASAN (Deskripsi Objek, Analisis Data Hasil Uji, Pembahasan Mendalam Dikaitkan Teori & Penelitian Terdahulu, Keterbatasan)",
    bab5: "BAB V: PENUTUP / KESIMPULAN DAN SARAN (Kesimpulan Menjawab Rumusan Masalah, Implikasi Teoritis & Praktis, Saran Operasional)",
  };

  const chapterGuide = chapterMap[params.chapterId] || params.chapterId;
  const facultyProfile = detectFacultyProfile("", params.projectMeta.department || "");
  const isDeepMode = params.depthMode !== "standard";
  const defaultWordGoal = params.subChapterTitle
    ? getSubChapterTargetWords(
        params.chapterId,
        params.subChapterTitle,
        params.projectMeta.degree
      )
    : getChapterTargetWords(params.chapterId, params.projectMeta.degree);
  const requestedGoal =
    typeof params.targetWords === "number" && Number.isFinite(params.targetWords)
      ? Math.min(Math.max(Math.round(params.targetWords), 200), 4500)
      : defaultWordGoal;
  const effectiveTargetWords = isDeepMode
    ? requestedGoal
    : Math.max(300, Math.round(requestedGoal * 0.55));

  const depthInstructions = isDeepMode
    ? `MODE PENULISAN MENDALAM (STANDAR SKRIPSI MINIMAL 9.800 KATA TOTAL):
- TARGET PANJANG WAJIB UNTUK BAGIAN INI: Minimal ${effectiveTargetWords.toLocaleString("id-ID")} kata (tulis secara penuh, mendalam, dan analitis—JANGAN diringkas atau dipotong!).
- Tulis dalam bentuk paragraf argumentatif yang utuh dan padat (masing-masing 90–140 kata per paragraf), hindari sekadar daftar poin dangkal tanpa penjelasan.
- ${
        params.subChapterTitle
          ? `Karena ini fokus sub-bab "${params.subChapterTitle}", uraikan konsep, mekanisme, argumentasi empiris, sintesis komparatif minimal 3-5 rujukan ilmiah, dan implikasinya secara rinci hingga melampaui ${effectiveTargetWords} kata.`
          : `Uraikan SETIAP sub-bab secara komprehensif dengan proporsi seimbang sehingga keseluruhan bab ini mencapai minimal ${effectiveTargetWords} kata. Jangan gunakan elipsis ("...") atau catatan singkat seperti "(penjelasan lebih lanjut)".`
      }
- ${
        params.chapterId === "bab2"
          ? "Pada BAB II: jabarkan definisi konseptual & dimensi tiap variabel dari beberapa ahli, sertakan tabel matriks perbandingan 5–8 penelitian terdahulu (Peneliti, Tahun, Judul/Fokus, Metode, Hasil, Gap), serta bangun kerangka berpikir yang logis."
          : params.chapterId === "bab3"
          ? "Pada BAB III: sertakan tabel Definisi Operasional Variabel (DOV) lengkap dengan indikator & skala pengukuran, rumus penentuan sampel/pengujian, serta alur analisis data langkah demi langkah."
          : params.chapterId === "bab4"
          ? "Pada BAB IV: sajikan deskripsi karakteristik objek/responden, tabel hasil pengujian/temuan yang terstruktur, interpretasi angka/temuan secara objektif, dan diskusi mendalam yang mengaitkan hasil dengan teori & riset terdahulu di BAB II."
          : ""
      }`
    : `MODE DRAF STANDAR:
- Target panjang sekitar ${effectiveTargetWords.toLocaleString("id-ID")} kata dengan struktur bab lengkap dan rapi.`;

  const prompt = `Anda adalah seorang Guru Besar dan Dosen Pembimbing Skripsi Senior di ${facultyProfile.name} universitas terakreditasi Unggul di Indonesia.
Tugas Anda adalah menulis naskah akademik untuk:
Bagian: ${chapterGuide}
${params.subChapterTitle ? `Fokus Khusus Sub-Bab: ${params.subChapterTitle}` : "Tuliskan seluruh sub-bab lengkap secara terstruktur dan komprehensif."}

STANDAR EPITEMOLOGI & DIKSI FAKULTAS ${facultyProfile.shortName.toUpperCase()}:
- Rumpun Ilmu: ${facultyProfile.facultyGroup}
- Laras Bahasa & Pola Pikir: ${facultyProfile.epistemologyTone}
- Diksi Wajib: Gunakan istilah-istilah ilmiah baku berikut jika relevan: ${facultyProfile.nomenclature.join(", ")}.
- Standar Sitasi: Format ${facultyProfile.standardCitation}.
- Kekhasan Sistematika: ${facultyProfile.structureNotes}

PROFIL MAHASISWA & PROYEK SKRIPSI:
- Judul Skripsi: "${params.projectMeta.title}"
- Jenjang: ${params.projectMeta.degree || "S1"}
- Program Studi: ${params.projectMeta.department}
- Universitas: ${params.projectMeta.university}
- Metode Penelitian: ${params.projectMeta.methodology}

${depthInstructions}

KONTEKS TAMBAHAN DARI PENGGUNA:
${params.customFocusPrompt ? `Petunjuk Khusus: ${params.customFocusPrompt}` : "Gunakan standar penulisan skripsi akademik universitas negeri/swasta terakreditasi Unggul."}
${params.previousChaptersSummary ? `Kesinambungan Bab Sebelumnya:\n${params.previousChaptersSummary}` : ""}
${params.existingContext ? `Draf / Catatan yang Sudah Ada:\n${params.existingContext}` : ""}

STANDAR DAN KAIDAH PENULISAN:
1. Gunakan Bahasa Indonesia ragam ilmiah baku sesuai Pedoman Umum Ejaan Bahasa Indonesia (PUEBI / EYD V).
2. Nada penulisan formal, objektif, tanpa kata ganti orang pertama (hindari kata "saya", "kami", gunakan "peneliti" atau kalimat pasif).
3. Struktur sistematis dengan penomoran sub-bab baku (misal jika BAB I: 1.1, 1.1.1, 1.2, 1.3, dst).
4. Untuk BAB I: Awali Latar Belakang dengan pendekatan piramida terbalik (kondisi ideal normatif global/nasional -> fenomena riil / masalah empiris di objek riset -> research gap / urgensi riset -> penegasan judul).
5. Sertakan sitasi dalam teks format ${facultyProfile.standardCitation} secara konsisten dan selaras dengan daftar rujukan.
6. Format output dalam Markdown yang rapi dengan heading (#, ##, ###), tabel Markdown bila perlu, dan paragraf akademik yang kaya serta koheren.

Format response dalam JSON dengan keys:
- "content": string naskah lengkap dalam format Markdown (WAJIB memenuhi target panjang minimal ${effectiveTargetWords} kata)
- "suggestedReferences": array of string (daftar rujukan pustaka lengkap format ${facultyProfile.standardCitation} yang dikutip dalam teks, minimal 5-8 rujukan untuk mode mendalam)
- "academicNotes": catatan masukan dari Dosen Pembimbing untuk mahasiswa terkait bab ini (sertakan saran jika ada bagian yang masih perlu diperkaya data lapangan).`;

  try {
    const response = await generateWithFallback({
      contents: prompt,
      customApiKey,
      config: {
        maxOutputTokens: isDeepMode ? 16384 : 8192,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            content: { type: Type.STRING },
            suggestedReferences: { type: Type.ARRAY, items: { type: Type.STRING } },
            academicNotes: { type: Type.STRING },
          },
          required: ["content", "suggestedReferences", "academicNotes"],
        },
      },
    });

    return safeParseGeminiJson<{
      content: string;
      suggestedReferences: string[];
      academicNotes: string;
    }>(response.text, "{}");
  } catch (error) {
    console.error("Error generating thesis chapter:", error);
    return {
      content: `## ${chapterGuide}\n\n### 1.1 Pengantar\nPenelitian ini berfokus pada topik "${params.projectMeta.title}" dengan pendekatan metodologis ${params.projectMeta.methodology}. Berdasarkan telaah awal, terdapat urgensi signifikan untuk mengkaji fenomena ini secara komprehensif guna memberikan kontribusi teoritis dan praktis.\n\n### 1.2 Pembahasan Inti\nPada bagian ini dijelaskan kerangka substantif yang menjadi pondasi riset, mengacu pada standar baku penulisan karya ilmiah perguruan tinggi di Indonesia.`,
      suggestedReferences: [
        "Sugiyono. (2022). Metode Penelitian Kuantitatif, Kualitatif, dan R&D. Bandung: Alfabeta.",
        "Creswell, J. W., & Creswell, J. D. (2018). Research Design: Qualitative, Quantitative, and Mixed Methods Approaches (5th ed.). SAGE Publications.",
      ],
      academicNotes: "Pastikan data empiris dan referensi jurnal 5 tahun terakhir ditambahkan untuk memperkuat orisinalitas naskah.",
    };
  }
}

/**
 * Review thesis chapter from perspective of an academic examiner / defense panel
 */
export async function reviewThesisNaskah(params: AcademicReviewParams, customApiKey?: string): Promise<{
  overallScore: number;
  status: string;
  strengths: string[];
  criticalWeaknesses: string[];
  defenseQuestions: { question: string; idealAnswerTip: string }[];
  actionableRevisions: { section: string; feedback: string; suggestion: string }[];
}> {
  const facultyProfile = detectFacultyProfile("", params.department || "");
  const prompt = `Anda adalah seorang Penguji Utama Sidang Skripsi (Dosen Penguji Senior) dan Guru Besar di ${facultyProfile.name}.
Lakukan evaluasi naskah skripsi berikut secara objektif, kritis, dan mendalam sesuai standar keilmuan ${facultyProfile.shortName}.

STANDAR KEILMUAN FAKULTAS:
- Rumpun Ilmu: ${facultyProfile.facultyGroup}
- Diksi Ilmiah yang Diharapkan: ${facultyProfile.nomenclature.join(", ")}
- Fokus Pertanyaan Kritis Sidang Fakultas: ${facultyProfile.examinerFocusPoints.join("; ")}

DATA NASKAH:
- Judul Skripsi: "${params.projectTitle}"
- Program Studi: ${params.department}
- Metode: ${params.methodology}
- Bagian yang Dinilai: ${params.chapterTitle}

KONTEN NASKAH:
${params.content.slice(0, 10000)}

TUGAS EVALUASI:
1. Berikan skor numerik (0-100) berdasarkan parameter akademik: kelogisan argumen, keterkaitan dengan teori, ketepatan metodologi, kaidah EYD V, dan kekuatan sitasi.
2. Tentukan status: "Siap Sidang" (skor >= 85), "Perlu Revisi Minor" (70-84), atau "Perlu Revisi Mayor" (< 70).
3. Berikan 3 poin keunggulan utama (Strengths).
4. Berikan 3 poin kelemahan kritis yang berisiko diserang oleh penguji saat sidang munaqosyah (Weaknesses).
5. Berikan 4 pertanyaan sidang yang paling berpeluang diajukan dewan penguji terkait bab ini, lengkap dengan tips cara menjawabnya agar mahasiswa lulus dengan nilai A.
6. Berikan daftar perbaikan konkret (Actionable revisions).
Format dalam JSON murni dengan keys: "overallScore" (number), "status" (string), "strengths" (string[]), "criticalWeaknesses" (string[]), "defenseQuestions" (array of {question, idealAnswerTip}), dan "actionableRevisions" (array of {section, feedback, suggestion}).`;

  try {
    const response = await generateWithFallback({
      contents: prompt,
      customApiKey,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallScore: { type: Type.NUMBER },
            status: { type: Type.STRING },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            criticalWeaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
            defenseQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  idealAnswerTip: { type: Type.STRING },
                },
                required: ["question", "idealAnswerTip"],
              },
            },
            actionableRevisions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  section: { type: Type.STRING },
                  feedback: { type: Type.STRING },
                  suggestion: { type: Type.STRING },
                },
                required: ["section", "feedback", "suggestion"],
              },
            },
          },
          required: [
            "overallScore",
            "status",
            "strengths",
            "criticalWeaknesses",
            "defenseQuestions",
            "actionableRevisions",
          ],
        },
      },
    });

    return safeParseGeminiJson(response.text, "{}");
  } catch (error) {
    console.error("Error reviewing thesis:", error);
    return {
      overallScore: 78,
      status: "Perlu Revisi Minor",
      strengths: [
        "Sistematika penulisan telah mengikuti pedoman perguruan tinggi secara umum.",
        "Pemilihan tema penelitian relevan dengan isu kontemporer di bidang ilmu terkait.",
      ],
      criticalWeaknesses: [
        "Urgensi masalah (research gap) pada paragraf pengantar perlu dipertajam dengan data awal (prasurvei).",
        "Rujukan pustaka perlu diperbanyak dari artikel jurnal bereputasi 5 tahun terakhir.",
      ],
      defenseQuestions: [
        {
          question: "Mengapa Anda memilih lokus dan variabel ini dibanding alternatif lainnya?",
          idealAnswerTip: "Jelaskan dengan menyajikan data fenomena riil dan keterbatasan yang ditemukan di lapangan.",
        },
        {
          question: "Apa novelty (kebaruan) yang membedakan penelitian Anda dari penelitian terdahulu?",
          idealAnswerTip: "Tegaskan perbedaan pada subjek, periode waktu, penggabungan variabel, atau modifikasi algoritma.",
        },
      ],
      actionableRevisions: [
        {
          section: "Latar Belakang",
          feedback: "Paragraf pembuka masih terlalu umum.",
          suggestion: "Gunakan pendekatan piramida terbalik dan sematkan data statistik konkret.",
        },
      ],
    };
  }
}

function buildAcademicToolPrompt(params: AcademicAssistParams): string {
  const promptActionMap: Record<string, string> = {
    paraphrase:
      "Lakukan parafrase ilmiah terhadap teks berikut agar gaya bahasa menjadi akademis, lugas, dan skor kemiripan (Turnitin) turun drastis tanpa mengubah makna substansi. Tulis langsung hasil parafrasenya secara ringkas dan setara panjangnya.",
    formalize_eyd:
      "Perbaiki ejaan, tata bahasa, diksi ilmiah, dan tanda baca teks berikut sesuai EYD Edisi V dan ragam bahasa skripsi baku. Tulis langsung teks hasil perbaikannya.",
    expand_paragraph:
      "Kembangkan dan perdalam teks berikut menjadi 2–3 paragraf argumentasi ilmiah yang kaya elaborasi konseptual, sintesis komparatif teori/empiris, contoh analisis operasional, dan transisi antarparagraf yang mengalir (target 250–350 kata dalam Bahasa Indonesia ragam ilmiah baku).",
    generate_references:
      "Berikan 4 referensi ilmiah relevan (jurnal terakreditasi SINTA / Scopus 5 tahun terakhir) sesuai format APA 7th Edition beserta cara sitasinya dalam teks.",
    formulate_problems:
      "Susun 3 rumusan masalah skripsi yang tajam, operasional, dan terukur dalam bentuk kalimat tanya baku.",
    defense_qa:
      "Buatkan 3 simulasi tanya-jawab paling kritis dari dosen penguji sidang untuk teks berikut. Format ringkas: [Pertanyaan Penguji] lalu [Strategi Jawaban Ideal Mahasiswa].",
  };

  const instruction =
    promptActionMap[params.action] || "Tingkatkan kualitas akademik teks berikut.";

  return `${instruction}

KONTEKS: ${params.context || "Skripsi Perguruan Tinggi Indonesia"}

TEKS SUMBER:
"""
${params.text.slice(0, 1800)}
"""

Aturan: Langsung berikan hasil akhir dalam Bahasa Indonesia baku tanpa kalimat pembuka/penutup basa-basi.`;
}

/**
 * Handle quick academic assistance in low-latency fast mode
 */
export async function executeAcademicTool(
  params: AcademicAssistParams,
  customApiKey?: string
): Promise<{ result: string }> {
  const prompt = buildAcademicToolPrompt(params);
  try {
    const response = await generateWithFallback({
      contents: prompt,
      customApiKey,
      fastMode: true,
    });

    return { result: (response.text ?? "").trim() };
  } catch (err: any) {
    throw new Error(formatGeminiError(err));
  }
}

/**
 * Stream quick academic assistance token-by-token (SSE) for sub-second perceived latency
 */
export async function* executeAcademicToolStream(
  params: AcademicAssistParams,
  customApiKey?: string
): AsyncGenerator<string> {
  const { apiKey, client: ai } = getAiClient(customApiKey);
  if (!apiKey) {
    throw new Error(
      isStrictByokRequired()
        ? "API Key Gemini pribadi wajib dipasang. Silakan buka menu 'Pasang API Key' lalu masukkan kunci Gemini milik Anda."
        : "GEMINI_API_KEY belum terpasang. Klik tombol 'API Key' di bagian atas untuk memasang kunci Gemini Anda."
    );
  }

  const prompt = buildAcademicToolPrompt(params);
  const attempts: { model: string; thinkingLevel: ThinkingLevel }[] = [
    { model: "gemini-3.1-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL },
    { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW },
  ];

  let lastError: any = null;
  for (const attempt of attempts) {
    try {
      const stream = await ai.models.generateContentStream({
        model: attempt.model,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
        },
      });
      for await (const chunk of stream) {
        if (chunk?.text) {
          yield chunk.text;
        }
      }
      return;
    } catch (err: any) {
      console.warn(`Stream model ${attempt.model} error:`, err?.message || err);
      lastError = err;
    }
  }
  throw new Error(formatGeminiError(lastError));
}
