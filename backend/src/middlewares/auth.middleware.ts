import type { RequestHandler } from "express"
import jwt, { type JwtPayload } from "jsonwebtoken"
import { USER_ROLES, type UserRole } from "../models/user.model.js"

export interface AuthenticatedUser {
  userId: string
  role: UserRole
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser
    }
  }
}

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    throw new Error("JWT_SECRET is not configured")
  }
  return secret
}

const isUserRole = (role: unknown): role is UserRole =>
  typeof role === "string" && USER_ROLES.some((userRole) => userRole === role)

export const requireAuth: RequestHandler = (req, res, next) => {
  const token = req.cookies?.auth_token
  if (typeof token !== "string" || token.length === 0) {
    return res.status(401).json({ error: "Authentication required" })
  }

  const secret = getJwtSecret()
  let payload: string | JwtPayload
  try {
    payload = jwt.verify(token, secret)
  } catch {
    return res.status(401).json({ error: "Invalid or expired session" })
  }

  if (
    typeof payload === "string" ||
    typeof payload.userId !== "string" ||
    !isUserRole(payload.role)
  ) {
    return res.status(401).json({ error: "Invalid or expired session" })
  }

  req.user = {
    userId: payload.userId,
    role: payload.role,
  }
  return next()
}
