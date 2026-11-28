
import mongoose from "mongoose";

export async function connectDB(): Promise<void> {
  const mongoUri = process.env.MONGODB_URI?.trim();

  if (!mongoUri) {
    throw new Error("MONGODB_URI is missing from environment variables");
  }

  // Diagnose the URI without exposing credentials.
  try {
    const parsed = new URL(mongoUri);

    console.log("MongoDB URI diagnostic:", {
      protocol: parsed.protocol,
      hostname: parsed.hostname,
      database: parsed.pathname,
    });

    if (
      !["mongodb:", "mongodb+srv:"].includes(parsed.protocol) ||
      !parsed.hostname
    ) {
      throw new Error("Invalid MongoDB URI");
    }
  } catch (error) {
    console.error("MongoDB URI validation failed:", error);
    throw new Error("MONGODB_URI is malformed");
  }

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log("MongoDB connected successfully");
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    throw error;
  }
}
