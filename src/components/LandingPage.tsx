import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  FileDown,
  FileQuestion,
  GraduationCap,
  LayoutList,
  ListTree,
  Loader2,
  Lock,
  Mail,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  Phone,
  PlayCircle,
  SearchX,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sun,
  Terminal,
  User,
  Wand2,
  X,
} from "lucide-react";
import { SAAS_PUBLIC_PLANS } from "../../shared/licensePlans.ts";
import { FACULTY_PROFILES } from "../data/facultyProfiles.ts";
import {
  ActiveLicenseInfo,
  getSaasCheckoutUrls,
} from "../utils/licenseStorage.ts";
import {
  CustomerOrderRecord,
  OrderPlanTier,
  submitLandingPageOrder,
} from "../services/firebaseOrderService.ts";
import {
  syncDynamicCanonicalSeo,
  trackInitiateCheckout,
  trackLandingViewContent,
  trackOrderLeadSubmitted,
  trackSelectPlan,
  trackStartFreeTrial,
} from "../utils/analyticsPixels.ts";
import galleryHijabLibraryImg from "../assets/images/gallery_hijab_library_1796827196038.jpg";
import galleryMaleCampusBagImg from "../assets/images/gallery_male_campus_bag_1796827195926.jpg";
import galleryHijabDiscussionImg from "../assets/images/gallery_hijab_discussion_1796827197976.jpg";
import galleryMaleStudyBagImg from "../assets/images/gallery_male_study_bag_1796827197528.jpg";

interface LandingPageProps {
  userEmail: string | null;
  userDisplayName: string | null;
  isSigningIn: boolean;
  activeLicense: ActiveLicenseInfo | null;
  isFullscreen: boolean;
  isDarkMode: boolean;
  onToggleFullscreen: () => void;
  onToggleDarkMode: () => void;
  onSignInGoogle: () => Promise<void>;
  onEnterWorkspace: () => void;
  onOpenLicenseInWorkspace: () => void;
  onOpenAdminTerminal?: () => void;
}

type MajorKey = "teknik" | "ekonomi" | "hukum" | "kesehatan" | "pendidikan";
type DemoTab = "outline" | "review" | "export";

interface MajorPreviewItem {
  label: string;
  facultyId: string;
  methodSummary: string;
  citationStyle: string;
  sampleQuestion: string;
  chapters: { bab: string; title: string; targetWords: string }[];
}

interface CampusGalleryItem {
  id: string;
  captionTitle: string;
  locationLabel: string;
  imageSrc: string;
  imageAlt: string;
  gridSpanClass: string;
  frameClass: string;
}

interface TestimonialItem {
  id: string;
  initials: string;
  name: string;
  program: string;
  outcome: string;
  quote: string;
}

const MAJOR_PREVIEWS: Record<MajorKey, MajorPreviewItem> = {
  teknik: {
    label: "Teknik & TI",
    facultyId: "fasilkom",
    methodSummary: "SDLC / Waterfall / Prototyping + Black-Box & SUS",
    citationStyle: FACULTY_PROFILES.fasilkom.standardCitation,
    sampleQuestion:
      FACULTY_PROFILES.fasilkom.examinerFocusPoints[0] ||
      "Mengapa memilih arsitektur dan metode pengujian tersebut?",
    chapters: [
      { bab: "BAB I", title: "Pendahuluan & Rumusan Masalah Sistem", targetWords: "1.600 kata" },
      { bab: "BAB II", title: "Tinjauan Pustaka & Arsitektur Teknologi", targetWords: "2.600 kata" },
      { bab: "BAB III", title: "Metodologi Perancangan & Pengujian (SDLC)", targetWords: "2.000 kata" },
      { bab: "BAB IV", title: "Implementasi, Pengujian & Evaluasi SUS", targetWords: "2.800 kata" },
      { bab: "BAB V", title: "Kesimpulan & Saran Pengembangan", targetWords: "800 kata" },
    ],
  },
  ekonomi: {
    label: "Ekonomi & Bisnis",
    facultyId: "feb",
    methodSummary: "Kuantitatif Survei / SEM-PLS / Uji Asumsi Klasik",
    citationStyle: FACULTY_PROFILES.feb.standardCitation,
    sampleQuestion:
      FACULTY_PROFILES.feb.examinerFocusPoints[0] ||
      "Apa dasar logika teoritis di BAB II untuk menghubungkan variabel X ke Y?",
    chapters: [
      { bab: "BAB I", title: "Latar Belakang Fenomena Bisnis & Gap Riset", targetWords: "1.600 kata" },
      { bab: "BAB II", title: "Landasan Teori, Kerangka Pemikiran & Hipotesis", targetWords: "2.600 kata" },
      { bab: "BAB III", title: "Metodologi Kuantitatif & Definisi Operasional", targetWords: "2.000 kata" },
      { bab: "BAB IV", title: "Uji Statistik Deskriptif, Hipotesis & Implikasi", targetWords: "2.800 kata" },
      { bab: "BAB V", title: "Kesimpulan & Rekomendasi Manajerial", targetWords: "800 kata" },
    ],
  },
  hukum: {
    label: "Hukum",
    facultyId: "hukum",
    methodSummary: "Yuridis Normatif / Empiris + Pendekatan Perundang-undangan",
    citationStyle: "Chicago",
    sampleQuestion:
      "Bagaimana sinkronisasi norma hukum positif terhadap putusan hakim yang dikaji?",
    chapters: [
      { bab: "BAB I", title: "Latar Belakang Yuridis & Isu Hukum", targetWords: "1.600 kata" },
      { bab: "BAB II", title: "Tinjauan Asas, Teori & Peraturan Perundang-undangan", targetWords: "2.600 kata" },
      { bab: "BAB III", title: "Metode Penelitian Hukum Normatif / Empiris", targetWords: "2.000 kata" },
      { bab: "BAB IV", title: "Analisis Kasus & Pertimbangan Putusan", targetWords: "2.800 kata" },
      { bab: "BAB V", title: "Penutup: Kesimpulan & Saran Legislasi", targetWords: "800 kata" },
    ],
  },
  kesehatan: {
    label: "Kesehatan",
    facultyId: "fkes",
    methodSummary: "Cross-Sectional / Case-Control + Analisis Univariat-Bivariat",
    citationStyle: "APA 7th Edition",
    sampleQuestion:
      "Bagaimana perhitungan besar sampel, kriteria inklusi-eksklusi, dan kelaikan etik?",
    chapters: [
      { bab: "BAB I", title: "Latar Belakang Epidemiologi & Tujuan Riset", targetWords: "1.600 kata" },
      { bab: "BAB II", title: "Tinjauan Pustaka Klinis & Kerangka Konsep", targetWords: "2.600 kata" },
      { bab: "BAB III", title: "Desain Studi, Populasi Sampel & Uji Etik", targetWords: "2.000 kata" },
      { bab: "BAB IV", title: "Analisis Univariat, Bivariat & Pembahasan", targetWords: "2.800 kata" },
      { bab: "BAB V", title: "Kesimpulan & Implikasi Kesehatan Masyarakat", targetWords: "800 kata" },
    ],
  },
  pendidikan: {
    label: "Pendidikan",
    facultyId: "fkip",
    methodSummary: "Kuasi-Eksperimen / PTK / R&D ADDIE + Uji N-Gain",
    citationStyle: FACULTY_PROFILES.fkip.standardCitation,
    sampleQuestion:
      "Bagaimana validitas instrumen tes dan pengukuran efektivitas N-Gain pada kelas kontrol?",
    chapters: [
      { bab: "BAB I", title: "Latar Belakang Masalah Pembelajaran & Tujuan", targetWords: "1.600 kata" },
      { bab: "BAB II", title: "Kajian Teori Pedagogik & Penelitian Relevan", targetWords: "2.600 kata" },
      { bab: "BAB III", title: "Rancangan PTK / Kuasi-Eksperimen / ADDIE", targetWords: "2.000 kata" },
      { bab: "BAB IV", title: "Hasil Uji Validitas, Kepraktisan & Efektivitas", targetWords: "2.800 kata" },
      { bab: "BAB V", title: "Kesimpulan & Implikasi Pembelajaran", targetWords: "800 kata" },
    ],
  },
};

