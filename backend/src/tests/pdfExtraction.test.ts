import path from "node:path"
import {type PdfExtractionResult, extractPdfPages } from "../services/pdfExtractor.service.js"
const res:PdfExtractionResult = await extractPdfPages("D:/TenderChecks/backend/src/samples/sampletendergem.pdf"))
console.log(`Total pages:${res.totalPages}`)