import { Router } from "express"
import {
  getCurrentUser,
  googleCallback,
  googleLogin,
  logout,
} from "../controllers/auth.controller.js"
import { requireAuth } from "../middlewares/auth.middleware.js"
const router = Router()
router.get("/google", googleLogin)
router.get("/google/callback", googleCallback)
router.post("/logout", logout)
router.get("/me", requireAuth, getCurrentUser)
export default router
