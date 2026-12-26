import app from "./app.js"
import dotenv from "dotenv"
import dns from  "dns"
import { connectDB } from "./config/db.js"
dotenv.config()
dns.setServers(['8.8.8.8','8.8.4.4'])
const PORT = process.env.PORT
app.listen(PORT,()=>{
    console.log(`App is working on PORT:${PORT}`)
})
connectDB()