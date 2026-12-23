export type LicenseTier =
  | "trial"
  | "reguler"
  | "vip"
  | "personal"
  | "duo"
  | "campus";

export interface LicensePlanSpec {
  tier: LicenseTier;
  name: string;
  badge: string;
  priceDisplay: string;
  priceAmount: number;
  durationDays: number | null;
  durationLabel: string;
  maxProjects: number;
  maxDevices: number;
  allowExport: boolean;
  keyPrefix: string;
  highlights: string[];
}

export const LICENSE_PLANS: Record<LicenseTier, LicensePlanSpec> = {
  trial: {
    tier: "trial",
    name: "Uji Coba",
    badge: "GRATIS",
    priceDisplay: "Gratis",
    priceAmount: 0,
    durationDays: 14,
    durationLabel: "2 Minggu (14 Hari)",
    maxProjects: 2,
    maxDevices: 999,
    allowExport: false,
    keyPrefix: "TRIAL",
    highlights: [
      "2 Judul Skripsi aktif · Sinkron Cloud",
      "Masa berlaku 2 minggu (14 hari)",
      "Login Gmail bebas PC/HP (1 sesi aktif)",
      "Tanpa Ekspor (.docx), Cetak PDF & Cadangan",
    ],
  },
  reguler: {
    tier: "reguler",
    name: "Reguler",
    badge: "POPULER",
    priceDisplay: "Rp 99.000",
    priceAmount: 99000,
    durationDays: 180,
    durationLabel: "6 Bulan (180 Hari)",
    maxProjects: 7,
    maxDevices: 999,
    allowExport: true,
    keyPrefix: "REG7",
    highlights: [
      "7 Judul Skripsi · Sinkron Cloud",
      "Masa berlaku 6 bulan penuh",
      "Login Gmail PC/HP (gantian 1 sesi)",
      "Bebas Ekspor .docx, Cetak PDF & Cadangan",
    ],
  },
  vip: {
    tier: "vip",
    name: "VIP",
    badge: "TERLENGKAP",
    priceDisplay: "Rp 199.000",
    priceAmount: 199000,
    durationDays: 365,
    durationLabel: "1 Tahun (365 Hari)",
    maxProjects: 20,
    maxDevices: 999,
    allowExport: true,
    keyPrefix: "VIP20",
    highlights: [
      "20 Judul Skripsi · Sinkron Cloud",
      "Masa berlaku 1 tahun penuh",
      "Login Gmail PC/HP (gantian 1 sesi)",
      "Bebas Ekspor .docx, Cetak PDF & Cadangan",
    ],
  },
  // Legacy tiers kept compatible for older issued keys
  personal: {
    tier: "personal",
    name: "Personal",
    badge: "REGULER",
    priceDisplay: "Rp 149.000",
    priceAmount: 149000,
    durationDays: null,
    durationLabel: "Lifetime",
    maxProjects: 5,
    maxDevices: 1,
    allowExport: true,
    keyPrefix: "PRO1",
    highlights: ["5 Judul Skripsi", "Semua fitur lengkap & Ekspor .docx"],
  },
  duo: {
    tier: "duo",
    name: "Duo",
    badge: "DUO",
    priceDisplay: "Rp 249.000",
    priceAmount: 249000,
    durationDays: null,
    durationLabel: "Lifetime",
    maxProjects: 8,
    maxDevices: 2,
    allowExport: true,
    keyPrefix: "DUO2",
    highlights: ["8 Judul Skripsi", "2 Perangkat & Semua fitur lengkap"],
  },
  campus: {
    tier: "campus",
    name: "Campus / Tim",
    badge: "TIM",
    priceDisplay: "Rp 479.000",
    priceAmount: 479000,
    durationDays: null,
    durationLabel: "Lifetime",
    maxProjects: 15,
    maxDevices: 5,
    allowExport: true,
    keyPrefix: "LAB5",
    highlights: ["15 Judul Skripsi", "5 Perangkat & Semua fitur lengkap"],
  },
};

export const SAAS_PUBLIC_PLANS: LicensePlanSpec[] = [
  LICENSE_PLANS.trial,
  LICENSE_PLANS.reguler,
  LICENSE_PLANS.vip,
];

export const ALL_VALID_TIERS: LicenseTier[] = [
  "trial",
  "reguler",
  "vip",
  "personal",
  "duo",
  "campus",
];

export function normalizeLicenseTier(raw?: string): LicenseTier {
  const val = String(raw || "").trim().toLowerCase();
  if ((ALL_VALID_TIERS as string[]).includes(val)) {
    return val as LicenseTier;
  }
  return "reguler";
}

export function getPlanDefaults(tier?: string): LicensePlanSpec {
  return LICENSE_PLANS[normalizeLicenseTier(tier)];
}
