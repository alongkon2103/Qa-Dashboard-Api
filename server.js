import express from "express";
import bodyParser from "body-parser";
import cors from "cors";
import http from "http";
import { Server } from "socket.io";
import fs from "fs";
import path from "path";
import imagesRouter from "./routes/image.js";
import taskRouter from "./routes/task.js";
import swaggerUi from "swagger-ui-express";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// --- Swagger setup ---
const swaggerFile = JSON.parse(
  fs.readFileSync(path.resolve("./swagger-output.json"), "utf-8")
);

const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors({ origin: "*" }));
app.use(bodyParser.json());

// -----------------------------
// Basic Auth middleware (global)
// -----------------------------
const authenticateBasic = async (req, res, next) => {
  const authHeader = req.headers["authorization"];
  if (!authHeader) {
    res.setHeader("WWW-Authenticate", 'Basic realm="Restricted"');
    return res.status(401).send("Authentication required");
  }

  const parts = authHeader.split(" ");
  if (parts.length !== 2) return res.status(400).send("Bad authorization header");

  const scheme = parts[0];
  const encoded = parts[1];

  if (scheme !== "Basic") return res.status(400).send("Unsupported authorization scheme");

  let decoded = "";
  try {
    decoded = Buffer.from(encoded, "base64").toString("utf-8");
  } catch (e) {
    return res.status(400).send("Invalid base64 encoding");
  }

  const sepIndex = decoded.indexOf(":");
  if (sepIndex === -1) return res.status(400).send("Invalid authorization value");

  const username = decoded.slice(0, sepIndex);
  const password = decoded.slice(sepIndex + 1);

  try {
    // หา user จาก MongoDB ผ่าน Prisma
    const user = await prisma.Users.findUnique({
      where: { username },
    });

    if (user && user.password === password) {
      req.user = { username };
      return next();
    }
  } catch (err) {
    console.error("Error checking user:", err);
    return res.status(500).send("Internal server error");
  }

  res.setHeader("WWW-Authenticate", 'Basic realm="Restricted"');
  return res.status(401).send("Invalid credentials");
};

// ใช้ Basic Auth แบบ global
app.use(authenticateBasic);

// Static + Routers
app.use("/uploads", express.static("uploads"));
app.use("/images", imagesRouter);
app.use("/task", taskRouter);
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerFile));

const HOST = "0.0.0.0";
const PORT = process.env.PORT || 3000;

// Create HTTP server and Socket.IO server
const server = http.createServer(app);
export const io = new Server(server, {
  cors: { origin: "*", methods: ["GET","POST","PUT","DELETE"] },
});

// Socket.IO connection
io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);
  socket.on("joinTask", (taskId) => {
    socket.join(taskId);
    console.log(`Socket ${socket.id} joined task ${taskId}`);
  });
  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`✅ Server running at http://${HOST}:${PORT}`);
});



