import React, { useState } from "react";
import { X, BookOpen, Check, Layers, FileText, CheckCircle2, AlertCircle } from "lucide-react";
import { ACADEMIC_STANDARDS, CHAPTER_GUIDELINES } from "../data/standardGuidelines.ts";

interface StandardsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const StandardsModal: React.FC<StandardsModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<"layout" | "bab_breakdown" | "language" | "citations">("layout");

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-400 flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Pedoman Standar Baku Skripsi Indonesia
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Kaidah Penulisan Karya Ilmiah Perguruan Tinggi Berdasarkan Standar Kemendikbudristek & Universitas
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-1 px-6 py-2 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs overflow-x-auto">
          <button
            onClick={() => setActiveTab("layout")}
            className={`px-3 py-1.5 font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === "layout"
                ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-300"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            Margin & Format Kertas
          </button>
          <button
            onClick={() => setActiveTab("bab_breakdown")}
            className={`px-3 py-1.5 font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === "bab_breakdown"
                ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-300"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            Sistematika BAB I s/d BAB V
          </button>
          <button
            onClick={() => setActiveTab("language")}
            className={`px-3 py-1.5 font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === "language"
                ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-300"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            Kaidah EYD V & Bahasa Ilmiah
          </button>
          <button
            onClick={() => setActiveTab("citations")}
            className={`px-3 py-1.5 font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === "citations"
                ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-300"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            Sitasi APA 7th & Anti-Plagiasi
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          {activeTab === "layout" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs uppercase tracking-wider">
                    Ukuran Kertas & Margin Baku
                  </h3>
                  <div className="space-y-1.5">
                    <div><strong>Ukuran Kertas:</strong> A4 (21.0 x 29.7 cm), HVS 80 gram</div>
                    <div><strong>Margin Kiri (Left):</strong> 4 cm (ruang penjilidan hardcover)</div>
                    <div><strong>Margin Atas (Top):</strong> 4 cm</div>
                    <div><strong>Margin Kanan (Right):</strong> 3 cm</div>
                    <div><strong>Margin Bawah (Bottom):</strong> 3 cm</div>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs uppercase tracking-wider">
                    Tipografi & Spasi
                  </h3>
                  <div className="space-y-1.5">
                    <div><strong>Jenis Huruf:</strong> Times New Roman (Standar Nasional)</div>
                    <div><strong>Ukuran Isi Teks:</strong> 12 pt</div>
                    <div><strong>Ukuran Judul Bab:</strong> 14 pt, Bold, Huruf Kapital, Tengah</div>
                    <div><strong>Spasi Antar Baris:</strong> 1.5 spasi (Resmi) / 2.0 spasi (Koreksi)</div>
                    <div><strong>Awal Paragraf:</strong> Indentasi 1 cm (5-7 ketukan)</div>
                    <div><strong>Perataan:</strong> Justify (Rata Kiri dan Rata Kanan)</div>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-xl space-y-2">
                <h3 className="font-bold text-emerald-950 dark:text-emerald-200 text-xs">
                  Aturan Penomoran Halaman:
                </h3>
                <ul className="space-y-1 list-disc ml-5 text-emerald-950 dark:text-emerald-200/90">
                  <li><strong>Bagian Awal</strong> (Judul, Pengesahan, Abstrak, Daftar Isi): Menggunakan angka romawi kecil (i, ii, iii...) di tengah bawah halaman.</li>
                  <li><strong>Bagian Utama</strong> (Mulai BAB I sampai BAB V dan Daftar Pustaka): Menggunakan angka arab (1, 2, 3...) di sudut kanan atas.</li>
                  <li><strong>Halaman Awal Bab Baru:</strong> Nomor halaman diletakkan di tengah bawah halaman, baru kemudian halaman berikutnya di sudut kanan atas.</li>
                </ul>
              </div>
            </div>
          )}

          {activeTab === "bab_breakdown" && (
            <div className="space-y-4">
              {Object.values(CHAPTER_GUIDELINES).map((g) => (
                <div key={g.id} className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900 dark:text-slate-100 text-xs">{g.title}</h4>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 text-xs">{g.purpose}</p>
                  <div className="pt-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">Sub-Bab Wajib:</span>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                      {g.standardSubChapters.map((s, idx) => (
                        <div key={idx} className="bg-white dark:bg-slate-900 p-2 rounded border border-slate-200 dark:border-slate-700">
                          <strong>{s.code} {s.title}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === "language" && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl space-y-3">
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs uppercase tracking-wider">
                  Kaidah Ragam Bahasa Ilmiah (PUEBI / EYD V)
                </h3>
                <div className="space-y-2">
                  <div className="p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg">
                    <strong>1. Hindari Kata Ganti Orang Pertama:</strong>
                    <div className="text-red-600 dark:text-rose-400 line-through">"Saya melakukan wawancara dengan manajer..."</div>
                    <div className="text-emerald-800 dark:text-emerald-400">"Wawancara dilakukan oleh peneliti dengan manajer..."</div>
                  </div>

                  <div className="p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg">
                    <strong>2. Penggunaan Kata Penghubung Antar-Kalimat:</strong>
                    <p className="text-slate-600 dark:text-slate-300 text-[11px]">
                      Gunakan kata transisi logis: <em>"Oleh karena itu", "Di samping itu", "Sebaliknya", "Namun demikian"</em>. Jangan mengawali kalimat dengan kata <em>"Dan", "Atau", "Sehingga"</em>.
                    </p>
                  </div>

                  <div className="p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg">
                    <strong>3. Penulisan Istilah Asing:</strong>
                    <p className="text-slate-600 dark:text-slate-300 text-[11px]">
                      Seluruh istilah asing yang belum diserap ke dalam KBBI wajib dicetak <em>miring (italic)</em>, seperti <em>black-box testing, agile methodology, return on investment</em>.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "citations" && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2">
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs uppercase tracking-wider">
                  Standar Sitasi APA Style 7th Edition
                </h3>
                <div className="space-y-2">
                  <div>
                    <strong>Satu Penulis:</strong> (Sugiyono, 2022) atau Menurut Sugiyono (2022)...
                  </div>
                  <div>
                    <strong>Dua Penulis:</strong> (Pressman & Maxim, 2020) atau Menurut Pressman dan Maxim (2020)...
                  </div>
                  <div>
                    <strong>Tiga Penulis atau Lebih:</strong> (Bangor et al., 2009) atau Menurut Bangor dkk. (2009)...
                  </div>
                </div>
              </div>

              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-xl space-y-2 text-emerald-950 dark:text-emerald-200">
                <h3 className="font-bold text-xs flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-800 dark:text-emerald-400" />
                  Kiat Bebas Plagiasi Turnitin (Similarity &lt; 20%):
                </h3>
                <p>
                  Gunakan teknik <strong>parafrase ide</strong>: Baca satu paragraf teori, pahami esensinya, lalu tuliskan kembali menggunakan kalimat dan struktur kalimat Anda sendiri dengan tetap menyertakan sitasi sumber aslinya.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            Tutup Pedoman
          </button>
        </div>
      </div>
    </div>
  );
};
