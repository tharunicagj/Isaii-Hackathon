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

// Allowed frontend origins
const allowedOrigins = [
    "http://localhost:5173",
    "https://isaii-hackathon.vercel.app",
    "https://isaii-hackathon-git-main-tharunica.vercel.app"
];

// Also support comma-separated origins from Render environment variables.
const configuredOrigins = (
    process.env.CLIENT_ORIGINS ||
    process.env.CLIENT_ORIGIN ||
    ""
)
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);

const CLIENT_ORIGINS = [
    ...new Set([...allowedOrigins, ...configuredOrigins])
];

const corsOptions = {
    origin: (origin, callback) => {
        // Allow requests without an Origin header (for example, health checks).
        if (!origin || CLIENT_ORIGINS.includes(origin)) {
            return callback(null, true);
        }

        console.log("Blocked CORS origin:", origin);
        return callback(new Error("Not allowed by CORS"));
    },

    credentials: true,

    methods: [
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
        "OPTIONS"
    ],

    allowedHeaders: [
        "Content-Type",
        "Authorization"
    ]
};

// Socket.IO configuration
const io = new SocketServer(server, {
    cors: corsOptions
});

app.use(helmet());

// Apply CORS only once
app.use(cors(corsOptions));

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
            throw new Error("MONGODB_URI is missing");
        }

        if (!process.env.JWT_SECRET) {
            throw new Error("JWT_SECRET is missing");
        }

        await connectDatabase();

        startFollowUpReminders(io);

        server.listen(PORT, () => {
            console.log("----------------------------------");
            console.log("MY CONNECT SERVER STARTED");
            console.log("----------------------------------");
            console.log(`Server: http://localhost:${PORT}`);
            console.log(`Health: http://localhost:${PORT}/api/health`);
            console.log("Allowed Frontend Origins:");

            CLIENT_ORIGINS.forEach((origin) => {
                console.log(`- ${origin}`);
            });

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