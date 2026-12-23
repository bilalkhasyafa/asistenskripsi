import React from "react";

/**
 * Safe inline Markdown renderer (no raw HTML injection) for academic previews.
 * Supports **bold**, *italic*, and `code` spans cleanly.
 */
export function renderInlineAcademicMarkdown(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*\n]+?\*\*|\*[^*\n]+?\*|`[^`\n]+?`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      nodes.push(
        <strong key={`b-${keyCounter++}`} className="font-bold">
          {renderInlineAcademicMarkdown(token.slice(2, -2))}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      nodes.push(
        <em key={`i-${keyCounter++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      nodes.push(
        <code
          key={`c-${keyCounter++}`}
          className="font-mono text-[0.9em] px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 print:bg-slate-100"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else {
      nodes.push(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function parseMarkdownTableRow(line: string): string[] {
  const cleaned = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return cleaned.split("|").map((cell) => cell.trim());
}

function isMarkdownTableSeparator(line: string): boolean {
  const cells = parseMarkdownTableRow(line);
  return (
    cells.length > 0 &&
    cells.every((c) => /^:?-{2,}:?$/.test(c.replace(/\s+/g, "")))
  );
}

export interface AcademicPreviewRenderOptions {
  skipBabHeading?: boolean;
  compactText?: boolean;
}

export function renderAcademicMarkdownBlocks(
  markdown: string,
  options: AcademicPreviewRenderOptions = {}
): React.ReactNode[] {
  const { skipBabHeading = false, compactText = false } = options;
  const lines = markdown.split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  const bodySizeClass = compactText ? "text-[12.5px]" : "text-[13.5px]";

  while (i < lines.length) {
    const trimmed = lines[i].trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Group Markdown tables
    if (trimmed.startsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim());
        i += 1;
      }

      if (tableLines.length > 0) {
        const hasHeaderSep =
          tableLines.length >= 2 && isMarkdownTableSeparator(tableLines[1]);
        const headerCells = hasHeaderSep ? parseMarkdownTableRow(tableLines[0]) : [];
        const bodyRows = tableLines
          .slice(hasHeaderSep ? 2 : 0)
          .filter((row) => !isMarkdownTableSeparator(row))
          .map(parseMarkdownTableRow);

        blocks.push(
          <div key={`tbl-${blockKey++}`} className="my-4 overflow-x-auto">
            <table className="w-full border-collapse text-left font-academic text-xs border-y-2 border-slate-800 dark:border-slate-300 print:border-black">
              {headerCells.length > 0 && (
                <thead>
                  <tr className="border-b border-slate-400 dark:border-slate-600 print:border-black bg-slate-50/80 dark:bg-slate-800/60 print:bg-transparent">
                    {headerCells.map((cell, cIdx) => (
                      <th
                        key={cIdx}
                        className="py-2 px-2.5 font-bold text-slate-900 dark:text-slate-100 print:text-black"
                      >
                        {renderInlineAcademicMarkdown(cell)}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {bodyRows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="border-b border-slate-200 dark:border-slate-800 print:border-slate-300 last:border-b-0"
                  >
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="py-1.5 px-2.5 align-top text-slate-800 dark:text-slate-200 print:text-black"
                      >
                        {renderInlineAcademicMarkdown(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    // Group unordered bullet lists
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      const items: string[] = [];
      while (
        i < lines.length &&
        (lines[i].trim().startsWith("- ") || lines[i].trim().startsWith("* "))
      ) {
        items.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(
        <ul
          key={`ul-${blockKey++}`}
          className={`ml-8 list-disc space-y-1.5 text-justify leading-[1.7] font-academic text-slate-900 dark:text-slate-200 print:text-black ${bodySizeClass}`}
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineAcademicMarkdown(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Group ordered lists
    if (/^\d+\.\s/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${blockKey++}`}
          className={`ml-8 list-decimal space-y-1.5 text-justify leading-[1.7] font-academic text-slate-900 dark:text-slate-200 print:text-black ${bodySizeClass}`}
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineAcademicMarkdown(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Blockquotes
    if (trimmed.startsWith("> ")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${blockKey++}`}
          className={`ml-10 mr-4 my-3 pl-4 border-l border-slate-300 dark:border-slate-700 text-justify italic leading-[1.65] font-academic text-slate-800 dark:text-slate-300 print:text-black ${bodySizeClass}`}
        >
          {renderInlineAcademicMarkdown(quoteLines.join(" "))}
        </blockquote>
      );
      continue;
    }

    // Duplicate BAB heading skipping when used inside PrintPreviewModal
    if (skipBabHeading && /^(#+\s*)?(\*\*)?BAB\s+[IVXLCDM\d]+/i.test(trimmed)) {
      i += 1;
      continue;
    }

    // Headings
    if (trimmed.startsWith("### ")) {
      blocks.push(
        <h3
          key={`h3-${blockKey++}`}
          className="font-bold italic text-[14px] pt-3 pb-0.5 text-slate-900 dark:text-slate-100 print:text-black font-academic"
        >
          {renderInlineAcademicMarkdown(trimmed.replace(/^###\s+/, ""))}
        </h3>
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith("## ")) {
      const hText = trimmed.replace(/^##\s+/, "");
      if (skipBabHeading && /^(\*\*)?BAB\s+[IVXLCDM\d]+/i.test(hText)) {
        i += 1;
        continue;
      }
      blocks.push(
        <h2
          key={`h2-${blockKey++}`}
          className="font-bold text-[15px] pt-4 pb-1 text-slate-900 dark:text-slate-100 print:text-black font-academic"
        >
          {renderInlineAcademicMarkdown(hText)}
        </h2>
      );
      i += 1;
      continue;
    }

    if (trimmed.startsWith("# ")) {
      if (skipBabHeading) {
        i += 1;
        continue;
      }
      blocks.push(
        <h1
          key={`h1-${blockKey++}`}
          className="font-bold text-center text-[17px] uppercase pt-2 pb-4 tracking-wide text-slate-900 dark:text-slate-100 print:text-black font-academic"
        >
          {renderInlineAcademicMarkdown(trimmed.replace(/^#\s+/, ""))}
        </h1>
      );
      i += 1;
      continue;
    }

    // Standard academic indented paragraph
    blocks.push(
      <p
        key={`p-${blockKey++}`}
        className={`text-justify indent-8 leading-[1.75] text-slate-900 dark:text-slate-200 print:text-black font-academic ${bodySizeClass}`}
      >
        {renderInlineAcademicMarkdown(trimmed)}
      </p>
    );
    i += 1;
  }

  return blocks;
}
