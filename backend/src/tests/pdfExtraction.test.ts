import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"
import { extractPdfPages } from "../services/pdfExtractor.service.js"

const sample = fileURLToPath(new URL("../samples/sampletendergem.pdf", import.meta.url))
const result = await extractPdfPages(sample)
assert.ok(result.totalPages > 0)
assert.equal(result.pages.length, result.totalPages)
console.log(`Total pages: ${result.totalPages}`)
