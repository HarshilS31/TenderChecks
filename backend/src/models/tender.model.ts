import { Schema, model, Types, type Document } from "mongoose"

export const TENDER_STATUSES = [
  "uploaded",
  "extracting",
  "extracted",
  "needs_ocr",
  "failed",
] as const

export type TenderStatus = (typeof TENDER_STATUSES)[number]

export interface ITender extends Document {
  userId: Types.ObjectId
  title?: string
  fileName: string
  filePath: string
  fileSizeBytes: number
  fileHash: string
  totalPages: number
  scannedPages: number[]
  status: TenderStatus
  errorMessage?: string
  createdAt: Date
  updatedAt: Date
}

const tenderSchema = new Schema<ITender>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      trim: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    filePath: {
      type: String,
      required: true,
    },
    fileSizeBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    fileHash: {
      type: String,
      required: true,
    },
    totalPages: {
      type: Number,
      default: 0,
      min: 0,
    },
    scannedPages: {
      type: [Number],
      default: [],
    },
    status: {
      type: String,
      enum: TENDER_STATUSES,
      default: "uploaded",
      index: true,
    },
    errorMessage: {
      type: String,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
)

// Scope duplicate detection to each user
tenderSchema.index({ userId: 1, fileHash: 1 })

export const TenderModel = model<ITender>("Tender", tenderSchema, "tenders")