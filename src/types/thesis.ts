export type DegreeLevel = "D4 (Sarjana Terapan)" | "S1 (Sarjana)" | "S2 (Magister)";

export type ResearchMethod =
  | "Kuantitatif (Survei / Eksperimen / Regresi)"
  | "Kualitatif (Fenomenologi / Studi Kasus / Etnografi)"
  | "Research and Development (R&D / Borg & Gall / Waterfall)"
  | "Campuran (Mixed Methods / Exploratory / Explanatory)"
  | "Systematic Literature Review (SLR / PRISMA)";

export type CitationStyle = "APA 7th Edition" | "IEEE" | "Harvard" | "Chicago";

export interface SubChapter {
  id: string;
  code: string; // e.g. "1.1", "1.2", "2.1"
  title: string; // e.g. "Latar Belakang Masalah"
  content: string;
  wordCount: number;
  lastUpdated?: string;
}

export interface ChapterData {
  id: "cover" | "abstrak" | "bab1" | "bab2" | "bab3" | "bab4" | "bab5" | "daftpustaka" | "lampiran";
  number: number; // 0 for cover/abstrak, 1-5 for BAB
  title: string; // e.g. "BAB I PENDAHULUAN"
  shortTitle: string; // e.g. "BAB I"
  subtitle: string; // e.g. "Pendahuluan"
  description: string;
  content: string; // Combined or full markdown content
  subChapters: SubChapter[];
  status: "draft" | "in_progress" | "reviewed" | "completed";
  suggestedReferences?: string[];
  academicNotes?: string;
  lastReviewed?: string;
}

export interface ReferenceItem {
  id: string;
  authors: string;
  year: string;
  title: string;
  source: string; // Journal / Publisher / Conference
  doiOrUrl?: string;
  type: "journal" | "book" | "conference" | "website";
}

export interface ThesisProject {
  id: string;
  title: string;
  studentName: string;
  studentId: string; // NIM
  university: string;
  faculty: string;
  department: string; // Program Studi
  degree: DegreeLevel;
  methodology: ResearchMethod;
  academicYear: string;
  advisor1: string; // Dosen Pembimbing Utama
  advisor2: string; // Dosen Pembimbing Pendamping
  targetGraduationDate?: string;
  createdAt: string;
  updatedAt: string;
  citationStyle: CitationStyle;
  chapters: Record<string, ChapterData>;
  references: ReferenceItem[];
  abstractId: string; // Bahasa Indonesia
  abstractEn: string; // English
  keywordsId: string[];
  keywordsEn: string[];
  lastActiveChapterId?: string;
}

export interface TitleIdea {
  title: string;
  novelty: string;
  variables: string[];
  problemSummary: string;
  feasibility: string;
  suggestedMethod: string;
}

export interface DefenseQuestion {
  question: string;
  idealAnswerTip: string;
}

export interface ActionableRevision {
  section: string;
  feedback: string;
  suggestion: string;
}

export interface LecturerReview {
  overallScore: number;
  status: "Siap Sidang" | "Perlu Revisi Minor" | "Perlu Revisi Mayor";
  strengths: string[];
  criticalWeaknesses: string[];
  defenseQuestions: DefenseQuestion[];
  actionableRevisions: ActionableRevision[];
  reviewedAt: string;
}
