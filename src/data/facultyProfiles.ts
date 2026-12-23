export interface FacultyProfile {
  id: string;
  name: string;
  shortName: string;
  facultyGroup: string;
  epistemologyTone: string;
  nomenclature: string[]; // specialized vocabulary keywords
  standardCitation: "APA 7th Edition" | "IEEE" | "Harvard" | "Chicago";
  sampleTitles: string[];
  recommendedMethodologies: string[];
  structureNotes: string;
  examinerFocusPoints: string[];
}

export const FACULTY_PROFILES: Record<string, FacultyProfile> = {
  fasilkom: {
    id: "fasilkom",
    name: "Fakultas Ilmu Komputer / Teknik Informatika / Sains Data",
    shortName: "Ilmu Komputer / TI",
    facultyGroup: "Teknologi & Rekayasa",
    epistemologyTone: "Berbasis rekayasa perangkat lunak (engineering rigor), verifikasi fungsional algoritmik, metrik performa komputasi, dan pengujian empiris sistem.",
    nomenclature: [
      "Arsitektur Sistem",
      "Software Development Life Cycle (SDLC)",
      "Black-Box Testing",
      "User Acceptance Testing (UAT)",
      "System Usability Scale (SUS)",
      "Unified Modeling Language (UML)",
      "Akurasi & Presisi Algoritma",
      "Latency & Throughput",
      "Basis Data Terdistribusi",
      "API Integration",
    ],
    standardCitation: "IEEE",
    sampleTitles: [
      "Pengembangan Sistem Informasi Manajemen Skripsi Menggunakan Model Waterfall Berbasis Web",
      "Implementasi Algoritma Random Forest Untuk Klasifikasi Sentimen Ulasan Pengguna Aplikasi E-Commerce",
      "Rancang Bangun Sistem Presensi Mahasiswa Berbasis Pengenalan Wajah dengan Metode Convolutional Neural Network",
    ],
    recommendedMethodologies: [
      "Research and Development (R&D / Borg & Gall / Waterfall)",
      "Prototyping / Agile Scrum",
      "Kuantitatif Eksperimental Algoritmik",
    ],
    structureNotes: "BAB III berfokus pada analisis kebutuhan fungsional/non-fungsional dan pemodelan UML. BAB IV berfokus pada implementasi antarmuka, pengujian black-box, dan skor pengujian SUS.",
    examinerFocusPoints: [
      "Mengapa memilih algoritma X dibanding algoritma Y?",
      "Bagaimana validasi akurasi sistem dan penanganan exception handling?",
      "Apakah desain sistem benar-benar scalable dan aman?",
    ],
  },

  feb: {
    id: "feb",
    name: "Fakultas Ekonomi dan Bisnis (Manajemen, Akuntansi, Ilmu Ekonomi)",
    shortName: "Ekonomi & Bisnis (FEB)",
    facultyGroup: "Sosial & Humaniora Terapan",
    epistemologyTone: "Kausalitas positivistik, ekonometrika, pembuktian hipotesis berbasis data survei primer/sekunder, pengaruh langsung dan tidak langsung (mediasi/moderasi).",
    nomenclature: [
      "Variabel Independen (X)",
      "Variabel Dependen (Y)",
      "Variabel Mediasi / Intervening",
      "Variabel Moderasi",
      "Structural Equation Modeling (SEM-PLS)",
      "Uji Asumsi Klasik (Normalitas, Multikolinearitas, Heteroskedastisitas)",
      "Good Corporate Governance (GCG)",
      "Nilai Perusahaan & Profitabilitas",
      "Purchase Intention & Brand Equity",
      "Skala Likert 1-5",
    ],
    standardCitation: "APA 7th Edition",
    sampleTitles: [
      "Pengaruh Digital Marketing dan Kualitas Pelayanan Terhadap Keputusan Pembelian Konsumen Melalui Kepercayaan Merek Sebagai Variabel Intervening",
      "Analisis Pengaruh Good Corporate Governance dan Profitabilitas Terhadap Nilai Perusahaan dengan Corporate Social Responsibility Sebagai Variabel Moderasi",
      "Dampak Literasi Keuangan dan Financial Technology Terhadap Perilaku Pengelolaan Keuangan Generasi Z",
    ],
    recommendedMethodologies: [
      "Kuantitatif (Survei / Eksperimen / Regresi)",
      "Kuantitatif Kausal Asosiatif (SEM-PLS / SPSS)",
      "Data Panel Ekonometrika Sekunder",
    ],
    structureNotes: "BAB III wajib memiliki tabel Definisi Operasional Variabel (DOV) dengan dimensi dan indikator empiris. BAB IV wajib memisahkan analisis statistik deskriptif dan pengujian hipotesis (t-statistik, p-value < 0.05).",
    examinerFocusPoints: [
      "Apa dasar logika teoritis di BAB II untuk menghubungkan Variabel X ke Y?",
      "Apakah ada indikasi multikolinearitas pada data kuesioner Anda?",
      "Mengapa hipotesis ke-2 ditolak dan bagaimana implikasi manajerialnya?",
    ],
  },

  fkip: {
    id: "fkip",
    name: "Fakultas Keguruan dan Ilmu Pendidikan (FKIP / Tarbiyah / Pendidikan)",
    shortName: "Pendidikan & FKIP",
    facultyGroup: "Ilmu Pendidikan",
    epistemologyTone: "Pedagogis, peningkatan mutu pembelajaran di kelas, capaian kognitif-afektif-psikomotorik, efektivitas model/media ajar, dan interaksi guru-peserta didik.",
    nomenclature: [
      "Model Pembelajaran Problem Based Learning (PBL)",
      "Project Based Learning (PjBL)",
      "Penelitian Tindakan Kelas (PTK - Siklus I & II)",
      "Kuasi-Eksperimen (Pretest-Posttest Control Group Design)",
      "Peningkatan Berpikir Kritis / Kreatif",
      "Uji Normalitas & Uji Homogenitas",
      "Uji N-Gain Score",
      "Ketuntasan Belajar Klasikal",
      "Lembar Kerja Peserta Didik (LKPD)",
      "Instrumen Tes Pilihan Ganda & Rubrik Afektif",
    ],
    standardCitation: "APA 7th Edition",
    sampleTitles: [
      "Efektivitas Model Problem Based Learning Berbantuan Media Interaktif Terhadap Peningkatan Kemampuan Berpikir Kritis Siswa",
      "Penerapan Model Discovery Learning Untuk Meningkatkan Hasil Belajar Kognitif dan Motivasi Siswa pada Materi Pembelajaran Abad 21",
      "Pengembangan E-Modul Interaktif Berbasis Canva Untuk Memfasilitasi Kemandirian Belajar Siswa Sekolah Menengah",
    ],
    recommendedMethodologies: [
      "Kuantitatif (Kuasi Eksperimen)",
      "Penelitian Tindakan Kelas (PTK)",
      "Research and Development (R&D Model ADDIE / 4D)",
    ],
    structureNotes: "BAB III harus merinci rancangan perlakuan (treatment) kelas eksperimen vs kelas kontrol. BAB IV menyajikan uji beda rata-rata (Independent Samples t-test) dan perolehan skor N-Gain.",
    examinerFocusPoints: [
      "Bagaimana Anda mengontrol variabel pengganggu (ancaman validitas internal) antar kelas?",
      "Apakah instrumen soal sudah melewati uji validitas butir (daya pembeda dan tingkat kesukaran)?",
      "Mengapa memilih model pembelajaran ini untuk materi pokok tersebut?",
    ],
  },

  fikes: {
    id: "fikes",
    name: "Fakultas Ilmu Kesehatan / Keperawatan / Farmasi / Kebidanan",
    shortName: "Kesehatan & Keperawatan",
    facultyGroup: "Ilmu Kesehatan",
    epistemologyTone: "Standar evidence-based practice klinis/komunitas, kelaikan etik riset (Ethical Clearance), keamanan subjek, dan analisis determinan status kesehatan.",
    nomenclature: [
      "Kelaikan Etik Penelitian (Ethical Clearance)",
      "Desain Cross-Sectional / Case-Control",
      "Populasi Pasien & Kriteria Inklusi/Eksklusi",
      "Tingkat Kepatuhan & Kualitas Hidup",
      "Uji Beda Chi-Square / Fisher's Exact",
      "Odds Ratio (OR) & 95% Confidence Interval (CI)",
      "Kuesioner Terstandar (Baku Internasional)",
      "Standar Operasional Prosedur (SOP) Intervensi",
      "Pendekatan Biopsikososial",
      "Derajat Signifikansi (p < 0.05)",
    ],
    standardCitation: "APA 7th Edition",
    sampleTitles: [
      "Hubungan Tingkat Pengetahuan dan Kepatuhan Minum Obat Terhadap Kualitas Hidup Pasien Hipertensi di Wilayah Kerja Puskesmas",
      "Pengaruh Intervensi Terapi Relaksasi Otot Progresif Terhadap Penurunan Skala Nyeri pada Pasien Pasca-Operasi",
      "Faktor-Faktor yang Berhubungan dengan Kejadian Stunting pada Balita Usia 24-59 Bulan di Wilayah Pedesaan",
    ],
    recommendedMethodologies: [
      "Kuantitatif Observasional Analitik (Cross-Sectional)",
      "Kuantitatif Quasi-Experimental Pre-Post Test",
      "Systematic Literature Review (PRISMA)",
    ],
    structureNotes: "BAB I wajib menjelaskan besaran masalah kesehatan (burden of disease) data global (WHO) -> nasional (Riskesdas) -> lokus riset. BAB III wajib menyertakan protokol izin etik (Ethical Clearance) dan informed consent subjek.",
    examinerFocusPoints: [
      "Bagaimana proses informed consent dan perlindungan privasi pasien?",
      "Apa instrumen yang digunakan dan apakah sudah baku (validitas & reliabilitas)?",
      "Bagaimana relevansi temuan ini terhadap asuhan keperawatan / pelayanan kesehatan masyarakat?",
    ],
  },

  fh: {
    id: "fh",
    name: "Fakultas Hukum (Ilmu Hukum)",
    shortName: "Hukum (FH)",
    facultyGroup: "Ilmu Hukum & Doktrinal",
    epistemologyTone: "Kajian normatif perundang-undangan (statute approach), penafsiran hukum (rechtsvinding), sinkronisasi vertikal-horizontal norma hukum, dan analisis ratio decidendi putusan pengadilan.",
    nomenclature: [
      "Penelitian Yuridis Normatif (Doktrinal)",
      "Penelitian Yuridis Empiris (Sosiologis)",
      "Bahan Hukum Primer (Peraturan Perundang-undangan)",
      "Bahan Hukum Sekunder (Buku & Jurnal Hukum)",
      "Bahan Hukum Tersier (Kamus Hukum/Ensiklopedia)",
      "Pendekatan Perundang-undangan (Statute Approach)",
      "Pendekatan Kasus (Case Approach)",
      "Kepastian Hukum, Keadilan, dan Kemanfaatan",
      "Asas Lex Specialis Derogat Legi Generali",
      "Ratio Decidendi Putusan Mahkamah",
    ],
    standardCitation: "Chicago",
    sampleTitles: [
      "Perlindungan Hukum Bagi Konsumen Terhadap Klausula Baku Pada Transaksi Perdagangan Melalui Sistem Elektronik (E-Commerce)",
      "Analisis Yuridis Pertanggungjawaban Pidana Korporasi Dalam Tindak Pidana Lingkungan Hidup Berdasarkan Undang-Undang",
      "Tinjauan Yuridis Terhadap Kekuatan Pembuktian Akta Elektronik Dalam Sengketa Perdata di Pengadilan Negeri",
    ],
    recommendedMethodologies: [
      "Kualitatif Yuridis Normatif (Pendekatan Perundang-undangan)",
      "Yuridis Empiris (Studi Efektivitas Penegakan Hukum)",
      "Studi Perbandingan Hukum (Comparative Law Approach)",
    ],
    structureNotes: "Hukum TIDAK menggunakan 'Variabel X & Y' atau hipotesis statistik. BAB III berisi Jenis Penelitian, Pendekatan, Sumber Bahan Hukum (Primer/Sekunder/Tersier), dan Teknik Analisis Silogisme Deduktif.",
    examinerFocusPoints: [
      "Apa bahan hukum primer yang menjadi dasar gugatan/kajian Anda?",
      "Bagaimana pertentangan norma hukum (ketiadaan norma/kekaburan norma) yang Anda temukan?",
      "Apakah rekomendasi Anda dapat diimplementasikan dalam revisi regulasi hukum nasional?",
    ],
  },

  fpsi: {
    id: "fpsi",
    name: "Fakultas Psikologi",
    shortName: "Psikologi (FPsi)",
    facultyGroup: "Ilmu Perilaku & Manusia",
    epistemologyTone: "Psikometri terstandar, operasionalisasi konstruk psikologis, pengujian validitas isi dan konstruk, adaptasi skala, dan analisis hubungan antar variabel psikologis.",
    nomenclature: [
      "Konstruk Psikologis",
      "Adaptasi Alat Ukur / Skala Psikologis",
      "Validitas Isi (Aiken's V)",
      "Reliabilitas Konsistensi Internal (Cronbach's Alpha / McDonald's Omega)",
      "Confirmatory Factor Analysis (CFA)",
      "Variabel Prediktor & Kriteria",
      "Regresi Linier & Korelasi Pearson",
      "Informed Consent Psikologis & Kode Etik HIMPSI",
      "Self-Efficacy, Burnout, Resiliensi",
      "Skala Model Likert / Semantic Differential",
    ],
    standardCitation: "APA 7th Edition",
    sampleTitles: [
      "Hubungan Antara Dukungan Sosial dan Self-Efficacy Terhadap Tingkat Burnout pada Mahasiswa Tingkat Akhir yang Menyusun Skripsi",
      "Peran Regulasi Emosi Sebagai Mediator Pengaruh Stres Akademik Terhadap Prokrastinasi Akademik Mahasiswa",
      "Pengaruh Work-Life Balance Terhadap Organizational Citizenship Behavior dengan Kepuasan Kerja Sebagai Variabel Intervening",
    ],
    recommendedMethodologies: [
      "Kuantitatif Korelasional Psikometri",
      "Kuantitatif Regresi Berganda / Model Mediasi",
      "Kualitatif Fenomenologis Berbasis IPA (Interpretative Phenomenological Analysis)",
    ],
    structureNotes: "Penulisan sitasi dan tabel sangat ketat mengacu pada APA Publication Manual 7th Edition. BAB III wajib menjelaskan proses adaptasi skala/alat ukur dan koefisien reliabilitasnya.",
    examinerFocusPoints: [
      "Bagaimana proses adaptasi bahasa dan uji validitas isi skala psikologi Anda?",
      "Apakah konstruk psikologis yang Anda teliti memiliki landasan teori yang kokoh?",
      "Bagaimana kontrol bias respons sosial (social desirability bias) pada partisipan?",
    ],
  },

  fisip: {
    id: "fisip",
    name: "Fakultas Ilmu Sosial dan Ilmu Politik / Ilmu Budaya / Komunikasi (FISIP / FIB)",
    shortName: "Sosial & Politik (FISIP)",
    facultyGroup: "Sosial & Humaniora",
    epistemologyTone: "Kedalaman interpretif, konstruktivisme sosial, analisis wacana kritis, relasi kuasa, habitus, interaksionisme simbolik, dan pemahaman mendalam atas realitas sosial informan.",
    nomenclature: [
      "Pendekatan Kualitatif Interpretif",
      "Analisis Wacana Kritis (Critical Discourse Analysis)",
      "Triangulasi Sumber, Metode, dan Teori",
      "Penentuan Informan Purposive & Snowball",
      "Relasi Kuasa & Hegemoni",
      "Interaksionisme Simbolik",
      "Konstruksi Realitas Sosial",
      "Analisis Tematik / Analisis Naratif",
      "Fenomenologi",
      "Member Checking & Kredibilitas Data (Trustworthiness)",
    ],
    standardCitation: "APA 7th Edition",
    sampleTitles: [
      "Konstruksi Identitas Budaya Generasi Muda Melalui Penggunaan Bahasa Gaul di Media Sosial TikTok: Studi Fenomenologi",
      "Analisis Wacana Kritis Pemberitaan Kebijakan Subsidi Energi pada Media Daring Nasional",
      "Strategi Komunikasi Pemasaran Politik Calon Anggota Legislatif Dalam Membangun Personal Branding pada Pemilu",
    ],
    recommendedMethodologies: [
      "Kualitatif Fenomenologi / Etnografi",
      "Kualitatif Analisis Wacana Kritis (Fairclough / Teun A. van Dijk)",
      "Studi Kasus Eksplanatori (Robert K. Yin)",
    ],
    structureNotes: "Bukan menguji hipotesis angka, melainkan eksplorasi makna mendalam. BAB III menekankan teknik penentuan informan dan uji keabsahan data kualitatif (derajat kepercayaan/kredibilitas).",
    examinerFocusPoints: [
      "Bagaimana Anda membuktikan bahwa interpretasi Anda terbebas dari bias subjektivitas peneliti?",
      "Bagaimana proses triangulasi data yang Anda jalankan di lapangan?",
      "Mengapa memilih informan kunci tersebut dan apa kriteria kejenuhan data (data saturation)?",
    ],
  },

  fmipa: {
    id: "fmipa",
    name: "Fakultas Matematika dan Ilmu Pengetahuan Alam / Pertanian (FMIPA / FP)",
    shortName: "Sains & Pertanian (FMIPA)",
    facultyGroup: "Sains Murni & Hayati",
    epistemologyTone: "Eksperimen laboratorium murni, perancangan percobaan (RAL / RAK), kontrol variabel lingkungan, analisis biokimia/fisika/matematika murni, dan uji beda perlakuan.",
    nomenclature: [
      "Rancangan Acak Lengkap (RAL) / Rancangan Acak Kelompok (RAK)",
      "Uji Lanjut DMRT (Duncan's Multiple Range Test) / BNT",
      "Konsentrasi & Dosis Perlakuan",
      "Spektrofotometri / Kromatografi",
      "Morfologi & Fisiologi Tanaman",
      "Analisis Varian (ANOVA Satu Arah / Dua Arah)",
      "Kadar Air, pH, dan Daya Hantar",
      "Variabel Bebas Perlakuan vs Kontrol",
      "Replikasi & Ulangan Sampel",
      "Koefisien Keragaman (KK)",
    ],
    standardCitation: "APA 7th Edition",
    sampleTitles: [
      "Pengaruh Konsentrasi Pupuk Organik Cair Limbah Rumah Tangga Terhadap Pertumbuhan dan Hasil Tanaman Selada (Lactuca sativa L.)",
      "Uji Efektivitas Ekstrak Daun Sirih Sebagai Biopestisida Alami Dalam Mengendalikan Hama Ulat Daun",
      "Sintesis dan Karakterisasi Nanopartikel Perak Menggunakan Bioreduktor Ekstrak Tanaman Herbal",
    ],
    recommendedMethodologies: [
      "Kuantitatif Eksperimen Laboratorium / Lapangan (RAL)",
      "Rancangan Percobaan Faktorial (RAKF)",
      "Kuantitatif Pemodelan Matematika",
    ],
    structureNotes: "BAB III harus merinci tata letak perlakuan percobaan, jumlah ulangan, alat dan bahan laboratorium, serta model matematis ANOVA. BAB IV menyajikan kurva respon dan tabel uji lanjut DMRT/Tukey.",
    examinerFocusPoints: [
      "Bagaimana Anda memastikan kondisi lingkungan selama perlakuan homogen dan terkontrol?",
      "Berapa kali ulangan yang dilakukan untuk menjamin replikasi ilmiah?",
      "Apa mekanisme biologis/kimiawi yang menjelaskan mengapa perlakuan P3 memberikan hasil tertinggi?",
    ],
  },
};

