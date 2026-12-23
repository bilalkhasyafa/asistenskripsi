export interface ChapterGuideline {
  id: string;
  title: string;
  purpose: string;
  standardSubChapters: { code: string; title: string; explanation: string; tips: string }[];
  keyRules: string[];
  commonMistakes: string[];
  examinerFocus: string[];
}

export const ACADEMIC_STANDARDS = {
  formatting: {
    paperSize: "A4 (21.0 x 29.7 cm), HVS 80 gram",
    margins: {
      left: "4 cm (untuk penjilidan)",
      top: "4 cm",
      right: "3 cm",
      bottom: "3 cm",
    },
    typography: {
      fontFamily: "Times New Roman (Standar Baku Nasional)",
      bodySize: "12 pt",
      heading1Size: "14 pt (Kapital, Bold, Center)",
      heading2Size: "12 pt (Bold, Align Left, Title Case)",
      heading3Size: "12 pt (Bold, Align Left, Sentence Case)",
      lineSpacing: "1.5 spasi (Naskah Resmi) / 2.0 spasi (Koreksi Bimbingan)",
      paragraphIndent: "1 cm (5-7 ketukan dari margin kiri)",
      alignment: "Justify (Rata Kiri dan Rata Kanan)",
    },
    pageNumbering: {
      preliminary: "Angka Romawi kecil (i, ii, iii, iv...) diletakkan di tengah bawah halaman.",
      mainBody: "Angka Arab (1, 2, 3...) diletakkan di sudut kanan atas, KECUALI halaman pertama setiap bab baru yang diletakkan di tengah bawah.",
    },
  },
  citationStyle: "APA Style 7th Edition (Standar Ilmu Sosial & Terapan) / IEEE (Standar Rekayasa & Informatika)",
};

