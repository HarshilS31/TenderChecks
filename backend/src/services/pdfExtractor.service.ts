import fs from "node:fs/promises";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";

const SCANNED_PAGE_MIN_CHARS = 80;
const LINE_Y_TOLERANCE = 2; // pts: treats fragments on nearly the same baseline as one line

export interface ExtractedPage {
  pageNumber: number;
  rawText: string;
  charCount: number;
  isScanned: boolean;
  extractionMethod: "text_layer";
}

export interface PdfExtractionResult {
  totalPages: number;
  scannedPages: number[];
  pages: ExtractedPage[];
}

interface TextFragment {
  str: string;
  hasEOL?: boolean;
  transform?: number[];
}

function cleanPageText(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[\u200B-\u200D\uFEFF]/g, "") // strip zero-width chars
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n") // collapse huge blank gaps, keep paragraph breaks
    .trim();
}

function reconstructLines(items: unknown[]): string {
  const lines: string[] = [];
  let currentLine = "";
  let lastY: number | null = null;

  for (const rawItem of items) {
    const item = rawItem as TextFragment;
    if (typeof item.str !== "string") continue;

    const currentY = Array.isArray(item.transform) ? item.transform[5] : null;
    const jumpedLine =
      lastY !== null &&
      currentY !== null &&
      Math.abs(currentY - lastY) > LINE_Y_TOLERANCE;

    if (jumpedLine && currentLine.length > 0) {
      lines.push(currentLine);
      currentLine = "";
    }

    if (item.str.length > 0) {
      currentLine += currentLine.length > 0 ? ` ${item.str}` : item.str;
    }

    if (item.hasEOL) {
      if (currentLine.length > 0) {
        lines.push(currentLine);
        currentLine = "";
      }
      lastY = null;
    } else if (currentY !== null) {
      lastY = currentY;
    }
  }

  if (currentLine.length > 0) {
    lines.push(currentLine);
  }

  return cleanPageText(lines.join("\n"));
}

export async function extractPdfPages(
  filePath: string
): Promise<PdfExtractionResult> {
  const buffer = await fs.readFile(filePath);
  const data = new Uint8Array(buffer);

  let pdfDoc: Awaited<ReturnType<typeof pdfjsLib.getDocument>["promise"]> | null =
    null;

  try {
    const loadingTask = pdfjsLib.getDocument({
      data,
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    });

    pdfDoc = await loadingTask.promise;
    const totalPages = pdfDoc.numPages;

    if (totalPages === 0) {
      throw new Error("PDF contains 0 pages.");
    }

    const pages: ExtractedPage[] = [];
    const scannedPages: number[] = [];

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber++) {
      const page = await pdfDoc.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const rawText = reconstructLines(textContent.items);
      const charCount = rawText.replace(/\s+/g, "").length;
      const isScanned = charCount < SCANNED_PAGE_MIN_CHARS;

      if (isScanned) {
        scannedPages.push(pageNumber);
      }

      pages.push({
        pageNumber,
        rawText,
        charCount,
        isScanned,
        extractionMethod: "text_layer",
      });

      page.cleanup();
    }

    return { totalPages, scannedPages, pages };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    if (message.toLowerCase().includes("password")) {
      throw new Error("PDF is password-protected and cannot be extracted.");
    }

    throw new Error(`Failed to extract PDF: ${message}`);
  } finally {
    if (pdfDoc) {
      await pdfDoc.cleanup();
    }
  }
}