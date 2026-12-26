import fs from "node:fs/promises";
import path from "node:path";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";

const inputPath = process.argv[2];
if (!inputPath) {
  console.error("Usage: pnpm tsx src/scripts/debugPdfItems.ts <pdf-path>");
  process.exit(1);
}

async function run() {
  const fullPath = path.resolve(inputPath);
  const data = new Uint8Array(await fs.readFile(fullPath));

  const pdfDoc = await pdfjsLib.getDocument({
    data,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  }).promise;

  try {
    for (const pageNum of [1, 4]) {
      if (pageNum > pdfDoc.numPages) continue;
      const page = await pdfDoc.getPage(pageNum);
      const { items } = await page.getTextContent();

      console.log(`\n=== RAW ITEMS: PAGE ${pageNum} ===`);
      for (const raw of items) {
        const item = raw as { str?: string; hasEOL?: boolean; transform?: number[] };
        if (typeof item.str !== "string") continue;

        const y = item.transform ? Math.round(item.transform[5]) : null;
        const hit =
          item.str.includes("60") ||
          item.str.includes("12") ||
          item.str.includes("Qty") ||
          item.str.includes("Our firm") ||
          /^[1-4]\.?$/.test(item.str.trim());

        if (hit || item.str.trim() === "") {
          console.log({ str: item.str, y, hasEOL: item.hasEOL });
        }
      }
      page.cleanup();
    }
  } finally {
    await pdfDoc.cleanup();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});