/**
 * Helper to match input faculty string to the most relevant faculty profile
 */
export function detectFacultyProfile(facultyName = "", departmentName = ""): FacultyProfile {
  const combined = `${facultyName} ${departmentName}`.toLowerCase();

  if (
    combined.includes("informatik") ||
    combined.includes("komputer") ||
    combined.includes("sistem informasi") ||
    combined.includes("teknik elektro") ||
    combined.includes("software") ||
    combined.includes("sains data") ||
    combined.includes("data science")
  ) {
    return FACULTY_PROFILES.fasilkom;
  }

  if (
    combined.includes("ekonomi") ||
    combined.includes("bisnis") ||
    combined.includes("manajemen") ||
    combined.includes("akuntansi") ||
    combined.includes("feb") ||
    combined.includes("keuangan") ||
    combined.includes("marketing")
  ) {
    return FACULTY_PROFILES.feb;
  }

  if (
    combined.includes("guru") ||
    combined.includes("pendidikan") ||
    combined.includes("fkip") ||
    combined.includes("tarbiyah") ||
    combined.includes("fip") ||
    combined.includes("pgsd") ||
    combined.includes("pembelajaran")
  ) {
    return FACULTY_PROFILES.fkip;
  }

  if (
    combined.includes("sehat") ||
    combined.includes("perawat") ||
    combined.includes("dokter") ||
    combined.includes("farmasi") ||
    combined.includes("kebidanan") ||
    combined.includes("fkm") ||
    combined.includes("fikes") ||
    combined.includes("klinis")
  ) {
    return FACULTY_PROFILES.fikes;
  }

  if (
    combined.includes("hukum") ||
    combined.includes("pidana") ||
    combined.includes("perdata") ||
    combined.includes("fh") ||
    combined.includes("tata negara")
  ) {
    return FACULTY_PROFILES.fh;
  }

  if (
    combined.includes("psikolog") ||
    combined.includes("fpsi") ||
    combined.includes("perilaku")
  ) {
    return FACULTY_PROFILES.fpsi;
  }

  if (
    combined.includes("tani") ||
    combined.includes("mipa") ||
    combined.includes("biologi") ||
    combined.includes("kimia") ||
    combined.includes("fisika") ||
    combined.includes("matematika")
  ) {
    return FACULTY_PROFILES.fmipa;
  }

  if (
    combined.includes("sosial") ||
    combined.includes("politik") ||
    combined.includes("komunikasi") ||
    combined.includes("fisip") ||
    combined.includes("budaya") ||
    combined.includes("sosiolog") ||
    combined.includes("hubungan internasional")
  ) {
    return FACULTY_PROFILES.fisip;
  }

  // Default fallback to Fasilkom/Teknik if unspecified
  return FACULTY_PROFILES.fasilkom;
}