const CAMPUS_GALLERY_ITEMS: CampusGalleryItem[] = [
  {
    id: "galeri-perpustakaan-hijab",
    captionTitle: "Menyusun Bab demi Bab dengan Tenang",
    locationLabel: "Perpustakaan Pusat · Rumpun Ekonomi & Manajemen",
    imageSrc: galleryHijabLibraryImg,
    imageAlt:
      "Mahasiswi berhijab usia kuliah sedang menulis naskah skripsi di meja kayu perpustakaan kampus dengan laptop dan buku metodologi penelitian",
    gridSpanClass: "md:col-span-7",
    frameClass: "aspect-[4/3] md:aspect-auto md:h-[400px] lg:h-[440px] object-cover object-center",
  },
  {
    id: "galeri-telaah-jendela-hijab",
    captionTitle: "Menelaah Kaidah Pustaka & Metodologi",
    locationLabel: "Ruang Baca Fakultas · Tinjauan Naskah",
    imageSrc: galleryHijabDiscussionImg,
    imageAlt:
      "Mahasiswi berhijab usia kuliah duduk di dekat jendela tinggi perpustakaan sambil memeriksa draf cetak skripsi",
    gridSpanClass: "md:col-span-5",
    frameClass: "aspect-[3/4] md:aspect-auto md:h-[400px] lg:h-[440px] object-cover object-[center_22%]",
  },
  {
    id: "galeri-teras-tas-mahasiswa",
    captionTitle: "Revisi Mandiri di Sela Jadwal Kampus",
    locationLabel: "Teras Belajar Kampus · Sinkronisasi Laptop & Cloud",
    imageSrc: galleryMaleStudyBagImg,
    imageAlt:
      "Mahasiswa laki-laki usia kuliah dengan tas ransel dan tas selempang kuliah sedang meninjau grafik dan catatan skripsi di teras kampus",
    gridSpanClass: "md:col-span-5",
    frameClass: "aspect-[3/4] md:aspect-auto md:h-[400px] lg:h-[440px] object-cover object-[center_35%]",
  },
  {
    id: "galeri-koridor-tas-skripsi",
    captionTitle: "Melangkah Siap Menuju Meja Bimbingan",
    locationLabel: "Koridor Akademik · Naskah Terjilid A4 4-4-3-3",
    imageSrc: galleryMaleCampusBagImg,
    imageAlt:
      "Mahasiswa laki-laki usia kuliah memakai tas ransel kuliah sambil membawa bundel draf skripsi di selasar kampus",
    gridSpanClass: "md:col-span-7",
    frameClass: "aspect-[4/3] md:aspect-auto md:h-[400px] lg:h-[440px] object-cover object-[center_22%]",
  },
];

const TESTIMONIAL_ITEMS: TestimonialItem[] = [
  {
    id: "testi-rina",
    initials: "RL",
    name: "Rina Lestari",
    program: "S1 Manajemen · Fakultas Ekonomi & Bisnis",
    outcome: "Seminar Proposal Disetujui",
    quote:
      "Struktur BAB I sampai BAB III langsung terpetakan mengikuti kaidah kuantitatif FEB. Catatan reviu pembimbing AI membantu saya memperbaiki keterkaitan variabel sebelum maju seminar.",
  },
  {
    id: "testi-dimas",
    initials: "DP",
    name: "Dimas Pratama",
    program: "S1 Teknik Informatika · Fakultas Ilmu Komputer",
    outcome: "Siap Sidang & Ekspor .docx Baku",
    quote:
      "Latihan pertanyaan dewan penguji sangat membantu persiapan mental saat sidang. Ditambah lagi hasil ekspor Microsoft Word sudah rapi dengan kertas A4 dan margin 4-4-3-3 cm.",
  },
  {
    id: "testi-salsabila",
    initials: "SP",
    name: "Salsabila Putri",
    program: "S1 Kesehatan Masyarakat · Fakultas Kesehatan",
    outcome: "Revisi Terarah via Cloud",
    quote:
      "Sangat terbantu saat harus melanjutkan revisi di selasar kampus lewat ponsel sepulang bimbingan, karena seluruh perubahan naskah langsung tersinkronisasi aman ke akun Gmail.",
  },
];

