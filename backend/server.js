import "dotenv/config";
import http from "node:http";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { Server as SocketServer } from "socket.io";

import { connectDatabase } from "./config/db.js";

import authRoutes from "./routes/authRoutes.js";
import branchRoutes from "./routes/branchRoutes.js";
import employeeRoutes from "./routes/employeeRoutes.js";
import teamRoutes from "./routes/teamRoutes.js";
import leadRoutes from "./routes/leadRoutes.js";
import callRoutes from "./routes/callRoutes.js";
import followUpRoutes from "./routes/followUpRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import recordingRoutes from "./routes/recordingRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import telephonyRoutes from "./routes/telephonyRoutes.js";

import { setupSocket } from "./sockets/setupSocket.js";
import { startFollowUpReminders } from "./sockets/followUpReminders.js";

const app = express();
const server = http.createServer(app);

const PORT = Number(process.env.PORT) || 5000;

const CLIENT_ORIGIN =
    process.env.CLIENT_ORIGIN || "http://localhost:5173";

const io = new SocketServer(server, {
    cors: {
        origin: CLIENT_ORIGIN,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
        credentials: true
    }
});

app.use(helmet());

app.use(cors({
    origin: CLIENT_ORIGIN,
    credentials: true
}));

app.use(express.json({ limit: "2mb" }));

app.use(express.urlencoded({
    extended: true
}));

app.set("io", io);

setupSocket(io);

// Health Check
app.get("/api/health", (req, res) => {
    res.status(200).json({
        status: "ok",
        message: "MY CONNECT API is running",
        database: "mongodb",
        demoMode: true
    });
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/branches", branchRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/teams", teamRoutes);
app.use("/api/leads", leadRoutes);
app.use("/api/calls", callRoutes);
app.use("/api/follow-ups", followUpRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/recordings", recordingRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/telephony", telephonyRoutes);

// Not Found
app.use((req, res) => {
    res.status(404).json({
        message: "API route not found"
    });
});

// Error Handler
app.use((error, req, res, next) => {
    console.error("Server Error:", error);

    res.status(error.status || 500).json({
        message: error.message || "Internal Server Error"
    });
});

// Start Server
const startServer = async () => {
    try {
        if (!process.env.MONGODB_URI) {
            throw new Error("MONGODB_URI is missing in .env");
        }

        if (!process.env.JWT_SECRET) {
            throw new Error("JWT_SECRET is missing in .env");
        }

        await connectDatabase();

        startFollowUpReminders(io);

        server.listen(PORT, () => {
            console.log("----------------------------------");
            console.log("MY CONNECT SERVER STARTED");
            console.log("----------------------------------");
            console.log(`Server: http://localhost:${PORT}`);
            console.log(`Health: http://localhost:${PORT}/api/health`);
            console.log(`Frontend: ${CLIENT_ORIGIN}`);
            console.log("Socket.IO: Enabled");
            console.log("MongoDB: Connected");
            console.log("----------------------------------");
        });

    } catch (error) {
        console.error("Server Startup Failed:", error.message);
        await io.close();
        process.exit(1);
    }
};

startServer();