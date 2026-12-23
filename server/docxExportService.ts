import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  Footer,
  PageNumber,
} from "docx";
import type { ThesisProject } from "../src/types/thesis.ts";

/**
 * Server-side Microsoft Word (.docx) generator following Indonesian National Higher Education standards:
 * - Margins: Left 4 cm, Top 4 cm, Right 3 cm, Bottom 3 cm (4-4-3-3 baku)
 * - Font: Times New Roman throughout, Pure Black (000000)
 * - Spacing: 1.5 line spacing (360 twips), First line indent: 1 cm (567 twips)
 */
export async function exportThesisToDocxBuffer(project: ThesisProject): Promise<Buffer> {
  const safeTitle = String(project?.title || "JUDUL SKRIPSI");
  const safeStudentName = String(project?.studentName || "NAMA MAHASISWA");
  const safeStudentId = String(project?.studentId || "000000000");
  const safeDepartment = String(project?.department || "Program Studi");
  const safeFaculty = String(project?.faculty || "Fakultas");
  const safeUniversity = String(project?.university || "Universitas");
  const safeDegree = String(project?.degree || "S1 (Sarjana)");
  const safeAcademicYear = String(project?.academicYear || "2026");
  const safeMethodology = String(project?.methodology || "Kuantitatif");
  const safeChapters = project?.chapters && typeof project.chapters === "object" ? project.chapters : {};
  const safeReferences = Array.isArray(project?.references) ? project.references : [];

  const children: (Paragraph | Table)[] = [];

  const createTextRun = (
    text: string,
    options: { bold?: boolean; italics?: boolean; size?: number } = {}
  ) => {
    return new TextRun({
      text,
      font: "Times New Roman",
      size: options.size || 24,
      bold: options.bold || false,
      italics: options.italics || false,
      color: "000000",
    });
  };

  const addPageBreak = () => {
    children.push(
      new Paragraph({
        pageBreakBefore: true,
      })
    );
  };

  const addChapterHeader = (rawTitle: string) => {
    const clean = rawTitle.replace(/^#+\s*/, "").replace(/\*\*/g, "").trim();
    const match = clean.match(/^(BAB\s+[IVXLCDM\d]+)[:\s\-]*(.*)$/i);

    if (match) {
      const babPart = match[1].toUpperCase().trim();
      const titlePart = match[2].toUpperCase().trim();

      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 240, after: 120, line: 360 },
          children: [
            new TextRun({
              text: babPart,
              font: "Times New Roman",
              size: 28,
              bold: true,
              color: "000000",
            }),
          ],
        })
      );

      if (titlePart) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 360, line: 360 },
            children: [
              new TextRun({
                text: titlePart,
                font: "Times New Roman",
                size: 28,
                bold: true,
                color: "000000",
              }),
            ],
          })
        );
      }
    } else {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 240, after: 360, line: 360 },
          children: [
            new TextRun({
              text: clean.toUpperCase(),
              font: "Times New Roman",
              size: 28,
              bold: true,
              color: "000000",
            }),
          ],
        })
      );
    }
  };

  const addBodyParagraph = (text: string, indent = true) => {
    const runs = parseInlineFormatting(text);
    children.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        indent: indent ? { firstLine: 567 } : undefined,
        spacing: { after: 120, line: 360 },
        children: runs,
      })
    );
  };

  // 1. HALAMAN JUDUL (COVER RESMI)
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 240, line: 360 },
      children: [
        new TextRun({
          text: safeTitle.toUpperCase(),
          font: "Times New Roman",
          size: 28,
          bold: true,
          color: "000000",
        }),
      ],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 360, after: 180, line: 360 },
      children: [
        new TextRun({
          text: "SKRIPSI",
          font: "Times New Roman",
          size: 28,
          bold: true,
          color: "000000",
        }),
      ],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 600, line: 280 },
      children: [
        createTextRun(
          `Diajukan untuk Memenuhi Salah Satu Syarat Meraih Gelar ${
            safeDegree.includes("S2") ? "Magister" : "Sarjana"
          }\nPada Program Studi ${safeDepartment}`
        ),
      ],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 400, after: 400, line: 360 },
      children: [createTextRun("")],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 300, after: 100, line: 280 },
      children: [createTextRun("Disusun Oleh:")],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 600, line: 280 },
      children: [
        new TextRun({
          text: safeStudentName.toUpperCase(),
          font: "Times New Roman",
          size: 24,
          bold: true,
          color: "000000",
        }),
        new TextRun({
          text: `\nNIM. ${safeStudentId}`,
          font: "Times New Roman",
          size: 24,
          bold: true,
          color: "000000",
        }),
      ],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 600, after: 120, line: 300 },
      children: [
        new TextRun({
          text: `PROGRAM STUDI ${safeDepartment.toUpperCase()}\nFAKULTAS ${safeFaculty.toUpperCase()}\nUNIVERSITAS ${safeUniversity.toUpperCase()}\n${safeAcademicYear}`,
          font: "Times New Roman",
          size: 28,
          bold: true,
          color: "000000",
        }),
      ],
    })
  );

  // 2. LEMBAR PENGESAHAN
  addPageBreak();
  addChapterHeader("LEMBAR PENGESAHAN SKRIPSI");

  addBodyParagraph(`Judul Skripsi : ${safeTitle}`, false);
  addBodyParagraph(`Nama Mahasiswa : ${safeStudentName}`, false);
  addBodyParagraph(`Nomor Induk Mahasiswa (NIM) : ${safeStudentId}`, false);
  addBodyParagraph(`Program Studi : ${safeDepartment}`, false);
  addBodyParagraph(`Fakultas : ${safeFaculty}`, false);

  children.push(
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      indent: { firstLine: 567 },
      spacing: { before: 240, after: 360, line: 360 },
      children: [
        createTextRun(
          "Skripsi ini telah diperiksa, disetujui, dan disahkan oleh Dewan Pembimbing Skripsi untuk dipertahankan di hadapan Dewan Penguji pada Sidang Munaqosyah / Pendadaran."
        ),
      ],
    })
  );

  const signatureTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE },
      bottom: { style: BorderStyle.NONE },
      left: { style: BorderStyle.NONE },
      right: { style: BorderStyle.NONE },
      insideHorizontal: { style: BorderStyle.NONE },
      insideVertical: { style: BorderStyle.NONE },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { line: 280 },
                children: [createTextRun("Dosen Pembimbing I (Utama)")],
              }),
              new Paragraph({ spacing: { before: 800, line: 280 }, children: [createTextRun("")] }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: project.advisor1 || "...................................................",
                    bold: true,
                    font: "Times New Roman",
                    size: 24,
                    color: "000000",
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { line: 280 },
                children: [createTextRun("Dosen Pembimbing II")],
              }),
              new Paragraph({ spacing: { before: 800, line: 280 }, children: [createTextRun("")] }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: project.advisor2 || "...................................................",
                    bold: true,
                    font: "Times New Roman",
                    size: 24,
                    color: "000000",
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
  children.push(signatureTable);

  // 3. ABSTRAK (BAHASA INDONESIA)
  addPageBreak();
  addChapterHeader("ABSTRAK");
  if (project.abstractId) {
    addBodyParagraph(String(project.abstractId));
  } else if (safeChapters.abstrak?.content) {
    parseCleanContent(String(safeChapters.abstrak.content), children, "ABSTRAK");
  } else {
    addBodyParagraph(
      `Penelitian ini bertujuan untuk menginvestigasi secara komprehensif mengenai "${safeTitle}" dengan menggunakan pendekatan ${safeMethodology}.`
    );
  }

  if (Array.isArray(project.keywordsId) && project.keywordsId.length > 0) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { before: 180, after: 120, line: 360 },
        children: [
          new TextRun({ text: "Kata Kunci: ", bold: true, font: "Times New Roman", size: 24, color: "000000" }),
          new TextRun({ text: project.keywordsId.join(", "), font: "Times New Roman", size: 24, color: "000000" }),
        ],
      })
    );
  }

  // 4. ABSTRACT (ENGLISH)
  if (project.abstractEn) {
    addPageBreak();
    addChapterHeader("ABSTRACT");
    children.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        indent: { firstLine: 567 },
        spacing: { after: 120, line: 360 },
        children: [
          new TextRun({
            text: String(project.abstractEn),
            font: "Times New Roman",
            size: 24,
            italics: true,
            color: "000000",
          }),
        ],
      })
    );

    if (Array.isArray(project.keywordsEn) && project.keywordsEn.length > 0) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { before: 180, after: 120, line: 360 },
          children: [
            new TextRun({ text: "Keywords: ", bold: true, font: "Times New Roman", size: 24, italics: true, color: "000000" }),
            new TextRun({ text: project.keywordsEn.join(", "), font: "Times New Roman", size: 24, italics: true, color: "000000" }),
          ],
        })
      );
    }
  }

  // 5. CHAPTERS BAB I - BAB V
  const chapterKeys = ["bab1", "bab2", "bab3", "bab4", "bab5"];
  chapterKeys.forEach((key) => {
    const ch = safeChapters[key];
    if (ch) {
      addPageBreak();

      let officialTitle = String(ch.title || key.toUpperCase());
      const contentLines = String(ch.content || "").split("\n");
      for (const line of contentLines) {
        const trimmed = line.trim();
        if (/^#\s+BAB\s+[IVXLCDM\d]+/i.test(trimmed)) {
          officialTitle = trimmed.replace(/^#\s+/, "").trim();
          break;
        }
      }

      addChapterHeader(officialTitle);

      if (ch.content && String(ch.content).trim().length > 0) {
        parseCleanContent(String(ch.content), children, officialTitle);
      } else {
        addBodyParagraph(`(Bagian naskah ${officialTitle} sedang dalam proses penyusunan).`);
      }
    }
  });

  // 6. DAFTAR PUSTAKA
  addPageBreak();
  addChapterHeader("DAFTAR PUSTAKA");

  if (safeReferences.length > 0) {
    safeReferences.forEach((ref) => {
      children.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          indent: { hanging: 567 },
          spacing: { after: 180, line: 360 },
          children: [
            new TextRun({
              text: `${ref.authors} (${ref.year}). `,
              font: "Times New Roman",
              size: 24,
              color: "000000",
            }),
            new TextRun({
              text: `${ref.title}. `,
              font: "Times New Roman",
              size: 24,
              italics: ref.type === "book" || ref.type === "journal",
              color: "000000",
            }),
            new TextRun({
              text: `${ref.source}.${ref.doiOrUrl ? ` ${ref.doiOrUrl}` : ""}`,
              font: "Times New Roman",
              size: 24,
              color: "000000",
            }),
          ],
        })
      );
    });
  } else if (safeChapters.daftpustaka?.content) {
    parseCleanContent(String(safeChapters.daftpustaka.content), children, "DAFTAR PUSTAKA");
  }

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: "Times New Roman",
            size: 24,
            color: "000000",
          },
          paragraph: {
            spacing: { line: 360 },
          },
        },
        heading1: {
          run: {
            font: "Times New Roman",
            size: 28,
            bold: true,
            color: "000000",
          },
          paragraph: {
            spacing: { before: 240, after: 120, line: 360 },
            alignment: AlignmentType.CENTER,
          },
        },
        heading2: {
          run: {
            font: "Times New Roman",
            size: 24,
            bold: true,
            color: "000000",
          },
          paragraph: {
            spacing: { before: 240, after: 120, line: 360 },
            alignment: AlignmentType.LEFT,
          },
        },
        heading3: {
          run: {
            font: "Times New Roman",
            size: 24,
            bold: true,
            italics: true,
            color: "000000",
          },
          paragraph: {
            spacing: { before: 180, after: 100, line: 360 },
            alignment: AlignmentType.LEFT,
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 2268,
              bottom: 1701,
              left: 2268,
              right: 1701,
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: "Times New Roman",
                    size: 22,
                    color: "000000",
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return await Packer.toBuffer(doc);
}

function parseCleanContent(
  markdown: string,
  output: (Paragraph | Table)[],
  currentChapterTitle: string
): void {
  const lines = markdown.split("\n");
  let tableBuffer: string[] = [];

  const flushTableBuffer = () => {
    if (tableBuffer.length > 0) {
      const table = renderMarkdownTable(tableBuffer);
      if (table) output.push(table);
      tableBuffer = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      tableBuffer.push(trimmed);
      continue;
    } else {
      flushTableBuffer();
    }

    if (!trimmed) continue;

    const titleOnly = currentChapterTitle
      .replace(/^BAB\s+[IVXLCDM\d]+[:\s\-]*/i, "")
      .trim()
      .toUpperCase();
    const cleanLine = trimmed
      .replace(/^[#*_\s]+|[#*_\s]+$/g, "")
      .trim()
      .toUpperCase();

    if (/^(#+\s*)?(\*\*)?BAB\s+[IVXLCDM\d]+/i.test(trimmed)) {
      continue;
    }
    if (
      titleOnly.length > 3 &&
      (cleanLine === titleOnly || cleanLine === currentChapterTitle.toUpperCase())
    ) {
      continue;
    }

    if (trimmed.startsWith("## ")) {
      const headingText = trimmed.replace(/^##\s+/, "").replace(/\*\*/g, "").trim();
      if (/^BAB\s+[IVXLCDM\d]+/i.test(headingText)) continue;
      output.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 280, after: 120, line: 360 },
          children: [
            new TextRun({
              text: headingText,
              font: "Times New Roman",
              size: 24,
              bold: true,
              color: "000000",
            }),
          ],
        })
      );
      continue;
    }

    if (trimmed.startsWith("### ")) {
      const headingText = trimmed.replace(/^###\s+/, "").replace(/\*\*/g, "").trim();
      output.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 200, after: 100, line: 360 },
          children: [
            new TextRun({
              text: headingText,
              font: "Times New Roman",
              size: 24,
              bold: true,
              italics: true,
              color: "000000",
            }),
          ],
        })
      );
      continue;
    }

    if (trimmed.startsWith("# ")) {
      const headingText = trimmed.replace(/^#\s+/, "").replace(/\*\*/g, "").trim();
      output.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 300, after: 180, line: 360 },
          children: [
            new TextRun({
              text: headingText.toUpperCase(),
              font: "Times New Roman",
              size: 28,
              bold: true,
              color: "000000",
            }),
          ],
        })
      );
      continue;
    }

    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      const listContent = trimmed.slice(2).trim();
      const runs = parseInlineFormatting(listContent);
      output.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 100, line: 360 },
          children: runs,
        })
      );
      continue;
    }

    if (/^\d+\.\s/.test(trimmed)) {
      const match = trimmed.match(/^(\d+\.)\s+(.*)$/);
      if (match) {
        const numPart = match[1];
        const textPart = match[2];
        const runs = parseInlineFormatting(textPart);
        output.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            indent: { left: 567, hanging: 360 },
            spacing: { after: 100, line: 360 },
            children: [
              new TextRun({ text: `${numPart} `, bold: true, font: "Times New Roman", size: 24, color: "000000" }),
              ...runs,
            ],
          })
        );
        continue;
      }
    }

    const runs = parseInlineFormatting(trimmed);
    output.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        indent: { firstLine: 567 },
        spacing: { after: 140, line: 360 },
        children: runs,
      })
    );
  }

  flushTableBuffer();
}

