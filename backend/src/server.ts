
import "dotenv/config";

import http from "http";
import app from "./app.js";
import { connectDB } from "./config/database.js";
import { initializeSocket } from "./socket/index.js";

import { createServer } from "node:http";
import { initSocket } from "./socket/index.js";

const PORT = Number(process.env.PORT) || 5000;

const httpServer = createServer(app);

initSocket(httpServer);

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`Kindred backend running on port ${PORT}`);
});
async function startServer() {
  try {
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing");
    }

    await connectDB();

    const httpServer = http.createServer(app);

    initializeSocket(httpServer);

    httpServer.listen(PORT, () => {
      console.log("Kindred backend is running");
      console.log(`API: http://localhost:${PORT}`);
      console.log(`Auth: http://localhost:${PORT}/api/auth/google`);
      console.log(`Socket.IO: ws://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Backend startup failed:", error);
    process.exit(1);
  }
}

startServer();
