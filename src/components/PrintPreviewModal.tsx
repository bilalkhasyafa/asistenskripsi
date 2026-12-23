import React from "react";
import { X, Printer, FileDown, BookOpen, Lock } from "lucide-react";
import { ThesisProject } from "../types/thesis.ts";
import {
  renderAcademicMarkdownBlocks,
  renderInlineAcademicMarkdown,
} from "../utils/academicMarkdownPreview.tsx";

interface PrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ThesisProject;
  onExportDocx: () => void;
  isExportingDocx: boolean;
  canExport: boolean;
  onRequireUpgrade: (reason: string) => void;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  isOpen,
  onClose,
  project,
  onExportDocx,
  isExportingDocx,
  canExport,
  onRequireUpgrade,
}) => {
  if (!isOpen) return null;

  const handlePrint = () => {
    if (!canExport) {
      onClose();
      onRequireUpgrade(
        "Fitur Cetak & Simpan PDF tidak tersedia pada paket Uji Coba Gratis. Upgrade ke paket Reguler (Rp 99.000) atau VIP (Rp 199.000) untuk membuka seluruh fitur unduhan."
      );
      return;
    }
    window.print();
  };

  const chapterKeys = ["bab1", "bab2", "bab3", "bab4", "bab5"];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 dark:bg-black/80 backdrop-blur-xs">
      <div className="bg-slate-100 dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-300 dark:border-slate-800">
        {/* Top Control Bar (Hidden during print) */}
        <div className="no-print flex items-center justify-between px-6 py-3.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-emerald-800 dark:text-emerald-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Pratinjau Naskah Lengkap Skripsi (Standar Baku A4)
              </h2>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Format: Times New Roman 12pt · Spasi 1.5 · Margin 4-4-3-3 cm
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onExportDocx}
              disabled={isExportingDocx}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg transition-colors disabled:opacity-50"
            >
              {canExport ? (
                <FileDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              )}
              <span>{isExportingDocx ? "Memproses..." : "Unduh DOCX"}</span>
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-800 dark:bg-emerald-700 hover:bg-emerald-900 dark:hover:bg-emerald-600 rounded-lg transition-colors shadow-xs"
            >
              {canExport ? (
                <Printer className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>Cetak / Simpan PDF</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ml-2"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Document Container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 md:p-10 bg-slate-200/80 dark:bg-slate-950 print:bg-white">
          {/* Virtual Paper Sheet */}
          <div className="mx-auto w-full max-w-[760px] bg-white dark:bg-slate-900 print:bg-white academic-page font-academic text-slate-900 dark:text-slate-100 print:text-black text-sm pt-12 pb-10 pl-12 pr-9 sm:pt-16 sm:pb-12 sm:pl-16 sm:pr-12 space-y-12 border border-slate-300 dark:border-slate-800">
            {/* COVER PAGE */}
            <div className="text-center space-y-8 min-h-[750px] flex flex-col justify-between pt-6">
              <div className="space-y-4">
                <h1 className="text-lg md:text-xl font-bold uppercase tracking-wide leading-snug">
                  {project.title}
                </h1>
                <div className="text-base font-bold tracking-widest pt-4">
                  SKRIPSI
                </div>
                <p className="text-xs max-w-md mx-auto pt-2 leading-relaxed">
                  Diajukan untuk Memenuhi Salah Satu Syarat Meraih Gelar{" "}
                  {project.degree.includes("S2") ? "Magister" : "Sarjana"} Pada
                  Program Studi {project.department}
                </p>
              </div>

              {/* Logo Placeholder */}
              <div className="my-8 flex justify-center">
                <div className="w-24 h-24 border-2 border-dashed border-slate-400 dark:border-slate-600 rounded-full flex items-center justify-center text-[10px] text-slate-400 dark:text-slate-500 font-sans uppercase tracking-wider text-center p-2">
                  [Logo Universitas]
                </div>
              </div>

              <div className="space-y-6">
                <div>
                  <div className="text-xs">Oleh:</div>
                  <div className="font-bold text-sm uppercase mt-1">
                    {project.studentName}
                  </div>
                  <div className="text-xs font-mono">NIM. {project.studentId}</div>
                </div>

                <div className="space-y-1 font-bold text-xs uppercase tracking-wider pt-6">
                  <div>FAKULTAS {project.faculty.toUpperCase()}</div>
                  <div>UNIVERSITAS {project.university.toUpperCase()}</div>
                  <div>TAHUN {project.academicYear}</div>
                </div>
              </div>
            </div>

            {/* PAGE BREAK: LEMBAR PENGESAHAN */}
            <div className="border-t-2 border-slate-200 dark:border-slate-800 pt-10 space-y-6 text-xs">
              <h2 className="text-center font-bold text-base uppercase">
                LEMBAR PENGESAHAN SKRIPSI
              </h2>
              <div className="space-y-2 pt-4">
                <div>
                  <strong>Judul:</strong> {project.title}
                </div>
                <div>
                  <strong>Nama:</strong> {project.studentName}
                </div>
                <div>
                  <strong>NIM:</strong> {project.studentId}
                </div>
                <div>
                  <strong>Program Studi:</strong> {project.department}
                </div>
                <div>
                  <strong>Fakultas:</strong> {project.faculty}
                </div>
              </div>
              <p className="text-justify indent-6 pt-2 leading-relaxed">
                Skripsi ini telah diperiksa, disetujui, dan disahkan oleh Dewan
                Pembimbing Skripsi untuk dipertahankan di hadapan Dewan Penguji pada
                Sidang Munaqosyah / Pendadaran.
              </p>
              <div className="grid grid-cols-2 gap-8 pt-12 text-center">
                <div className="space-y-16">
                  <div>Dosen Pembimbing I (Utama)</div>
                  <div className="border-b border-slate-800 dark:border-slate-500 pb-1 font-bold">
                    {project.advisor1 || "..................................................."}
                  </div>
                </div>
                <div className="space-y-16">
                  <div>Dosen Pembimbing II</div>
                  <div className="border-b border-slate-800 dark:border-slate-500 pb-1 font-bold">
                    {project.advisor2 || "..................................................."}
                  </div>
                </div>
              </div>
            </div>

            {/* PAGE BREAK: ABSTRAK */}
            <div className="border-t-2 border-slate-200 dark:border-slate-800 pt-10 space-y-4">
              <h2 className="text-center font-bold text-base uppercase">
                ABSTRAK
              </h2>
              <p className="text-justify indent-8 text-xs leading-[1.8]">
                {project.abstractId ||
                  project.chapters.abstrak?.content ||
                  `Penelitian ini mengkaji secara mendalam mengenai "${project.title}" dengan menggunakan pendekatan metodologi ${project.methodology}.`}
              </p>
              {project.keywordsId && project.keywordsId.length > 0 && (
                <div className="text-xs pt-2">
                  <strong>Kata Kunci:</strong> {project.keywordsId.join(", ")}
                </div>
              )}
            </div>

            {/* PAGE BREAK: ABSTRACT (ENGLISH) */}
            {project.abstractEn && (
              <div className="border-t-2 border-slate-200 dark:border-slate-800 pt-10 space-y-4 italic">
                <h2 className="text-center font-bold text-base uppercase not-italic">
                  ABSTRACT
                </h2>
                <p className="text-justify indent-8 text-xs leading-[1.8]">
                  {project.abstractEn}
                </p>
                {project.keywordsEn && project.keywordsEn.length > 0 && (
                  <div className="text-xs pt-2 not-italic">
                    <strong>Keywords:</strong> {project.keywordsEn.join(", ")}
                  </div>
                )}
              </div>
            )}

            {/* CHAPTERS BAB I - BAB V */}
            {chapterKeys.map((key) => {
              const ch = project.chapters[key];
              if (!ch) return null;

              return (
                <div key={key} className="border-t-2 border-slate-200 dark:border-slate-800 pt-10 space-y-4">
                  {(() => {
                    const clean = ch.title.replace(/^#+\s*/, "").replace(/\*\*/g, "").trim();
                    const match = clean.match(/^(BAB\s+[IVXLCDM\d]+)[:\s\-]*(.*)$/i);
                    if (match) {
                      return (
                        <div className="text-center space-y-1 mb-6">
                          <h2 className="font-bold text-base uppercase tracking-wide text-slate-900 dark:text-slate-100 print:text-black">
                            {match[1].trim()}
                          </h2>
                          {match[2] && (
                            <h2 className="font-bold text-base uppercase tracking-wide text-slate-900 dark:text-slate-100 print:text-black">
                              {match[2].trim()}
                            </h2>
                          )}
                        </div>
                      );
                    }
                    return (
                      <h2 className="text-center font-bold text-base uppercase tracking-wide mb-6 text-slate-900 dark:text-slate-100 print:text-black">
                        {ch.title}
                      </h2>
                    );
                  })()}

                  {ch.content ? (
                    <div className="space-y-3">
                      {renderAcademicMarkdownBlocks(ch.content, {
                        skipBabHeading: true,
                        compactText: true,
                      })}
                    </div>
                  ) : (
                    <p className="text-center text-xs text-slate-400 dark:text-slate-500 italic py-6">
                      (Naskah {ch.title} belum terisi)
                    </p>
                  )}
                </div>
              );
            })}

            {/* DAFTAR PUSTAKA */}
            <div className="border-t-2 border-slate-200 dark:border-slate-800 pt-10 space-y-4">
              <h2 className="text-center font-bold text-base uppercase">
                DAFTAR PUSTAKA
              </h2>
              {project.references && project.references.length > 0 ? (
                <div className="space-y-3 pt-2 text-xs">
                  {project.references.map((ref) => (
                    <p key={ref.id} className="text-justify pl-8 -indent-8 leading-relaxed">
                      {ref.authors} ({ref.year}). <em>{ref.title}</em>. {ref.source}.
                      {ref.doiOrUrl ? ` ${ref.doiOrUrl}` : ""}
                    </p>
                  ))}
                </div>
              ) : project.chapters.daftpustaka?.content ? (
                <div className="text-xs space-y-2">
                  {project.chapters.daftpustaka.content.split("\n").map((l, i) => (
                    <p key={i} className="pl-8 -indent-8 leading-relaxed">
                      {renderInlineAcademicMarkdown(l)}
                    </p>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
