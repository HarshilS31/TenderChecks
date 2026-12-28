import type { Request, Response, NextFunction } from "express"
import { createHash } from "node:crypto"
import { createReadStream } from "node:fs"
import { open, unlink } from "node:fs/promises"
import path from "node:path"

import { TenderModel } from "../models/tender.model.js"
import { TenderPageModel } from "../models/tenderPage.model.js"
import { extractPdfPages } from "../services/pdfExtractor.service.js"
const generateFileHash = async (filePath: string): Promise<string> => {
  const hash = createHash("sha256")

  for await (const chunk of createReadStream(filePath)) {
    hash.update(chunk)
  }

  return hash.digest("hex")
}
const isValidPdf = async (filePath: string): Promise<boolean> => {
  const handle = await open(filePath, "r")

  try {
    const buffer = Buffer.alloc(5)
    const { bytesRead } = await handle.read(buffer, 0, 5, 0)

    return bytesRead === 5 && buffer.toString("ascii") === "%PDF-"
  } finally {
    await handle.close()
  }
}

export const uploadTenderController = async (req: Request,res: Response,next: NextFunction) => {
  let uploadedFilePath: string | undefined
  let tenderId: unknown
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a PDF file"
      })
    }

    const file = req.file
    uploadedFilePath = file.path
    if (!(await isValidPdf(file.path))) {
      await unlink(file.path)
      uploadedFilePath = undefined

      return res.status(400).json({
        success: false,
        message: "Invalid PDF file"
      })
    }
    const fileHash = await generateFileHash(file.path)
    const existingTender = await TenderModel.findOne({
      userId: req.user!.userId,
      fileHash
    })

    if (existingTender) {
      await unlink(file.path)
      uploadedFilePath = undefined

      return res.status(409).json({
        success: false,
        message: "You have already uploaded this tender",
        tenderId: existingTender._id
      })
    }
    const tender = await TenderModel.create({
      userId: req.user!.userId,
      title: path.parse(file.originalname).name,
      fileName: file.originalname,
      filePath: file.path,
      fileSizeBytes: file.size,
      fileHash,
      status: "extracting"
    })

    tenderId = tender._id
    console.log("STEP 1: Tender created", tender._id)
    const extractionResult = await extractPdfPages(file.path)
    
    console.log({
      "totalPages": extractionResult.totalPages,
      "extractedPageCount": extractionResult.pages.length,
      "scannedPages": extractionResult.scannedPages
    })

    const { totalPages, scannedPages, pages } = extractionResult

    await TenderPageModel.insertMany(
      pages.map(page => ({
        tenderId: tender._id,
        pageNumber: page.pageNumber,
        rawText: page.rawText,
        charCount: page.charCount,
        isScanned: page.isScanned,
        extractionMethod: page.extractionMethod
      }))
    )
    console.log("STEP 3: Pages inserted")
    tender.totalPages = totalPages
    tender.scannedPages = scannedPages

    tender.status = scannedPages.length > 0
      ? "needs_ocr"
      : "extracted"

    await tender.save()
    console.log("STEP 4: Tender updated", tender.status)
    return res.status(201).json({
      success: true,
      message: "Tender uploaded and extracted successfully",
      tender: {
        id: tender._id,
        title: tender.title,
        totalPages: tender.totalPages,
        scannedPages: tender.scannedPages,
        status: tender.status
      }
    })

  } catch (error) {
    if (tenderId) {
      await TenderPageModel.deleteMany({ tenderId }).catch(() => {})

      await TenderModel.findByIdAndUpdate(tenderId, {
        status: "failed",
        errorMessage: error instanceof Error
          ? error.message
          : "Tender processing failed"
      }).catch(() => {})
    } else if (uploadedFilePath) {
      await unlink(uploadedFilePath).catch(() => {})
    }

    return next(error)
  }
}
