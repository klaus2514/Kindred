
import "dotenv/config";

import http from "node:http";
import app from "./app.js";
import { connectDB } from "./config/database.js";
import { initializeSocket } from "./socket/index.js";

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing");
    }

    await connectDB();

    const httpServer = http.createServer(app);

    initializeSocket(httpServer);

    httpServer.listen(PORT, "0.0.0.0", () => {
      console.log(`Kindred backend running on port ${PORT}`);
      console.log(`Server listening on port ${PORT}`);
    });
  } catch (error) {
    console.error("Backend startup failed:", error);
    process.exit(1);
  }
}

startServer();