const FAQS = [
  {
    q: "Apakah Asisten Skripsi termasuk joki skripsi?",
    a: "Bukan. Asisten Skripsi adalah ruang bimbingan dan penulisan akademik yang mendampingi mahasiswa merumuskan judul, menyusun kerangka & draf BAB I–V sesuai kaidah fakultas, meninjau kesiapan bab, serta melatih simulasi jawaban sidang. Kendali penuh dan pemahaman riset tetap berada di tangan Anda.",
  },
  {
    q: "Bagaimana format dokumen hasil ekspornya?",
    a: "Naskah yang Anda susun dapat diekspor langsung ke Microsoft Word (.docx) atau dicetak ke PDF dengan standar baku akademik Indonesia: kertas A4, Times New Roman 12pt, spasi 1,5, dan margin 4-4-3-3 cm.",
  },
  {
    q: "Bisa dipakai di HP dan berganti perangkat laptop?",
    a: "Bisa. Seluruh naskah skripsi otomatis tersinkronisasi ke Cloud Firestore melalui akun Gmail. Anda dapat menulis di laptop lalu melanjutkan revisi lewat ponsel dengan akun Gmail yang sama (bergantian 1 sesi aktif).",
  },
  {
    q: "Apa beda paket Uji Coba Gratis dengan Reguler & VIP?",
    a: "Saat pertama kali masuk dengan Gmail, Uji Coba Gratis (2 Judul Skripsi, berlaku 2 minggu) otomatis aktif agar Anda dapat merasakan alat bantu penulisan & bimbingan AI. Paket Reguler (Rp 99.000) dan VIP (Rp 199.000) membuka ekspor Word (.docx), cetak PDF, cadangan file, kuota hingga 7 atau 20 judul, serta masa aktif 6 bulan atau 1 tahun.",
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  userEmail,
  userDisplayName,
  isSigningIn,
  activeLicense,
  isFullscreen,
  isDarkMode,
  onToggleFullscreen,
  onToggleDarkMode,
  onSignInGoogle,
  onEnterWorkspace,
  onOpenLicenseInWorkspace,
  onOpenAdminTerminal,
}) => {
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [activeDemoTab, setActiveDemoTab] = useState<DemoTab>("outline");
  const [selectedMajor, setSelectedMajor] = useState<MajorKey>("teknik");
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [logoError, setLogoError] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Order Form State (#pesan -> saved to Firestore /orders)
  const [orderPlanTier, setOrderPlanTier] = useState<OrderPlanTier>("reguler");
  const [orderName, setOrderName] = useState("");
  const [orderEmail, setOrderEmail] = useState("");
  const [orderPhone, setOrderPhone] = useState("");
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<CustomerOrderRecord | null>(null);
  const [copiedOrderText, setCopiedOrderText] = useState(false);

  const { regulerUrl, vipUrl, whatsappUrl } = getSaasCheckoutUrls();
  const currentMajor = MAJOR_PREVIEWS[selectedMajor];
  const selectedOrderPlan =
    SAAS_PUBLIC_PLANS.find((p) => p.tier === orderPlanTier) || SAAS_PUBLIC_PLANS[1];

  useEffect(() => {
    if (userDisplayName && !orderName) {
      setOrderName(userDisplayName);
    }
    if (userEmail && !orderEmail) {
      setOrderEmail(userEmail);
    }
  }, [userDisplayName, userEmail]);

  // Lock body scroll when full-screen mobile/tablet drawer is open
  useEffect(() => {
    document.body.style.overflow = isMobileDrawerOpen ? "hidden" : "";
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isMobileDrawerOpen) {
        setIsMobileDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleEsc);
    };
  }, [isMobileDrawerOpen]);

  useEffect(() => {
    syncDynamicCanonicalSeo();
    trackLandingViewContent();
  }, []);

  const handlePrimaryAuthOrEnter = async () => {
    if (userEmail) {
      onEnterWorkspace();
      return;
    }
    trackStartFreeTrial();
    await onSignInGoogle();
  };

  const scrollToSection = (id: string) => {
    setIsMobileDrawerOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleSelectPlanForOrder = (tier: OrderPlanTier) => {
    trackSelectPlan(tier, tier === "vip" ? 199000 : 99000);
    setOrderPlanTier(tier);
    setSubmittedOrder(null);
    setOrderError(null);
    scrollToSection("pesan");
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingOrder) return;
    setIsSubmittingOrder(true);
    setOrderError(null);
    try {
      const created = await submitLandingPageOrder({
        customerName: orderName,
        customerEmail: orderEmail,
        customerPhone: orderPhone,
        planTier: orderPlanTier,
      });
      setSubmittedOrder(created);
      trackOrderLeadSubmitted({
        orderId: created.orderId,
        planTier: created.planTier,
        planName: created.planName,
        amount: created.amount,
      });
    } catch (err: any) {
      let msg = err?.message || "Gagal menyimpan pesanan. Periksa koneksi Anda lalu coba lagi.";
      if (typeof msg === "string" && msg.startsWith("{")) {
        try {
          const parsed = JSON.parse(msg);
          if (parsed?.error) msg = parsed.error;
        } catch {
          // keep original message
        }
      }
      setOrderError(msg);
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const buildOrderConfirmationText = (order: CustomerOrderRecord): string =>
    [
      `Halo Admin Asisten Skripsi, saya sudah mengisi formulir pemesanan:`,
      `- Kode Order: ${order.orderId}`,
      `- Paket: ${order.planName} (Rp ${order.amount.toLocaleString("id-ID")})`,
      `- Nama: ${order.customerName}`,
      `- Email Gmail: ${order.customerEmail}`,
      `- No. WhatsApp: ${order.customerPhone}`,
    ].join("\n");

  const getCustomWhatsappLink = (order: CustomerOrderRecord): string => {
    if (!whatsappUrl) return "";
    const base = whatsappUrl.split("?")[0];
    return `${base}?text=${encodeURIComponent(buildOrderConfirmationText(order))}`;
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#FAF8F5] dark:bg-[#090B10] text-stone-900 dark:text-stone-100 font-sans antialiased overflow-x-clip transition-colors duration-150">
      {/* ==================== 1. SINGLE STICKY LUXE TOP BAR (3-Zone Contract) ==================== */}
      <header className="sticky top-0 z-40 w-full bg-[#FAF8F5]/90 dark:bg-[#090B10]/90 backdrop-blur-md border-b border-stone-200/80 dark:border-stone-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4 lg:gap-8 h-16">
            {/* Zone 1: Clean Single-Line Wordmark */}
            <a
              href="#hero-section"
              className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
            >
              {!logoError ? (
                <img
                  src="/logo-header.webp"
                  alt="Logo Asisten Skripsi"
                  width={34}
                  height={34}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="w-8 h-8 rounded-lg object-cover shrink-0 border border-[#B48A3E]/40 bg-[#0D1017]"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-[#121620] text-[#D4AF63] flex items-center justify-center shrink-0">
                  <GraduationCap className="w-4 h-4" />
                </div>
              )}
              <span className="font-editorial text-xl sm:text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-50">
                Asisten Skripsi
              </span>
            </a>

            {/* Zone 2: Concise 1-Word Nav Links (Desktop lg+) */}
            <nav
              aria-label="Navigasi Utama"
              className="hidden lg:flex items-center gap-7 text-sm font-medium text-stone-600 dark:text-stone-300"
            >
              <a
                href="#attention-cerita"
                className="hover:text-stone-950 dark:hover:text-[#D4AF63] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Cerita
              </a>
              <a
                href="#galeri-pejuang"
                className="hover:text-stone-950 dark:hover:text-[#D4AF63] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Galeri
              </a>
              <a
                href="#fitur-keunggulan"
                className="hover:text-stone-950 dark:hover:text-[#D4AF63] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Fitur
              </a>
              <a
                href="#harga"
                className="hover:text-stone-950 dark:hover:text-[#D4AF63] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Paket
              </a>
              <a
                href="#pesan"
                className="hover:text-stone-950 dark:hover:text-[#D4AF63] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Pesan
              </a>
            </nav>

            {/* Zone 3: Controls & Single Primary Action (Desktop lg+) */}
            <div className="hidden lg:flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onToggleDarkMode}
                title={isDarkMode ? "Mode Terang" : "Mode Gelap"}
                aria-label={isDarkMode ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
                className="p-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#121620] text-stone-700 dark:text-stone-200 hover:border-[#B48A3E]/50 transition-colors"
              >
                {isDarkMode ? (
                  <Sun className="w-4 h-4 text-[#D4AF63]" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={onToggleFullscreen}
                title={isFullscreen ? "Keluar Layar Penuh" : "Mode Layar Penuh"}
                aria-label="Mode Layar Penuh"
                className="p-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#121620] text-stone-700 dark:text-stone-200 hover:border-[#B48A3E]/50 transition-colors"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4 text-[#B48A3E]" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => void handlePrimaryAuthOrEnter()}
                disabled={isSigningIn}
                className="px-4 py-2 rounded-lg bg-[#121620] dark:bg-[#B48A3E] hover:bg-[#1E2433] dark:hover:bg-[#C69948] text-stone-50 dark:text-stone-950 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 disabled:opacity-60"
              >
                {isSigningIn ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>{userEmail ? "Buka Workspace" : "Mulai Gratis"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Mobile & Tablet Controls (< lg, >= 44px touch targets) */}
            <div className="flex lg:hidden items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label="Ubah Tema"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#121620] text-stone-700 dark:text-stone-200"
              >
                {isDarkMode ? (
                  <Sun className="w-5 h-5 text-[#D4AF63]" />
                ) : (
                  <Moon className="w-5 h-5" />
                )}
              </button>
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-label="Mode Layar Penuh"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#121620] text-stone-700 dark:text-stone-200"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-5 h-5 text-[#B48A3E]" />
                ) : (
                  <Maximize2 className="w-5 h-5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(true)}
                aria-label="Buka Menu Navigasi"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg bg-[#121620] dark:bg-[#B48A3E] text-white dark:text-stone-950"
              >
                <Menu className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ==================== MOBILE & TABLET DRAWER ==================== */}
      {isMobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu Navigasi"
          className="fixed inset-0 z-50 bg-[#090B10]/98 backdrop-blur-xl text-stone-100 flex flex-col justify-between p-6 lg:hidden"
        >
          <div className="flex items-center justify-between border-b border-stone-800 pb-4">
            <span className="font-editorial text-2xl font-bold tracking-tight text-white">
              Asisten Skripsi
            </span>
            <button
              type="button"
              onClick={() => setIsMobileDrawerOpen(false)}
              aria-label="Tutup Menu"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg bg-stone-900 border border-stone-800 text-stone-200 hover:text-white"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <nav className="flex flex-col gap-1 my-auto py-6">
            {[
              { id: "attention-cerita", label: "Realita & Cerita Skripsi" },
              { id: "galeri-pejuang", label: "Galeri Pejuang Wisuda" },
              { id: "fitur-keunggulan", label: "Keunggulan & Cara Kerja" },
              { id: "harga", label: "Paket Langganan Resmi" },
              { id: "pesan", label: "Formulir Pemesanan" },
              { id: "faq", label: "Tanya Jawab (FAQ)" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="text-left text-lg font-medium py-3.5 px-4 rounded-xl hover:bg-stone-900 transition-colors flex items-center justify-between"
              >
                <span>{item.label}</span>
                <ChevronRight className="w-5 h-5 text-[#D4AF63]" />
              </button>
            ))}
          </nav>

          <div className="space-y-3 border-t border-stone-800 pt-5 safe-pb">
            <button
              type="button"
              onClick={() => {
                setIsMobileDrawerOpen(false);
                void handlePrimaryAuthOrEnter();
              }}
              disabled={isSigningIn}
              className="w-full py-3.5 px-5 rounded-xl bg-[#B48A3E] hover:bg-[#C69948] text-stone-950 font-bold text-base transition-colors"
            >
              {userEmail ? "Buka Workspace Skripsi" : "Mulai Gratis via Gmail"}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMobileDrawerOpen(false);
                onEnterWorkspace();
              }}
              className="w-full py-3.5 px-5 rounded-xl bg-stone-900 border border-stone-800 hover:bg-stone-800 text-stone-200 font-semibold text-sm transition-colors"
            >
              Lihat Contoh Editor Naskah
            </button>
          </div>
        </div>
      )}

      <main>
        {/* ==================== A (ATTENTION): LUXURY EDITORIAL HERO ==================== */}
        <section
          id="hero-section"
          className="relative min-h-[calc(100dvh-4rem)] flex items-center py-12 lg:py-16 bg-[#FAF8F5] dark:bg-[#090B10] border-b border-stone-200/80 dark:border-stone-800/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
            <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Left Column: Heartfelt AIDA Attention Copywriting */}
              <div className="lg:col-span-6 text-center lg:text-left min-w-0">
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 text-xs sm:text-sm font-medium text-[#8C6825] dark:text-[#D4AF63] mb-5">
                  <span>Pendamping Akademik AI</span>
                  <span aria-hidden="true">·</span>
                  <span>Standar BAB I–V Indonesia</span>
                  <span aria-hidden="true">·</span>
                  <span>Sinkron Cloud</span>
                </div>

                <h1 className="font-editorial text-[clamp(2.35rem,4.3vw,3.9rem)] font-semibold text-stone-950 dark:text-stone-50 tracking-tight leading-[1.08] mb-6 text-balance">
                  Pukul Dua Dini Hari, Kursor Masih Berkedip—{" "}
                  <span className="italic font-semibold text-[#966F29] dark:text-[#D4AF63]">
                    Sementara Doa Orang Tua Menunggu Kabar Wisuda.
                  </span>
                </h1>

                <p className="text-base sm:text-lg text-stone-600 dark:text-stone-300 leading-relaxed mb-8 max-w-2xl mx-auto lg:mx-0">
                  Skripsi bukan sekadar tugas akhir, melainkan janji yang ingin segera kamu lunasi. Bukan joki dan bukan teks AI yang asal mengarang—Asisten Skripsi membimbingmu dari perumusan judul, menyusun naskah BAB I–V sesuai rumpun fakultas, hingga latihan sidang dan ekspor Word (.docx) margin 4-4-3-3 cm.
                </p>

                {/* Primary & Secondary Actions */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-center lg:justify-start gap-3.5">
                  <button
                    type="button"
                    onClick={() => void handlePrimaryAuthOrEnter()}
                    disabled={isSigningIn}
                    className="w-full sm:w-auto px-7 py-4 rounded-xl bg-[#B48A3E] hover:bg-[#9E7730] text-white dark:text-stone-950 font-bold text-sm sm:text-base transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60 whitespace-nowrap"
                  >
                    {isSigningIn ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Sparkles className="w-4 h-4 shrink-0" />
                    )}
                    <span className="truncate">
                      {userEmail
                        ? `Masuk Workspace (${userDisplayName || userEmail.split("@")[0]})`
                        : "Mulai Gratis via Gmail (14 Hari)"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onEnterWorkspace}
                    className="w-full sm:w-auto px-6 py-4 rounded-xl bg-white dark:bg-[#121620] hover:bg-stone-100 dark:hover:bg-[#1A202E] text-stone-900 dark:text-stone-100 font-semibold text-sm sm:text-base border border-stone-300 dark:border-stone-700 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <PlayCircle className="w-4 h-4 text-[#966F29] dark:text-[#D4AF63] shrink-0" />
                    <span>Buka Demo Workspace</span>
                  </button>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-center lg:justify-start gap-x-3 gap-y-1 text-xs sm:text-sm text-stone-500 dark:text-stone-400">
                  <span>Gratis 2 Judul Skripsi</span>
                  <span aria-hidden="true">·</span>
                  <span>Bisa Lanjut dari Laptop &amp; HP</span>
                  <span aria-hidden="true">·</span>
                  <span>Naskah Aman di Cloud Firestore</span>
                </div>
              </div>

              {/* Right Column: Luxury Obsidian Interactive Product Preview */}
              <div id="demo-interaktif" className="lg:col-span-6 scroll-mt-24 w-full min-w-0">
                <div className="relative rounded-2xl bg-[#11141C] p-3 sm:p-4 border border-stone-800 shadow-2xl w-full">
                  {/* Quiet Obsidian Top Chrome (No decorative status dots) */}
                  <div className="flex items-center justify-between px-2 pb-3 border-b border-stone-800 mb-3">
                    <span className="text-xs font-medium text-stone-300 tracking-wide">
                      Ruang Kerja Akademik · asistenskripsi.com
                    </span>
                    <span className="text-[11px] font-mono text-[#D4AF63] tabular-nums">
                      BAB I–V · A4
                    </span>
                  </div>

                  {/* 3 Interactive Preview Tabs */}
                  <div className="grid grid-cols-3 gap-1.5 bg-[#090B10] p-1 rounded-xl border border-stone-800/80 mb-3">
                    <button
                      type="button"
                      onClick={() => setActiveDemoTab("outline")}
                      className={`py-2.5 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        activeDemoTab === "outline"
                          ? "bg-[#1C2230] text-[#D4AF63] border border-[#B48A3E]/30"
                          : "text-stone-400 hover:text-stone-200"
                      }`}
                    >
                      <ListTree className="w-3.5 h-3.5 hidden sm:inline shrink-0" />
                      <span className="truncate">Outline Bab 1–5</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveDemoTab("review")}
                      className={`py-2.5 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        activeDemoTab === "review"
                          ? "bg-[#1C2230] text-[#D4AF63] border border-[#B48A3E]/30"
                          : "text-stone-400 hover:text-stone-200"
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 hidden sm:inline shrink-0" />
                      <span className="truncate">Reviu &amp; Sidang</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveDemoTab("export")}
                      className={`py-2.5 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        activeDemoTab === "export"
                          ? "bg-[#1C2230] text-[#D4AF63] border border-[#B48A3E]/30"
                          : "text-stone-400 hover:text-stone-200"
                      }`}
                    >
                      <FileDown className="w-3.5 h-3.5 hidden sm:inline shrink-0" />
                      <span className="truncate">Deep Mode &amp; A4</span>
                    </button>
                  </div>

                  {/* Interactive Workspace Content Area */}
                  <div className="bg-[#FAF8F5] dark:bg-[#090B10] rounded-xl p-4 sm:p-5 min-h-[350px] flex flex-col justify-between text-left border border-stone-200/80 dark:border-stone-800">
                    {activeDemoTab === "outline" && (
                      <div>
                        <div className="pb-3 mb-3 border-b border-stone-200/80 dark:border-stone-800">
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <span className="text-xs font-semibold text-stone-600 dark:text-stone-400">
                              Pilih Rumpun Fakultas
                            </span>
                            <span className="text-xs font-medium text-[#8C6825] dark:text-[#D4AF63] tabular-nums">
                              Sitasi: {currentMajor.citationStyle}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(Object.keys(MAJOR_PREVIEWS) as MajorKey[]).map((key) => {
                              const active = selectedMajor === key;
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => setSelectedMajor(key)}
                                  className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                                    active
                                      ? "bg-[#121620] dark:bg-[#B48A3E] text-white dark:text-stone-950"
                                      : "bg-stone-200/70 dark:bg-[#141822] text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-800"
                                  }`}
                                >
                                  {MAJOR_PREVIEWS[key].label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="text-xs text-stone-500 dark:text-stone-400 mb-3 truncate">
                          Metodologi · {currentMajor.methodSummary}
                        </div>

                        <div className="space-y-2">
                          {currentMajor.chapters.map((item) => (
                            <div
                              key={item.bab}
                              className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-white dark:bg-[#121620] border border-stone-200/70 dark:border-stone-800"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="shrink-0 text-[11px] font-mono font-bold text-[#8C6825] dark:text-[#D4AF63] tabular-nums">
                                  {item.bab}
                                </span>
                                <span className="text-xs font-medium text-stone-900 dark:text-stone-100 truncate">
                                  {item.title}
                                </span>
                              </div>
                              <span className="shrink-0 text-[11px] font-mono text-stone-500 dark:text-stone-400 tabular-nums">
                                {item.targetWords}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeDemoTab === "review" && (
                      <div className="space-y-3.5">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-stone-200/80 dark:border-stone-800">
                          <span className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                            Simulasi Reviu Pembimbing · {currentMajor.label}
                          </span>
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            Siap Bimbingan
                          </span>
                        </div>

                        <div className="p-4 rounded-xl bg-white dark:bg-[#121620] border border-stone-200/80 dark:border-stone-800 space-y-1.5">
                          <div className="text-xs font-semibold text-[#8C6825] dark:text-[#D4AF63]">
                            Catatan Evaluasi Metodologi
                          </div>
                          <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                            Rumusan masalah pada BAB I telah selaras dengan rancangan{" "}
                            <span className="font-semibold">{currentMajor.methodSummary}</span>.
                            Pastikan definisi operasional dan sitasi {currentMajor.citationStyle} konsisten hingga BAB III.
                          </p>
                        </div>

                        <div className="p-4 rounded-xl bg-[#F4EFE4] dark:bg-[#171512] border border-[#D4AF63]/35 space-y-1.5">
                          <div className="text-xs font-semibold text-[#8C6825] dark:text-[#D4AF63]">
                            Latihan Pertanyaan Dewan Penguji
                          </div>
                          <p className="text-xs font-medium text-stone-900 dark:text-stone-100 leading-relaxed italic">
                            &ldquo;{currentMajor.sampleQuestion}&rdquo;
                          </p>
                        </div>
                      </div>
                    )}

                    {activeDemoTab === "export" && (
                      <div className="space-y-3.5">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-stone-200/80 dark:border-stone-800">
                          <span className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                            Deep Mode &amp; Tata Letak Baku A4
                          </span>
                          <span className="text-xs font-mono font-semibold text-[#8C6825] dark:text-[#D4AF63] tabular-nums">
                            ≥ 9.800 Kata
                          </span>
                        </div>

                        <div className="p-4 rounded-xl bg-white dark:bg-[#121620] border border-stone-200/80 dark:border-stone-800 space-y-3">
                          <div className="flex items-center justify-between text-xs font-semibold text-stone-800 dark:text-stone-100">
                            <span>Akumulasi Target BAB I–V</span>
                            <span className="font-mono text-[#8C6825] dark:text-[#D4AF63] tabular-nums">
                              9.800 / 10.000 kata
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#B48A3E]"
                              style={{ width: "98%" }}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-stone-600 dark:text-stone-300">
                            <div>Tipografi · Times New Roman 12pt</div>
                            <div>Spasi · 1,5 Baris · Kertas A4</div>
                            <div>Margin · 4-4-3-3 cm Baku</div>
                            <div>Ekspor · Word (.docx) &amp; PDF</div>
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-white dark:bg-[#121620] border border-stone-200/80 dark:border-stone-800 text-xs text-stone-600 dark:text-stone-300">
                          Sinkronisasi Cloud Firestore berjalan otomatis pada setiap sesi akun Gmail di laptop maupun ponsel.
                        </div>
                      </div>
                    )}

                    <div className="mt-4 pt-3 border-t border-stone-200/80 dark:border-stone-800 flex items-center justify-between gap-2">
                      <span className="text-xs text-stone-500 dark:text-stone-400">
                        Ingin mencoba editor secara langsung?
                      </span>
                      <button
                        type="button"
                        onClick={onEnterWorkspace}
                        className="text-xs font-semibold text-[#8C6825] dark:text-[#D4AF63] hover:underline flex items-center gap-1 whitespace-nowrap"
                      >
                        <span>Buka Workspace Editor</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 2. QUIET OBSIDIAN METRIC STRIP ==================== */}
        <section className="bg-[#0D1017] text-stone-100 py-10 border-b border-stone-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 text-center divide-y sm:divide-y-0 sm:divide-x divide-stone-800">
              <div className="pt-2 sm:pt-0">
                <p className="font-editorial text-4xl sm:text-5xl font-semibold text-[#D4AF63] tabular-nums">
                  9.800+ Kata
                </p>
                <p className="text-xs sm:text-sm text-stone-300 mt-1.5">
                  Kedalaman Naskah Utuh BAB I–V (Deep Mode)
                </p>
              </div>
              <div className="pt-6 sm:pt-0">
                <p className="font-editorial text-4xl sm:text-5xl font-semibold text-stone-50 tabular-nums">
                  6 Rumpun
                </p>
                <p className="text-xs sm:text-sm text-stone-300 mt-1.5">
                  Profil Fakultas (TI, FEB, Hukum, Kesehatan, FKIP, Saintek)
                </p>
              </div>
              <div className="pt-6 sm:pt-0">
                <p className="font-editorial text-4xl sm:text-5xl font-semibold text-[#D4AF63] tabular-nums">
                  A4 · 4-4-3-3
                </p>
                <p className="text-xs sm:text-sm text-stone-300 mt-1.5">
                  Ekspor Microsoft Word (.docx) &amp; Pratinjau PDF Siap Sidang
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== I (INTEREST — EMPATHY): REALITA PEJUANG SKRIPSI ==================== */}
        <section
          id="attention-cerita"
          className="py-16 sm:py-24 bg-white dark:bg-[#0C0F16] scroll-mt-20 border-b border-stone-200/80 dark:border-stone-800/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl mx-auto text-center mb-14">
              <p className="text-xs font-semibold tracking-widest uppercase text-[#966F29] dark:text-[#D4AF63]">
                Mengapa Banyak Mahasiswa Terhenti di Tengah Jalan
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-semibold text-stone-950 dark:text-stone-50 mt-3 leading-[1.12] text-balance">
                Bukan Karena Kamu Kurang Mampu—Kamu Hanya Terlalu Lama Berjuang Sendirian.
              </h2>
              <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400 mt-4 leading-relaxed">
                Menjelang semester akhir, rasa lelah sering datang bukan dari kurangnya niat, melainkan karena tidak ada tempat bertanya saat buntu di tengah malam.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-12">
              <div className="p-6 rounded-2xl bg-[#FAF8F5] dark:bg-[#11151F] border border-stone-200/80 dark:border-stone-800">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono text-xs font-semibold text-[#966F29] dark:text-[#D4AF63] tabular-nums">
                    01
                  </span>
                  <FileQuestion className="w-5 h-5 text-stone-500 dark:text-stone-400" />
                </div>
                <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 mb-2">
                  Sunyi di Depan Layar Kosong
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Berjam-jam menatap halaman judul, sementara paragraf pertama latar belakang tak kunjung menyentuh masalah penelitian.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-[#FAF8F5] dark:bg-[#11151F] border border-stone-200/80 dark:border-stone-800">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono text-xs font-semibold text-[#966F29] dark:text-[#D4AF63] tabular-nums">
                    02
                  </span>
                  <SearchX className="w-5 h-5 text-stone-500 dark:text-stone-400" />
                </div>
                <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 mb-2">
                  Alur Teori &amp; Metode Terputus
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Sulit memastikan rumusan masalah di BAB I benar-benar sinkron dengan teori BAB II dan metode analisis BAB III.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-[#FAF8F5] dark:bg-[#11151F] border border-stone-200/80 dark:border-stone-800">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono text-xs font-semibold text-[#966F29] dark:text-[#D4AF63] tabular-nums">
                    03
                  </span>
                  <Clock className="w-5 h-5 text-stone-500 dark:text-stone-400" />
                </div>
                <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 mb-2">
                  Antrean Bimbingan Panjang
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Menunggu jadwal bimbingan berpekan-pekan hanya untuk menerima catatan revisi teknis yang semestinya bisa dicek lebih awal.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-[#FAF8F5] dark:bg-[#11151F] border border-stone-200/80 dark:border-stone-800">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono text-xs font-semibold text-[#966F29] dark:text-[#D4AF63] tabular-nums">
                    04
                  </span>
                  <AlertTriangle className="w-5 h-5 text-stone-500 dark:text-stone-400" />
                </div>
                <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 mb-2">
                  Beban Waktu &amp; Biaya Semester
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                  Penundaan satu bulan sering kali berujung pada perpanjangan semester dan biaya UKT tambahan saat rekan angkatan sudah wisuda.
                </p>
              </div>
            </div>

            {/* Quiet Obsidian Emotional Callout */}
            <div className="max-w-4xl mx-auto rounded-2xl bg-[#0D1017] p-7 sm:p-9 border border-stone-800 text-stone-100 flex flex-col sm:flex-row items-start sm:items-center gap-5">
              <div className="w-12 h-12 rounded-xl bg-[#B48A3E]/15 border border-[#B48A3E]/30 text-[#D4AF63] flex items-center justify-center shrink-0">
                <GraduationCap className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#D4AF63] mb-1.5">
                  Refleksi Singkat
                </p>
                <p className="text-sm sm:text-base leading-relaxed text-stone-200">
                  Kamu tidak butuh kalimat instan yang rapuh saat ditanya dosen penguji. Kamu membutuhkan pendamping kerja akademik yang rapi—agar saat berdiri di ruang sidang nanti, kamu menjawab dengan kepala tegak karena benar-benar memahami risetmu.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== I (GALERI SUASANA AKADEMIK — MURNI VISUAL, TERPISAH DARI TESTIMONI) ==================== */}
        <section
          id="galeri-pejuang"
          className="py-16 sm:py-24 bg-[#FAF8F5] dark:bg-[#090B10] scroll-mt-20 border-b border-stone-200/80 dark:border-stone-800/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold tracking-widest uppercase text-[#966F29] dark:text-[#D4AF63]">
                  Galeri Suasana Akademik
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-semibold text-stone-950 dark:text-stone-50 mt-3 leading-[1.12] text-balance">
                  Potret Ketekunan di Setiap Sudut Kampus Indonesia.
                </h2>
              </div>
              <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400 max-w-md leading-relaxed">
                Dari sunyinya ruang baca perpustakaan hingga selasar fakultas—setiap bab yang selesai adalah satu langkah lebih dekat menuju toga sarjana.
              </p>
            </div>

            {/* Balanced Asymmetric Checkerboard Mosaic (7+5 / 5+7) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 lg:gap-6">
              {CAMPUS_GALLERY_ITEMS.map((item) => {
                const imgHasError = Boolean(failedImages[item.id]);

                return (
                  <figure
                    key={item.id}
                    className={`${item.gridSpanClass} group relative rounded-2xl overflow-hidden bg-stone-200 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800`}
                  >
                    {!imgHasError ? (
                      <img
                        src={item.imageSrc}
                        alt={item.imageAlt}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className={`w-full ${item.frameClass} transition-transform duration-500 group-hover:scale-[1.02]`}
                      />
                    ) : (
                      <div className="w-full h-[360px] md:h-[400px] lg:h-[440px] flex flex-col items-center justify-center gap-3 p-6 text-center bg-gradient-to-br from-stone-200 to-stone-100 dark:from-stone-900 dark:to-stone-800">
                        <GraduationCap className="w-8 h-8 text-[#966F29] dark:text-[#D4AF63]" />
                        <p className="text-sm font-medium text-stone-700 dark:text-stone-200">
                          {item.captionTitle}
                        </p>
                      </div>
                    )}

                    {/* Measured Gradient Scrim for 4.5:1 Caption Legibility */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black/85 via-black/45 to-transparent"
                    />

                    <figcaption className="absolute inset-x-0 bottom-0 p-5 sm:p-6 text-white">
                      <p className="text-[11px] sm:text-xs font-medium text-[#E4C580] tracking-wide mb-1">
                        {item.locationLabel}
                      </p>
                      <p className="font-editorial text-xl sm:text-2xl font-semibold leading-snug text-white">
                        {item.captionTitle}
                      </p>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          </div>
        </section>

        {/* ==================== D (DESIRE): TRANSFORMASI BEFORE VS AFTER & ASYMMETRIC BENTO ==================== */}
        <section
          id="fitur-keunggulan"
          className="py-16 sm:py-24 bg-white dark:bg-[#0C0F16] scroll-mt-20 border-b border-stone-200/80 dark:border-stone-800/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-14">
              <p className="text-xs font-semibold tracking-widest uppercase text-[#966F29] dark:text-[#D4AF63]">
                Transformasi Ruang Kerja
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-semibold text-stone-950 dark:text-stone-50 mt-3 leading-[1.12] text-balance">
                Bayangkan Melangkah ke Ruang Sidang dengan Naskah Utuh &amp; Hati Tenang.
              </h2>
            </div>

            {/* Before vs After Luxury Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 max-w-5xl mx-auto mb-16">
              <div className="rounded-2xl bg-[#FAF8F5] dark:bg-[#11151F] p-7 sm:p-8 border border-stone-200 dark:border-stone-800">
                <p className="text-xs font-semibold uppercase tracking-widest text-stone-500 dark:text-stone-400 mb-5">
                  Sebelum Menggunakan Asisten Skripsi
                </p>
                <ul className="space-y-4">
                  {[
                    "Bingung menyusun judul yang kuat dan sering terjebak writer's block.",
                    "Draf AI generik terlalu dangkal dan jauh dari target kedalaman ≥ 9.800 kata.",
                    "Menghabiskan berjam-jam merapikan margin A4 4-4-3-3 cm dan daftar pustaka.",
                    "File tercecer di satu perangkat dan rawan hilang saat laptop bermasalah.",
                  ].map((text) => (
                    <li key={text} className="flex items-start gap-3">
                      <span className="mt-0.5 w-5 h-5 rounded-full bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-400 flex items-center justify-center shrink-0">
                        <X className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-sm sm:text-base text-stone-600 dark:text-stone-300 leading-relaxed">
                        {text}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl bg-[#0D1017] p-7 sm:p-8 border border-[#B48A3E]/50 text-stone-100 shadow-xl">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#D4AF63] mb-5">
                  Setelah Menggunakan Asisten Skripsi
                </p>
                <ul className="space-y-4">
                  {[
                    {
                      lead: "Perumusan judul & kerangka BAB I–V",
                      rest: "tersusun rapi mengikuti profil fakultas Anda.",
                    },
                    {
                      lead: "Deep Mode ≥ 9.800 Kata",
                      rest: "memandu kedalaman setiap sub-bab dengan indikator progres yang jelas.",
                    },
                    {
                      lead: "Reviu Pembimbing & Simulasi Sidang 24/7",
                      rest: "plus ekspor Word (.docx) dan PDF A4 siap bimbingan.",
                    },
                    {
                      lead: "Sinkron Cloud Firestore via Gmail",
                      rest: "memungkinkan Anda melanjutkan penulisan dari laptop maupun ponsel.",
                    },
                  ].map((item) => (
                    <li key={item.lead} className="flex items-start gap-3">
                      <span className="mt-0.5 w-5 h-5 rounded-full bg-[#B48A3E]/20 text-[#D4AF63] flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-sm sm:text-base text-stone-200 leading-relaxed">
                        <strong className="text-white font-semibold">{item.lead}</strong>{" "}
                        {item.rest}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Asymmetric Bento Grid of Core Capabilities */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-16">
              <div className="lg:col-span-7 p-7 sm:p-8 rounded-2xl bg-[#FAF8F5] dark:bg-[#11151F] border border-stone-200/80 dark:border-stone-800 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-4 mb-6">
                  <span className="font-mono text-xs font-semibold text-[#966F29] dark:text-[#D4AF63] tabular-nums">
                    01 · Kedalaman Akademik
                  </span>
                  <LayoutList className="w-5 h-5 text-[#966F29] dark:text-[#D4AF63]" />
                </div>
                <div>
                  <h3 className="font-editorial text-2xl sm:text-3xl font-semibold text-stone-950 dark:text-stone-50 mb-3">
                    Generator Terstruktur BAB I–V &amp; Deep Mode
                  </h3>
                  <p className="text-sm sm:text-base text-stone-600 dark:text-stone-300 leading-relaxed">
                    Susun alur riset dari perumusan judul hingga pembahasan akhir per sub-bab dengan target kedalaman ≥ 9.800 kata yang terpantau nyata.
                  </p>
                </div>
              </div>

              <div className="lg:col-span-5 p-7 sm:p-8 rounded-2xl bg-[#FAF8F5] dark:bg-[#11151F] border border-stone-200/80 dark:border-stone-800 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-4 mb-6">
                  <span className="font-mono text-xs font-semibold text-[#966F29] dark:text-[#D4AF63] tabular-nums">
                    02 · Presisi Rumpun
                  </span>
                  <BookOpenCheck className="w-5 h-5 text-[#966F29] dark:text-[#D4AF63]" />
                </div>
                <div>
                  <h3 className="font-editorial text-2xl font-semibold text-stone-950 dark:text-stone-50 mb-3">
                    6 Profil Fakultas &amp; Gaya Sitasi Baku
                  </h3>
                  <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                    Menyesuaikan nomenklatur Teknik, Ekonomi, Hukum, Kesehatan, dan Pendidikan lengkap dengan gaya sitasi APA 7th, IEEE, Harvard, hingga Chicago.
                  </p>
                </div>
              </div>

              <div className="lg:col-span-5 p-7 sm:p-8 rounded-2xl bg-[#FAF8F5] dark:bg-[#11151F] border border-stone-200/80 dark:border-stone-800 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-4 mb-6">
                  <span className="font-mono text-xs font-semibold text-[#966F29] dark:text-[#D4AF63] tabular-nums">
                    03 · Bimbingan 24/7
                  </span>
                  <Wand2 className="w-5 h-5 text-[#966F29] dark:text-[#D4AF63]" />
                </div>
                <div>
                  <h3 className="font-editorial text-2xl font-semibold text-stone-950 dark:text-stone-50 mb-3">
                    Reviu Dosen &amp; Asisten Bahasa Ilmiah
                  </h3>
                  <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                    Haluskan ragam bahasa akademik langsung di editor serta peroleh catatan evaluasi kritis sebelum bertemu dosen pembimbing.
                  </p>
                </div>
              </div>

              <div className="lg:col-span-7 p-7 sm:p-8 rounded-2xl bg-[#0D1017] border border-stone-800 text-stone-100 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-4 mb-6">
                  <span className="font-mono text-xs font-semibold text-[#D4AF63] tabular-nums">
                    04 · Siap Sidang &amp; Cetak
                  </span>
                  <GraduationCap className="w-5 h-5 text-[#D4AF63]" />
                </div>
                <div>
                  <h3 className="font-editorial text-2xl sm:text-3xl font-semibold text-white mb-3">
                    Simulasi Sidang Penguji &amp; Ekspor .docx Baku A4
                  </h3>
                  <p className="text-sm sm:text-base text-stone-300 leading-relaxed">
                    Latih jawaban dari pertanyaan penguji yang relevan dengan topikmu, lalu ekspor naskah final ke Microsoft Word (.docx) atau cetak PDF bermargin 4-4-3-3 cm.
                  </p>
                </div>
              </div>
            </div>

            {/* 3-Step Workflow Strip */}
            <div className="rounded-2xl bg-[#FAF8F5] dark:bg-[#11151F] border border-stone-200/80 dark:border-stone-800 p-7 sm:p-10">
              <div className="grid md:grid-cols-3 gap-8 divide-y md:divide-y-0 md:divide-x divide-stone-200 dark:divide-stone-800">
                <div className="pt-2 md:pt-0 md:pr-6">
                  <span className="font-mono text-xs font-semibold text-[#966F29] dark:text-[#D4AF63] tabular-nums">
                    Langkah 01
                  </span>
                  <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 mt-2 mb-2">
                    Masuk Gmail &amp; Pilih Fakultas
                  </h3>
                  <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                    Aktifkan Uji Coba Gratis 14 hari (2 judul) dalam satu klik Gmail, lalu tentukan rumpun fakultas serta metode penelitian Anda.
                  </p>
                </div>
                <div className="pt-6 md:pt-0 md:px-6">
                  <span className="font-mono text-xs font-semibold text-[#966F29] dark:text-[#D4AF63] tabular-nums">
                    Langkah 02
                  </span>
                  <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 mt-2 mb-2">
                    Susun BAB I–V &amp; Reviu Kesiapan
                  </h3>
                  <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                    Bangun naskah sub-bab secara runtut menuju ≥ 9.800 kata, perbaiki catatan evaluasi dosen AI, dan uji pemahaman lewat simulasi sidang.
                  </p>
                </div>
                <div className="pt-6 md:pt-0 md:pl-6">
                  <span className="font-mono text-xs font-semibold text-[#966F29] dark:text-[#D4AF63] tabular-nums">
                    Langkah 03
                  </span>
                  <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 mt-2 mb-2">
                    Sinkron Cloud &amp; Ekspor Final
                  </h3>
                  <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                    Naskah tersimpan otomatis di Cloud Firestore dan siap diekspor ke Microsoft Word (.docx) atau PDF standar A4 4-4-3-3.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== TESTIMONI MAHASISWA (TERPISAH DARI GALERI FOTO) ==================== */}
        <section className="py-16 sm:py-24 bg-[#FAF8F5] dark:bg-[#090B10] border-b border-stone-200/80 dark:border-stone-800/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-12">
              <p className="text-xs font-semibold tracking-widest uppercase text-[#966F29] dark:text-[#D4AF63]">
                Pengalaman Pengguna
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-semibold text-stone-950 dark:text-stone-50 mt-3 leading-[1.12] text-balance">
                Membantu Mahasiswa Lebih Terarah Menyelesaikan Skripsi
              </h2>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {TESTIMONIAL_ITEMS.map((item) => (
                <article
                  key={item.id}
                  className="p-7 rounded-2xl bg-white dark:bg-[#11151F] border border-stone-200/80 dark:border-stone-800 flex flex-col justify-between"
                >
                  <div>
                    <p className="text-xs font-medium text-[#8C6825] dark:text-[#D4AF63] mb-4">
                      {item.outcome}
                    </p>
                    <p className="text-sm sm:text-base text-stone-700 dark:text-stone-300 leading-relaxed italic mb-6">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                  </div>
                  <div className="flex items-center gap-3.5 pt-4 border-t border-stone-200/70 dark:border-stone-800">
                    <div className="w-10 h-10 rounded-full bg-[#121620] dark:bg-[#1D2434] text-[#D4AF63] font-semibold text-xs flex items-center justify-center shrink-0">
                      {item.initials}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-stone-950 dark:text-stone-50">
                        {item.name}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {item.program}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== A (ACTION): PAKET RESMI & HARGA ==================== */}
        <section
          id="harga"
          className="py-16 sm:py-24 bg-white dark:bg-[#0C0F16] border-b border-stone-200/80 dark:border-stone-800/80 scroll-mt-20"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-14">
              <p className="text-xs font-semibold tracking-widest uppercase text-[#966F29] dark:text-[#D4AF63]">
                Investasi Pendidikan Terjangkau
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-semibold text-stone-950 dark:text-stone-50 mt-3 leading-[1.12]">
                Pilih Pendampingan yang Sesuai dengan Tahap Skripsimu
              </h2>
              <p className="text-stone-600 dark:text-stone-400 mt-4 text-sm sm:text-base leading-relaxed">
                Mulai gratis otomatis saat masuk dengan Gmail. Upgrade ke Reguler atau VIP kapan saja ketika Anda siap mengekspor naskah Word (.docx) &amp; PDF final.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch max-w-2xl lg:max-w-6xl mx-auto">
              {SAAS_PUBLIC_PLANS.map((plan) => {
                const isTrial = plan.tier === "trial";
                const isReguler = plan.tier === "reguler";

                return (
                  <div
                    key={plan.tier}
                    className={`relative rounded-2xl p-7 sm:p-8 flex flex-col justify-between ${
                      isReguler
                        ? "bg-[#0D1017] border-2 border-[#B48A3E] shadow-2xl text-stone-100 lg:-translate-y-2"
                        : "bg-[#FAF8F5] dark:bg-[#11151F] border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-stone-100"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 pb-4 border-b border-stone-200/70 dark:border-stone-800">
                        <h3 className="font-editorial text-2xl font-semibold">{plan.name}</h3>
                        <span
                          className={`text-xs font-semibold ${
                            isReguler
                              ? "text-[#D4AF63]"
                              : "text-stone-500 dark:text-stone-400"
                          }`}
                        >
                          {plan.badge}
                        </span>
                      </div>

                      <div className="mt-6 mb-6">
                        <span
                          className={`text-4xl font-extrabold tabular-nums tracking-tight ${
                            isReguler ? "text-[#D4AF63]" : ""
                          }`}
                        >
                          {plan.priceDisplay}
                        </span>
                        <span
                          className={`text-sm font-medium ml-2 ${
                            isReguler ? "text-stone-300" : "text-stone-500 dark:text-stone-400"
                          }`}
                        >
                          / {plan.durationLabel}
                        </span>
                      </div>

                      <ul className="space-y-3 text-sm mb-8">
                        {plan.highlights.map((item, idx) => {
                          const isBlocked = item.toLowerCase().includes("tanpa ekspor");
                          return (
                            <li key={idx} className="flex items-start gap-2.5">
                              {isBlocked ? (
                                <Lock className="w-4 h-4 text-[#B48A3E] shrink-0 mt-0.5" />
                              ) : (
                                <CheckCircle2
                                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                                    isReguler
                                      ? "text-[#D4AF63]"
                                      : "text-emerald-700 dark:text-emerald-400"
                                  }`}
                                />
                              )}
                              <span
                                className={
                                  isBlocked
                                    ? "text-stone-600 dark:text-stone-400"
                                    : isReguler
                                    ? "text-stone-200"
                                    : "text-stone-600 dark:text-stone-300"
                                }
                              >
                                {item}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    {isTrial ? (
                      <button
                        type="button"
                        onClick={() => void handlePrimaryAuthOrEnter()}
                        disabled={isSigningIn}
                        className="w-full py-3.5 px-4 rounded-xl bg-stone-100 dark:bg-[#191E2B] hover:bg-stone-200 dark:hover:bg-[#23293A] text-stone-900 dark:text-stone-100 font-semibold text-sm transition-colors"
                      >
                        {activeLicense?.tier === "trial"
                          ? "Paket Uji Coba Aktif · Buka Workspace"
                          : userEmail
                          ? "Buka Workspace (2 Judul · 2 Minggu)"
                          : "Mulai Uji Coba Gratis via Gmail"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSelectPlanForOrder(plan.tier === "vip" ? "vip" : "reguler")}
                        className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm transition-colors flex items-center justify-center gap-2 ${
                          isReguler
                            ? "bg-[#B48A3E] hover:bg-[#C69948] text-stone-950"
                            : "bg-[#121620] dark:bg-[#1E2433] hover:bg-stone-800 dark:hover:bg-[#283044] text-white"
                        }`}
                      >
                        <span>
                          Pesan Paket {plan.name} ({plan.priceDisplay})
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={onOpenLicenseInWorkspace}
                className="text-xs sm:text-sm font-medium text-[#8C6825] dark:text-[#D4AF63] hover:underline"
              >
                Sudah membeli paket Reguler / VIP atau punya kode lisensi? Tautkan akun sekarang
              </button>
            </div>
          </div>
        </section>

        {/* ==================== A (ACTION): FORMULIR PEMESANAN RESMI (#pesan) ==================== */}
        <section
          id="pesan"
          className="py-16 sm:py-24 bg-[#FAF8F5] dark:bg-[#090B10] border-b border-stone-200/80 dark:border-stone-800/80 scroll-mt-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <p className="text-xs font-semibold tracking-widest uppercase text-[#966F29] dark:text-[#D4AF63]">
                Pemesanan &amp; Aktivasi Gmail
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-semibold text-stone-950 dark:text-stone-50 mt-3 text-balance">
                Mulai Komitmen Wisuda Anda Hari Ini
              </h2>
              <p className="text-stone-600 dark:text-stone-400 mt-3 text-sm sm:text-base">
                Cukup lengkapi Nama, nomor WhatsApp, dan alamat Gmail aktif Anda agar pesanan langsung tercatat dan lisensi cepat diaktifkan.
              </p>
            </div>

            <div className="grid lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              {/* Order Summary */}
              <div className="lg:col-span-5 min-w-0 rounded-2xl bg-[#0D1017] p-7 sm:p-8 text-stone-100 border border-stone-800 shadow-xl">
                <div className="flex items-center justify-between gap-2 mb-5">
                  <span className="text-xs font-semibold uppercase tracking-widest text-[#D4AF63]">
                    Ringkasan Pilihan
                  </span>
                  <span className="text-xs font-medium text-stone-300">
                    {selectedOrderPlan.badge}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#090B10] border border-stone-800 mb-6">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderPlanTier("reguler");
                      setSubmittedOrder(null);
                    }}
                    className={`py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors ${
                      orderPlanTier === "reguler"
                        ? "bg-[#B48A3E] text-stone-950"
                        : "text-stone-300 hover:text-white"
                    }`}
                  >
                    Reguler · Rp 99.000
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOrderPlanTier("vip");
                      setSubmittedOrder(null);
                    }}
                    className={`py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors ${
                      orderPlanTier === "vip"
                        ? "bg-[#B48A3E] text-stone-950"
                        : "text-stone-300 hover:text-white"
                    }`}
                  >
                    VIP · Rp 199.000
                  </button>
                </div>

                <div className="mb-6">
                  <div className="text-sm font-medium text-stone-300">
                    Paket {selectedOrderPlan.name}
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-3xl sm:text-4xl font-extrabold text-[#D4AF63] tabular-nums">
                      {selectedOrderPlan.priceDisplay}
                    </span>
                    <span className="text-xs sm:text-sm text-stone-400">
                      / {selectedOrderPlan.durationLabel}
                    </span>
                  </div>
                </div>

                <ul className="space-y-3 text-sm text-stone-200 mb-6">
                  {selectedOrderPlan.highlights.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#D4AF63] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="pt-5 border-t border-stone-800 space-y-2.5 text-xs text-stone-300">
                  <p>
                    <strong className="text-white">Aktivasi Gmail Otomatis:</strong> Gunakan alamat Gmail yang sama saat login agar paket langsung tersinkron dari Cloud Firestore.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handlePrimaryAuthOrEnter()}
                    className="text-[#D4AF63] hover:text-[#E5C682] font-medium underline underline-offset-4"
                  >
                    Ingin coba versi Gratis (2 Judul · 2 Minggu) dulu? Login Gmail di sini
                  </button>
                </div>
              </div>

              {/* Order Input / Confirmation */}
              <div className="lg:col-span-7 min-w-0 rounded-2xl bg-white dark:bg-[#11151F] p-7 sm:p-8 border border-stone-200 dark:border-stone-800">
                {submittedOrder ? (
                  <div className="space-y-5">
                    <div className="flex items-start gap-3.5 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800">
                      <CheckCircle2 className="w-6 h-6 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-base font-bold text-emerald-950 dark:text-emerald-100">
                          Pesanan Berhasil Disimpan
                        </h3>
                        <p className="text-xs sm:text-sm text-emerald-800 dark:text-emerald-200 mt-1">
                          Data pesanan Anda sudah tersimpan aman di sistem kami. Simpan kode pesanan di bawah ini lalu lanjutkan pembayaran atau konfirmasi ke admin.
                        </p>
                      </div>
                    </div>

                    <div className="p-5 rounded-xl bg-white dark:bg-[#090B10] border border-stone-200 dark:border-stone-800 space-y-2.5 text-sm">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-100 dark:border-stone-800">
                        <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
                          Kode Pesanan
                        </span>
                        <code className="font-mono font-bold text-[#966F29] dark:text-[#D4AF63] text-xs sm:text-sm">
                          {submittedOrder.orderId}
                        </code>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <span className="text-stone-500 dark:text-stone-400">Paket</span>
                        <span className="font-semibold text-stone-900 dark:text-white">
                          {submittedOrder.planName} (Rp{" "}
                          {submittedOrder.amount.toLocaleString("id-ID")})
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <span className="text-stone-500 dark:text-stone-400">Nama</span>
                        <span className="font-medium text-stone-900 dark:text-white">
                          {submittedOrder.customerName}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <span className="text-stone-500 dark:text-stone-400">Email Gmail</span>
                        <span className="font-medium text-stone-900 dark:text-white break-all">
                          {submittedOrder.customerEmail}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <span className="text-stone-500 dark:text-stone-400">WhatsApp</span>
                        <span className="font-medium text-stone-900 dark:text-white tabular-nums">
                          {submittedOrder.customerPhone}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      {(submittedOrder.planTier === "vip" ? vipUrl : regulerUrl) && (
                        <a
                          href={submittedOrder.planTier === "vip" ? vipUrl : regulerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            trackInitiateCheckout(
                              submittedOrder.planTier,
                              submittedOrder.amount
                            )
                          }
                          className="flex-1 py-3.5 px-5 rounded-xl bg-[#B48A3E] hover:bg-[#9E7730] text-white dark:text-stone-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                        >
                          <span>Lanjutkan Pembayaran</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}

                      {whatsappUrl && (
                        <a
                          href={getCustomWhatsappLink(submittedOrder)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 py-3.5 px-5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                        >
                          <span>Konfirmasi via WhatsApp</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            buildOrderConfirmationText(submittedOrder)
                          );
                          setCopiedOrderText(true);
                          setTimeout(() => setCopiedOrderText(false), 2000);
                        }}
                        className="flex-1 py-3.5 px-5 rounded-xl bg-[#121620] dark:bg-stone-800 hover:bg-stone-800 dark:hover:bg-stone-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                      >
                        {copiedOrderText ? (
                          <Check className="w-4 h-4 text-[#D4AF63]" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                        <span>
                          {copiedOrderText ? "Format Tersalin" : "Salin Detail"}
                        </span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setSubmittedOrder(null)}
                        className="font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white underline"
                      >
                        Buat pesanan lain
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePrimaryAuthOrEnter()}
                        className="font-semibold text-[#8C6825] dark:text-[#D4AF63] hover:underline"
                      >
                        Login Gmail / Buka Workspace sekarang
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleSubmitOrder(e)} className="space-y-4">
                    <div className="flex items-center gap-2.5 pb-3 border-b border-stone-200 dark:border-stone-800">
                      <ShoppingBag className="w-5 h-5 text-[#966F29] dark:text-[#D4AF63]" />
                      <h3 className="font-editorial text-2xl font-semibold text-stone-950 dark:text-stone-50">
                        Data Pembeli &amp; Akun Gmail Tujuan
                      </h3>
                    </div>

                    {orderError && (
                      <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs sm:text-sm text-rose-800 dark:text-rose-200 font-medium">
                        {orderError}
                      </div>
                    )}

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="order-name"
                          className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5"
                        >
                          Nama Lengkap *
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="order-name"
                            type="text"
                            required
                            minLength={2}
                            maxLength={120}
                            value={orderName}
                            onChange={(e) => setOrderName(e.target.value)}
                            placeholder="Nama sesuai mahasiswa / pembeli"
                            className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-white dark:bg-[#090B10] border border-stone-200 dark:border-stone-700 text-sm text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#B48A3E]"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="order-phone"
                          className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5"
                        >
                          Nomor WhatsApp Aktif *
                        </label>
                        <div className="relative">
                          <Phone className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="order-phone"
                            type="tel"
                            required
                            minLength={8}
                            maxLength={32}
                            value={orderPhone}
                            onChange={(e) => setOrderPhone(e.target.value)}
                            placeholder="Contoh: 081234567890"
                            className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-white dark:bg-[#090B10] border border-stone-200 dark:border-stone-700 text-sm text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#B48A3E]"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="order-email"
                        className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5"
                      >
                        Alamat Gmail Aktif *
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="order-email"
                          type="email"
                          required
                          maxLength={160}
                          value={orderEmail}
                          onChange={(e) => setOrderEmail(e.target.value)}
                          placeholder="nama@gmail.com"
                          className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-white dark:bg-[#090B10] border border-stone-200 dark:border-stone-700 text-sm text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#B48A3E]"
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] text-stone-500 dark:text-stone-400">
                        Pastikan sesuai dengan Gmail yang dipakai login aplikasi untuk aktivasi otomatis.
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmittingOrder}
                      className="w-full py-4 px-6 rounded-xl bg-[#B48A3E] hover:bg-[#9E7730] text-white dark:text-stone-950 font-bold text-sm sm:text-base transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {isSubmittingOrder ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <ShoppingBag className="w-5 h-5" />
                      )}
                      <span>
                        {isSubmittingOrder
                          ? "Menyimpan Pesanan..."
                          : `Kirim Pesanan Paket ${selectedOrderPlan.name} (${selectedOrderPlan.priceDisplay})`}
                      </span>
                    </button>

                    <p className="text-[11px] text-center text-stone-500 dark:text-stone-400">
                      Data pesanan tersimpan aman dan terlindungi untuk proses aktivasi paket Anda.
                    </p>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ==================== FAQ ACCORDION ==================== */}
        <section id="faq" className="py-16 sm:py-24 bg-white dark:bg-[#0C0F16] scroll-mt-20">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-10">
              <p className="text-xs font-semibold tracking-widest uppercase text-[#966F29] dark:text-[#D4AF63]">
                Tanya Jawab
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-stone-950 dark:text-stone-50 mt-3">
                Pertanyaan yang Sering Diajukan
              </h2>
            </div>

            <div className="space-y-3">
              {FAQS.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={faq.q}
                    className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-[#FAF8F5] dark:bg-[#11151F] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between p-5 text-left font-semibold text-stone-900 dark:text-stone-100 text-sm sm:text-base hover:bg-stone-50 dark:hover:bg-[#161B28] transition-colors gap-4"
                    >
                      <span>{faq.q}</span>
                      <ChevronDown
                        className={`w-5 h-5 text-stone-500 shrink-0 transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-5 text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                        {faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ==================== FINAL EMOTIONAL CTA ==================== */}
        <section className="py-14 sm:py-20 px-4 sm:px-6 lg:px-8 bg-[#FAF8F5] dark:bg-[#090B10] border-t border-stone-200/80 dark:border-stone-800/80">
          <div className="max-w-5xl mx-auto rounded-3xl bg-[#0D1017] p-8 sm:p-14 lg:p-16 text-center text-stone-100 border border-[#B48A3E]/40 shadow-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#D4AF63] mb-3">
              Satu Langkah Menuju Wisuda
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight leading-[1.12] max-w-3xl mx-auto text-balance text-white">
              Jangan Biarkan Keraguan Menunda Hari di Mana Orang Tuamu Tersenyum di Kursi Wisuda.
            </h2>
            <p className="mt-4 text-stone-300 text-sm sm:text-base max-w-xl mx-auto leading-relaxed">
              Masuk dengan akun Gmail Anda sekarang, dan mulai susun kerangka hingga naskah BAB I–V secara terarah bersama Asisten Skripsi.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void handlePrimaryAuthOrEnter()}
                disabled={isSigningIn}
                className="w-full sm:w-auto px-8 py-4 rounded-xl bg-[#B48A3E] hover:bg-[#C69948] text-stone-950 font-bold text-sm sm:text-base transition-colors inline-flex items-center justify-center gap-2"
              >
                <span>
                  {userEmail ? "Masuk ke Workspace Skripsi" : "Login Gmail & Mulai Gratis"}
                </span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* ==================== QUIET LUXE FOOTER WITH ADMIN ACCESS ==================== */}
      <footer className="bg-[#090B10] text-stone-400 py-10 border-t border-stone-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="font-editorial text-xl font-bold text-white">
                Asisten Skripsi
              </span>
              <span aria-hidden="true" className="text-stone-600">
                ·
              </span>
              <span className="text-xs text-stone-400">
                Platform Bimbingan Penulisan Akademik Indonesia
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-3 sm:gap-4">
              <p className="text-xs text-stone-500 text-center sm:text-right">
                &copy; {new Date().getFullYear()} Asisten Skripsi. Hak Cipta Dilindungi.
              </p>
              {onOpenAdminTerminal && (
                <button
                  type="button"
                  onClick={onOpenAdminTerminal}
                  title="Panel Admin Firebase (Khusus Pemilik)"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-800 bg-[#121620] hover:border-[#B48A3E]/50 text-stone-400 hover:text-[#D4AF63] text-xs font-medium transition-colors"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span>Akses Admin</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
