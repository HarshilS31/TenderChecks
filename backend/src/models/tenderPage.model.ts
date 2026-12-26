import { Schema, model, Types, type Document } from "mongoose"

export const EXTRACTION_METHODS = ["text_layer", "ocr", "vision"] as const
export type ExtractionMethod = (typeof EXTRACTION_METHODS)[number]

export interface ITenderPage extends Document {
  tenderId: Types.ObjectId
  pageNumber: number
  rawText: string
  charCount: number
  isScanned: boolean
  extractionMethod: ExtractionMethod
  createdAt: Date
  updatedAt: Date
}

const tenderPageSchema = new Schema<ITenderPage>(
  {
    tenderId: {
      type: Schema.Types.ObjectId,
      ref: "Tender",
      required: true,
      index: true,
    },
    pageNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    rawText: {
      type: String,
      default: "",
    },
    charCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    isScanned: {
      type: Boolean,
      default: false,
    },
    extractionMethod: {
      type: String,
      enum: EXTRACTION_METHODS,
      default: "text_layer",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
)

tenderPageSchema.index({ tenderId: 1, pageNumber: 1 }, { unique: true })

export const TenderPageModel = model<ITenderPage>(
  "TenderPage",
  tenderPageSchema,
  "tender_pages"
)