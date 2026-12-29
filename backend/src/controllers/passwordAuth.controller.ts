import { randomBytes } from "node:crypto"
import type { Request, Response } from "express"
import bcrypt from "bcrypt"
import { z } from "zod"
import { UserModel } from "../models/user.model.js"
import { conflict, isDuplicate, issueSession, publicUser } from "./auth.controller.js"

const loginSchema = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z.string().min(1).refine(value => Buffer.byteLength(value) <= 72),
})

const registerSchema = loginSchema.extend({
  name: z.string().trim().min(2).max(100),
  password: loginSchema.shape.password.refine(value => Array.from(value).length >= 15),
})

const rounds = 12
let dummyHash: Promise<string> | undefined

const authFailure = (res: Response) =>
  res.status(500).json({ error: "Unable to complete authentication" })

export const register = async (req: Request, res: Response) => {
  const result = registerSchema.safeParse(req.body)
  if (!result.success) {
    return res.status(400).json({
      error: "Provide a name (2-100 characters), a valid email and a password of at least 15 characters and at most 72 UTF-8 bytes",
    })
  }

  const { name, email, password } = result.data
  try {
    if (await UserModel.exists({ email })) return conflict(res)
    const passwordHash = await bcrypt.hash(password, rounds)
    const user = await UserModel.create({ name, email, passwordHash, role: "user" })
    issueSession(res, user)
    return res.status(201).json({ user: publicUser(user) })
  } catch (error) {
    if (isDuplicate(error)) return conflict(res)
    return authFailure(res)
  }
}

export const login = async (req: Request, res: Response) => {
  const result = loginSchema.safeParse(req.body)
  if (!result.success) return res.status(400).json({ error: "Invalid login input" })

  const { email, password } = result.data
  try {
    const user = await UserModel.findOne({ email }).select("+passwordHash")
    // Keep the cost of checking an unknown or Google-only account comparable.
    dummyHash ??= bcrypt.hash(randomBytes(32).toString("hex"), rounds)
    const matches = await bcrypt.compare(password, user?.passwordHash ?? await dummyHash)
    if (!user?.passwordHash || !matches) {
      return res.status(401).json({ error: "Invalid email or password" })
    }

    issueSession(res, user)
    return res.json({ user: publicUser(user) })
  } catch {
    return authFailure(res)
  }
}
