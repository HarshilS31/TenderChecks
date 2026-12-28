
import multer from "multer"
import path from "node:path"
import fs from "node:fs"
import { randomUUID } from "node:crypto"

const uploadDir = path.resolve(
  process.env.UPLOAD_DIR || "uploads/tenders"
)

fs.mkdirSync(uploadDir, { recursive: true })

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir)
  },

  filename: (_req, _file, cb) => {
    cb(null, `${randomUUID()}.pdf`)
  }
})

const fileFilter: multer.Options["fileFilter"] = (_req,file,cb) => {
  const isPdfMime = file.mimetype === "application/pdf"
  const hasPdfExtension =
    path.extname(file.originalname).toLowerCase() === ".pdf"

  if (!isPdfMime || !hasPdfExtension) {
    return cb(new Error("Only PDF files are allowed"))
  }
  cb(null, true)
}

export const uploadTender = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 15 * 1024 * 1024,
    files: 1
  }
}).single("tender")