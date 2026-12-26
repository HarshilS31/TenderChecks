import mongoose from "mongoose"
export const connectDB = async () => {
    try{
        const mongoUri = process.env.MONGO_URI
        if (!mongoUri) {
            throw new Error("MONGO_URI is not defined")
        }
        await mongoose.connect(mongoUri)
        console.log("Connected to DB")
    }catch(err) {
        console.error(`Failed to connect DB:${err}`)
    }
}
