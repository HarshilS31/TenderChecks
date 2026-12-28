import dotenv from "dotenv"
dotenv.config()

import express from "express"
import cookieParser from "cookie-parser"
import cors from "cors"
import authRoutes from "./routes/auth.routes.js"
import tenderRoutes from "./routes/tender.routes.js"

const app = express()

app.use(cors({ origin: process.env.FRONTEND_URL, credentials: true }))
app.use(cookieParser())
app.use("/api/auth", authRoutes)
app.use("/api/tender", tenderRoutes)

export default app