export const CHAPTER_GUIDELINES: Record<string, ChapterGuideline> = {
  bab1: {
    id: "bab1",
    title: "BAB I: PENDAHULUAN",
    purpose: "Menjelaskan pondasi ilmiah mengapa penelitian ini penting, mendesak untuk diteliti, dan apa kontribusi konkritnya.",
    standardSubChapters: [
      {
        code: "1.1",
        title: "Latar Belakang Masalah",
        explanation: "Penyusunan alur berpikir piramida terbalik: Dimulai dari kondisi ideal/das sollen (norma/teori/standar nasional), menuju kondisi riil/das sein (data empiris masalah di lapangan), diakhiri dengan research gap (kesenjangan riset) dan penegasan urgensi solusi.",
        tips: "Wajib menyertakan data prasurvei atau statistik riil 1-3 tahun terakhir. Jangan hanya opini!",
      },
      {
        code: "1.2",
        title: "Identifikasi dan Batasan Masalah",
        explanation: "Memetakan berbagai faktor penyebab timbulnya masalah (identifikasi), lalu menetapkan batasan ruang lingkup riset agar fokus, terarah, dan dapat diselesaikan tepat waktu.",
        tips: "Batasan masalah meliputi lokus, subjek penelitian, periode waktu, dan variabel spesifik yang diteliti.",
      },
      {
        code: "1.3",
        title: "Rumusan Masalah",
        explanation: "Pertanyaan penelitian (research questions) yang spesifik, terukur, dan operasional yang akan dijawab tuntas pada BAB IV dan disimpulkan di BAB V.",
        tips: "Gunakan kata tanya: 'Bagaimana...', 'Sejauh mana...', atau 'Apakah terdapat pengaruh...'. Hindari pertanyaan tertutup.",
      },
      {
        code: "1.4",
        title: "Tujuan Penelitian",
        explanation: "Pernyataan deklaratif sasaran yang ingin dicapai. Jumlah dan substansi tujuan penelitian WAJIB sinkron satu banding satu dengan rumusan masalah.",
        tips: "Gunakan kata kerja operasional: 'Menganalisis...', 'Merancang dan membangun...', 'Menguji signifikansi...'",
      },
      {
        code: "1.5",
        title: "Manfaat Penelitian",
        explanation: "Kontribusi nyata hasil penelitian yang dipilah menjadi Manfaat Teoritis (pengembangan ilmu pengetahuan) dan Manfaat Praktis (bagi organisasi, institusi, dan masyarakat).",
        tips: "Tuliskan secara spesifik pihak-pihat yang diuntungkan oleh hasil penelitian ini.",
      },
    ],
    keyRules: [
      "Awali paragraf pertama langsung pada esensi topik, hindari kalimat klise seperti 'Seiring perkembangan zaman yang semakin pesat'.",
      "Kutip sekurang-kurangnya 3 artikel jurnal bereputasi terbaru (maksimal 5 tahun terakhir).",
      "Konsistensi vertikal: Setiap butir rumusan masalah harus memiliki padanan tujuan penelitian.",
    ],
    commonMistakes: [
      "Latar belakang miskin data riil, hanya berisi asumsi pribadi mahasiswa.",
      "Rumusan masalah tidak operasional atau melenceng dari judul skripsi.",
      "Tujuan penelitian tidak konsisten jumlahnya dengan rumusan masalah.",
    ],
    examinerFocus: [
      "Mengapa penelitian ini harus dilakukan sekarang di tempat ini?",
      "Apa bedanya penelitian Anda dengan skripsi-skripsi sebelumnya?",
      "Mana bukti otentik bahwa fenomena masalah tersebut benar-benar terjadi di lapangan?",
    ],
  },
  bab2: {
    id: "bab2",
    title: "BAB II: TINJAUAN PUSTAKA / LANDASAN TEORI",
    purpose: "Membangun landasan ilmiah, peta teori (literature review matrix), dan kerangka berpikir yang menghubungkan variabel atau konsep penelitian.",
    standardSubChapters: [
      {
        code: "2.1",
        title: "Kajian Teori (Grand, Middle, & Applied Theory)",
        explanation: "Pembahasan mendalam konsep-konsep kunci dan variabel penelitian dari para ahli terkemuka di bidangnya.",
        tips: "Bahas definisi dari beberapa pakar, lalu simpulkan sintesis menurut peneliti sendiri.",
      },
      {
        code: "2.2",
        title: "Penelitian Terdahulu yang Relevan",
        explanation: "Telaah 5-10 artikel jurnal nasional (SINTA) dan internasional (Scopus) yang serupa, disajikan dalam bentuk matriks komparasi (Nama Peneliti, Tahun, Judul, Metode, Hasil, Perbedaan).",
        tips: "Tegaskan 'Positioning' penelitian Anda: apa yang Anda kembangkan atau modifikasi dari riset-riset tersebut.",
      },
      {
        code: "2.3",
        title: "Kerangka Berpikir / Kerangka Konseptual",
        explanation: "Visualisasi diagramatis hubungan antar-variabel atau alur kerja solusi beserta narasi penjelasan hubungan sebab-akibat.",
        tips: "Buatkan bagan alur yang jelas dengan anak panah keterkaitan antar konsep.",
      },
      {
        code: "2.4",
        title: "Hipotesis Penelitian (Kuantitatif) / Pertanyaan Penelitian (Kualitatif)",
        explanation: "Dugaan sementara yang diturunkan secara logis dari kajian teori dan penelitian terdahulu yang siap diuji secara empiris.",
        tips: "Format hipotesis: H0 (tidak terdapat pengaruh/hubungan) dan Ha (terdapat pengaruh positif dan signifikan).",
      },
    ],
    keyRules: [
      "Hindari mengutip dari blogspot, wikipedia, skripsi lama yang tidak dipublikasi, atau buku diktat yang sudah usang.",
      "Rujukan buku teks maksimal 10 tahun terakhir; rujukan artikel jurnal maksimal 5 tahun terakhir.",
      "Gunakan teknik parafrase untuk mencegah skor kemiripan Turnitin melebihi batas toleransi (biasanya max 20-25%).",
    ],
    commonMistakes: [
      "Hanya 'copy-paste' kumpulan definisi tanpa adanya sintesis dan benang merah.",
      "Kerangka berpikir tidak mencerminkan rumusan masalah.",
      "Penelitian terdahulu hanya dicantumkan tanpa dijelaskan apa perbedaan spesifiknya.",
    ],
    examinerFocus: [
      "Mengapa Anda menggunakan teori dari tokoh X dan bukan tokoh Y?",
      "Bagaimana dasar teoritis penurunan hipotesis 1 ke hipotesis 2?",
      "Berapa persen referensi primer (jurnal) yang Anda gunakan?",
    ],
  },
  bab3: {
    id: "bab3",
    title: "BAB III: METODOLOGI PENELITIAN",
    purpose: "Menjelaskan resep ilmiah bagaimana data diperoleh, diukur, diuji validitasnya, dan dianalisis sehingga hasilnya dapat dipertanggungjawabkan (replicable).",
    standardSubChapters: [
      {
        code: "3.1",
        title: "Jenis dan Desain Penelitian",
        explanation: "Penjelasan paradigma riset (Kuantitatif/Kualitatif/R&D) serta desain spesifiknya (Eksplanatori, Deskriptif, Eksperimen Semu, Prototyping, dll).",
        tips: "Kutip rujukan metodologi terpercaya (misal: Sugiyono, Creswell, Sekaran & Bougie, Pressman).",
      },
      {
        code: "3.2",
        title: "Waktu dan Tempat Penelitian",
        explanation: "Lokus penelitian, profil singkat lokasi, serta rincian timeline tahapan pelaksanaan riset.",
        tips: "Sertakan tabel jadwal riset (Gantt Chart) dari penyusunan proposal hingga sidang.",
      },
      {
        code: "3.3",
        title: "Populasi dan Sampel (Subjek / Informan Penelitian)",
        explanation: "Karakteristik populasi sasaran, teknik penentuan ukuran sampel (rumus Slovin / Roscoe / Hair et al.), dan teknik sampling (Probability vs Non-Probability).",
        tips: "Jelaskan alasan memilih teknik sampling tertentu (misal: Purposive Sampling karena kriteria khusus informan).",
      },
      {
        code: "3.4",
        title: "Definisi Operasional Variabel (DOV)",
        explanation: "Tabel matriks operasionalisasi variabel yang memuat: Nama Variabel, Konsep Variabel, Dimensi, Indikator, dan Skala Pengukuran (Likert 1-5 / Guttman / Rasio).",
        tips: "Setiap butir kuesioner pada instrumen WAJIB berasal dari indikator yang ada di tabel DOV ini.",
      },
      {
        code: "3.5",
        title: "Teknik Pengumpulan Data & Uji Instrumen",
        explanation: "Metode perolehan data (Kuesioner, Observasi, Wawancara Mendalam, Studi Dokumentasi) serta pengujian Validitas (Product Moment Pearson / CFA) dan Reliabilitas (Cronbach's Alpha > 0.60).",
        tips: "Jelaskan uji coba instrumen pada 30 responden awal sebelum disebar ke sampel utama.",
      },
      {
        code: "3.6",
        title: "Teknik Analisis Data",
        explanation: "Langkah-langkah pengolahan data: Uji Statistik Deskriptif, Uji Asumsi Klasik (Normalitas, Multikolinearitas, Heteroskedastisitas), dan Uji Hipotesis (Regresi / t-test / F-test / R² / SEM).",
        tips: "Pastikan rumus statistik sesuai dengan jenis data dan hipotesis yang diajukan.",
      },
    ],
    keyRules: [
      "Metodologi harus spesifik untuk penelitian Anda, bukan sekadar memindahkan bab buku metodologi penelitian.",
      "Kriteria inklusi dan eksklusi sampel harus transparan.",
      "Penjelasan rumus statistik harus disertai kriteria penerimaan/penolakan hipotesis (Sig < 0.05).",
    ],
    commonMistakes: [
      "Ukuran sampel tidak memiliki dasar perhitungan ilmiah.",
      "Instrumen kuesioner tidak memiliki korelasi langsung dengan indikator variabel.",
      "Lupa menjelaskan uji asumsi klasik pada analisis regresi parametrik.",
    ],
    examinerFocus: [
      "Berapa populasi Anda dan bagaimana Anda menentukan jumlah sampel 100 orang?",
      "Bagaimana Anda membuktikan instrumen penelitian Anda valid dan reliabel?",
      "Jika data Anda tidak berdistribusi normal, apa tindakan koreksi yang Anda ambil?",
    ],
  },
  bab4: {
    id: "bab4",
    title: "BAB IV: HASIL PENELITIAN DAN PEMBAHASAN",
    purpose: "Jantung dari skripsi: Memaparkan temuan empiris secara objektif dan menganalisis secara kritis mengapa temuan tersebut terjadi dengan mengaitkannya ke teori BAB II.",
    standardSubChapters: [
      {
        code: "4.1",
        title: "Gambaran Umum Objek Penelitian",
        explanation: "Deskripsi singkat profil instansi, demografi responden (jenis kelamin, usia, tingkat pendidikan, lama kerja), dan karakteristik subjek riset.",
        tips: "Sajikan dalam tabel ringkas dan diagram persentase yang mudah dibaca.",
      },
      {
        code: "4.2",
        title: "Deskripsi Data dan Hasil Pengujian Statistik / Temuan",
        explanation: "Penyajian nilai mean, standar deviasi, hasil uji asumsi klasik, tabel koefisien regresi, nilai F, nilai t hitung, dan nilai koefisien determinasi (R²).",
        tips: "Beri interpretasi kalimat di bawah setiap tabel, jangan biarkan tabel berdiri sendiri tanpa penjelasan.",
      },
      {
        code: "4.3",
        title: "Pembahasan Hasil Penelitian (Komparasi & Sintesis Ilmiah)",
        explanation: "Sub-bab paling krusial: Membahas setiap temuan hipotesis. Mengapa hipotesis diterima/ditolak? Teori siapa yang mendukung temuan ini? Riset terdahulu siapa yang sejalan atau bertentangan?",
        tips: "Wajib mengaitkan kembali temuan dengan teori BAB II. Jangan hanya mengulang angka statistik!",
      },
      {
        code: "4.4",
        title: "Keterbatasan Penelitian",
        explanation: "Kelemahan atau batasan objektif yang dihadapi selama riset (misal: keterbatasan jumlah sampel, instrumen self-report, faktor waktu).",
        tips: "Jujur atas keterbatasan menunjukkan kematangan akademis seorang peneliti.",
      },
    ],
    keyRules: [
      "Tiap tabel harus diberi nomor dan judul di atas tabel (misal: Tabel 4.1 Distribusi Responden).",
      "Tiap gambar/grafik harus diberi nomor dan judul di bawah gambar (misal: Gambar 4.1 Grafik Normalitas).",
      "Pembahasan tidak boleh sekadar membaca tabel, melainkan harus mendiskusikan implikasi ilmiah temuan.",
    ],
    commonMistakes: [
      "Sub-bab pembahasan hanya menyalin ulang angka-angka dari sub-bab hasil tanpa analisis mendalam.",
      "Tidak ada kaitan antara pembahasan hasil dengan literatur bab II.",
      "Format penomoran tabel dan gambar tidak konsisten.",
    ],
    examinerFocus: [
      "Mengapa hipotesis ke-2 Anda ditolak? Apa faktor empiris yang menyebabkannya?",
      "Apakah temuan Anda konsisten dengan penelitian terdahulu yang Anda kutip di BAB II?",
      "Apa kontribusi ilmiah paling signifikan dari temuan penelitian ini?",
    ],
  },
  bab5: {
    id: "bab5",
    title: "BAB V: KESIMPULAN DAN SARAN",
    purpose: "Menyimpulkan seluruh jawaban atas rumusan masalah dan memberikan rekomendasi praktis serta teoritis yang berharga untuk masa depan.",
    standardSubChapters: [
      {
        code: "5.1",
        title: "Kesimpulan",
        explanation: "Jawaban ringkas, padat, dan tuntas atas setiap rumusan masalah yang diajukan di BAB I berdasarkan fakta temuan di BAB IV.",
        tips: "Jika ada 3 rumusan masalah, maka buat 3 poin kesimpulan yang menjawab tepat secara berurutan.",
      },
      {
        code: "5.2",
        title: "Implikasi Penelitian",
        explanation: "Dampak teoritis terhadap perkembangan keilmuan dan implikasi manajerial/kebijakan bagi praktisi.",
        tips: "Gambarkan bagaimana hasil riset ini mengubah cara pandang atau alur kerja operasional.",
      },
      {
        code: "5.3",
        title: "Saran",
        explanation: "Rekomendasi konkret dan aplikatif yang ditujukan kepada: (1) Objek/Instansi penelitian untuk perbaikan kinerja, dan (2) Peneliti selanjutnya untuk pengembangan variabel/metode baru.",
        tips: "Hindari saran yang normatif atau mengambang (misal: 'Semoga pimpinan lebih baik lagi'). Buat saran berbasis data temuan indikator terendah!",
      },
    ],
    keyRules: [
      "Kesimpulan BUKAN ringkasan bab IV, melainkan intisari temuan yang menjawab rumusan masalah.",
      "Saran harus realistis (dapat dieksekusi) dan lahir langsung dari kelemahan/indikator terendah yang ditemukan.",
      "Hindari memunculkan data atau teori baru yang sebelumnya tidak pernah dibahas di bab-bab terdahulu.",
    ],
    commonMistakes: [
      "Kesimpulan tidak menjawab rumusan masalah yang diajukan di BAB I.",
      "Saran terlalu umum, klise, dan tidak memiliki kaitan langsung dengan hasil riset.",
      "Jumlah butir kesimpulan tidak sinkron dengan rumusan masalah.",
    ],
    examinerFocus: [
      "Apakah butir kesimpulan pertama Anda benar-benar menjawab rumusan masalah ke-1?",
      "Bagaimana instansi sasaran dapat merealisasikan saran yang Anda buat di poin 2?",
      "Jika penelitian ini dilanjutkan ke jenjang S2, saran apa yang paling penting untuk diteliti?",
    ],
  },
};
