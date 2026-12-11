import mongoose from "mongoose";

export const connectDatabase = async () => {
    try {
        const connection = await mongoose.connect(
            process.env.MONGODB_URI
        );

        console.log(
            `MongoDB Connected: ${connection.connection.host}`
        );

    } catch (error) {
        console.error("MongoDB Connection Error:", error.message);
        throw error;
    }
};