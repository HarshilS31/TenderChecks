import {Router} from "express"
import { uploadTender } from "../middlewares/upload.middleware.js"
import { requireAuth } from "../middlewares/auth.middleware.js"
import { uploadTenderController } from "../controllers/tender.controller.js"
const router = Router()
router.post("/upload",requireAuth,uploadTender,uploadTenderController)
export default router