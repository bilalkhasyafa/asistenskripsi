export type CoreChapterId = "bab1" | "bab2" | "bab3" | "bab4" | "bab5";

export const THESIS_MIN_TOTAL_WORDS = 9800;

export const BASE_CHAPTER_TARGETS: Record<
  CoreChapterId,
  { short: string; label: string; target: number; defaultSubTarget: number }
> = {
  bab1: { short: "I", label: "BAB I", target: 1600, defaultSubTarget: 500 },
  bab2: { short: "II", label: "BAB II", target: 2600, defaultSubTarget: 800 },
  bab3: { short: "III", label: "BAB III", target: 1900, defaultSubTarget: 500 },
  bab4: { short: "IV", label: "BAB IV", target: 3000, defaultSubTarget: 900 },
  bab5: { short: "V", label: "BAB V", target: 900, defaultSubTarget: 350 },
};

const SUBCHAPTER_BASE_WORDS: Record<string, number> = {
  "1.1": 750,
  "1.2": 300,
  "1.3": 180,
  "1.4": 180,
  "1.5": 220,
  "2.1": 1100,
  "2.2": 750,
  "2.3": 500,
  "2.4": 250,
  "3.1": 300,
  "3.2": 200,
  "3.3": 350,
  "3.4": 400,
  "3.5": 350,
  "3.6": 350,
  "4.1": 500,
  "4.2": 1100,
  "4.3": 1100,
  "4.4": 300,
  "5.1": 400,
  "5.2": 250,
  "5.3": 250,
};

export function getDegreeWordMultiplier(degree?: string): number {
  if (degree && degree.includes("S2")) return 1.4;
  return 1;
}

export function getChapterTargetWords(chapterId: string, degree?: string): number {
  const mult = getDegreeWordMultiplier(degree);
  if (chapterId === "abstrak") return 300;
  if (chapterId === "daftpustaka") return 400;
  const base = BASE_CHAPTER_TARGETS[chapterId as CoreChapterId]?.target;
  if (!base) return 1000;
  return Math.round((base * mult) / 50) * 50;
}

export function getSubChapterTargetWords(
  chapterId: string,
  subChapterTitle?: string,
  degree?: string
): number {
  const mult = getDegreeWordMultiplier(degree);
  const codeMatch = String(subChapterTitle || "").trim().match(/^(\d+\.\d+)/);
  if (codeMatch && SUBCHAPTER_BASE_WORDS[codeMatch[1]]) {
    return Math.round((SUBCHAPTER_BASE_WORDS[codeMatch[1]] * mult) / 50) * 50;
  }
  const base =
    BASE_CHAPTER_TARGETS[chapterId as CoreChapterId]?.defaultSubTarget || 550;
  return Math.round((base * mult) / 50) * 50;
}
