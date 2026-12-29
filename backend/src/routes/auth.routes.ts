import { json, Router, type ErrorRequestHandler } from "express"
import {
  getCurrentUser,
  googleCallback,
  googleLogin,
  logout,
} from "../controllers/auth.controller.js"
import * as passwordAuth from "../controllers/passwordAuth.controller.js"
import { requireAuth } from "../middlewares/auth.middleware.js"
import { rateLimit } from "express-rate-limit"

const router = Router()

const limitAttempts = (limit: number) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many attempts. Please try again later." },
})

const parseBody = json({ limit: "8kb" })
const bodyError: ErrorRequestHandler = (error, _req, res, _next) => {
  const status = error.status === 413 ? 413 : 400
  res.status(status).json({ error: "Invalid request body" })
}

// Email and password
router.post("/register", limitAttempts(5), parseBody, bodyError, passwordAuth.register)
router.post("/login", limitAttempts(20), parseBody, bodyError, passwordAuth.login)

// Google sign-in
router.get("/google", googleLogin)
router.get("/google/callback", googleCallback)

// Shared session
router.post("/logout", logout)
router.get("/me", requireAuth, getCurrentUser)

export default router