function parseInlineFormatting(text: string): TextRun[] {
  const runs: TextRun[] = [];
  const regex = /(\*\*.*?\*\*|\*[^*]+?\*|[^*]+)/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const chunk = match[0];
    if (chunk.startsWith("**") && chunk.endsWith("**") && chunk.length > 4) {
      runs.push(
        new TextRun({
          text: chunk.slice(2, -2),
          font: "Times New Roman",
          size: 24,
          bold: true,
          color: "000000",
        })
      );
    } else if (chunk.startsWith("*") && chunk.endsWith("*") && chunk.length > 2) {
      runs.push(
        new TextRun({
          text: chunk.slice(1, -1),
          font: "Times New Roman",
          size: 24,
          italics: true,
          color: "000000",
        })
      );
    } else {
      runs.push(
        new TextRun({
          text: chunk,
          font: "Times New Roman",
          size: 24,
          color: "000000",
        })
      );
    }
  }

  return runs.length > 0
    ? runs
    : [new TextRun({ text, font: "Times New Roman", size: 24, color: "000000" })];
}

function renderMarkdownTable(lines: string[]): Table | null {
  if (lines.length < 2) return null;

  const dataLines = lines.filter((line) => !/^\s*\|?\s*:?-+:?\s*\|/.test(line));
  if (dataLines.length === 0) return null;

  const tableRows: TableRow[] = [];

  dataLines.forEach((line, rowIndex) => {
    const rawCells = line
      .split("|")
      .map((c) => c.trim())
      .filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);

    if (rawCells.length === 0) return;

    const isHeader = rowIndex === 0;

    const cells: TableCell[] = rawCells.map((cellText) => {
      const cleanCell = cellText.replace(/<br\s*\/?>/gi, " ");
      return new TableCell({
        width: { size: Math.floor(100 / rawCells.length), type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.SINGLE, size: 4, color: "888888" },
          bottom: { style: BorderStyle.SINGLE, size: 4, color: "888888" },
          left: { style: BorderStyle.SINGLE, size: 4, color: "888888" },
          right: { style: BorderStyle.SINGLE, size: 4, color: "888888" },
        },
        children: [
          new Paragraph({
            alignment: isHeader ? AlignmentType.CENTER : AlignmentType.LEFT,
            spacing: { before: 80, after: 80, line: 280 },
            children: [
              new TextRun({
                text: cleanCell,
                font: "Times New Roman",
                size: isHeader ? 22 : 20,
                bold: isHeader,
                color: "000000",
              }),
            ],
          }),
        ],
      });
    });

    tableRows.push(new TableRow({ children: cells }));
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: tableRows,
  });
}
