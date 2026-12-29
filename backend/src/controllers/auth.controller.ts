import { randomBytes, timingSafeEqual } from "node:crypto"
import type { Request, Response } from "express"
import { OAuth2Client } from "google-auth-library"
import jwt from "jsonwebtoken"
import { mongo, type Types } from "mongoose"
import { UserModel, type IUser, type UserRole } from "../models/user.model.js"

export const AUTH_COOKIE_NAME = "auth_token"
export const OAUTH_STATE_COOKIE_NAME = "google_oauth_state"

const STATE_COOKIE_PATH = "/api/auth/google"
const AUTH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000
const STATE_COOKIE_MAX_AGE = 10 * 60 * 1000

const secureCookies = () => process.env.NODE_ENV === "production"

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    throw new Error("JWT_SECRET is not configured")
  }
  return secret
}

const getGoogleClient = () => {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  const redirectUri = process.env.GOOGLE_REDIRECT_URI

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error(
      "GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI must be configured",
    )
  }

  return {
    clientId,
    client: new OAuth2Client(clientId, clientSecret, redirectUri),
  }
}

const clearStateCookie = (res: Response) => {
  res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(),
    path: STATE_COOKIE_PATH,
  })
}

const issueSession = (res: Response, user: { _id: Types.ObjectId, role: UserRole }) => {
  const appToken = jwt.sign(
    { userId: user._id.toString(), role: user.role },
    getJwtSecret(),
    { expiresIn: "7d" },
  )

  res.cookie(AUTH_COOKIE_NAME, appToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(),
    maxAge: AUTH_COOKIE_MAX_AGE,
    path: "/",
  })
}

const conflict = (res: Response) =>
  res.status(409).json({
    error: "An account with this email already exists. Please sign in using your original login method.",
  })

const isDuplicate = (error: unknown) =>
  error instanceof mongo.MongoServerError && error.code === 11000

export const googleLogin = (_req: Request, res: Response) => {
  const { client } = getGoogleClient()
  const state = randomBytes(32).toString("hex")

  res.cookie(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(),
    maxAge: STATE_COOKIE_MAX_AGE,
    path: STATE_COOKIE_PATH,
  })

  res.redirect(
    client.generateAuthUrl({
      access_type: "online",
      prompt: "select_account consent",
      scope: ["openid", "email", "profile"],
      state,
    }),
  )
}

export const googleCallback = async (req: Request, res: Response) => {
  const { client, clientId } = getGoogleClient()
  const frontendUrl = process.env.FRONTEND_URL
  if (!frontendUrl) {
    throw new Error("FRONTEND_URL is not configured")
  }

  const stateFromQuery = req.query.state
  const stateFromCookie = req.cookies?.[OAUTH_STATE_COOKIE_NAME]
  const stateMatches =
    typeof stateFromQuery === "string" &&
    typeof stateFromCookie === "string" &&
    Buffer.byteLength(stateFromQuery) === Buffer.byteLength(stateFromCookie) &&
    timingSafeEqual(Buffer.from(stateFromQuery), Buffer.from(stateFromCookie))

  if (!stateMatches) {
    clearStateCookie(res)
    return res.status(400).json({ error: "Invalid OAuth state" })
  }

  clearStateCookie(res)

  if (typeof req.query.error === "string") {
    return res.status(400).json({ error: "Google sign-in was canceled or failed" })
  }

  const code = req.query.code
  if (typeof code !== "string") {
    return res.status(400).json({ error: "Missing Google authorization code" })
  }

  const { tokens } = await client.getToken(code)
  if (!tokens.id_token) {
    return res.status(401).json({ error: "Google did not return a verified identity" })
  }

  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: clientId,
  })
  const googleUser = ticket.getPayload()

  if (
    !googleUser?.sub ||
    !googleUser.email ||
    googleUser.email_verified !== true
  ) {
    return res.status(401).json({ error: "Google identity is missing verified account details" })
  }

  const email = googleUser.email.toLowerCase()
  const name = googleUser.name?.trim() || email
  let user = await UserModel.findOne({ googleId: googleUser.sub })

  if (!user) {
    if (await UserModel.exists({ email })) return conflict(res)

    try {
      user = await UserModel.create({
        name,
        email,
        googleId: googleUser.sub,
        role: "user",
      })
    } catch (error) {
      if (isDuplicate(error)) return conflict(res)
      throw error
    }
  }

  issueSession(res, user)

  return res.redirect(frontendUrl)
}

export const logout = (_req: Request, res: Response) => {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(),
    path: "/",
  })
  return res.status(200).json({ message: "Logged out" })
}

export const getCurrentUser = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ error: "Authentication required" })
  }

  const user = await UserModel.findById(req.user.userId)
    .select("name email role businessName createdAt updatedAt")
    .lean()

  if (!user) {
    return res.status(404).json({ error: "User not found" })
  }

  return res.json({ user: publicUser(user) })
}

const publicUser = (user: Pick<IUser, "name" | "email" | "role" | "businessName" | "createdAt" | "updatedAt"> & { _id: Types.ObjectId }) => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  businessName: user.businessName,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
})

export { conflict, isDuplicate, issueSession, publicUser }
