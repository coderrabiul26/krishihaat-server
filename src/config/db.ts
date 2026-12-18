import mongoose from "mongoose";
import { env } from "./env";

// Extract the database name from a MongoDB connection string if present.
// Falls back to "krishihaat" when the URI has no db path (e.g. Atlas URIs).
function getDbNameFromUri(connectionString: string): string {
  const match = connectionString.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]*)/);
  if (match && match[1]) {
    try {
      const decoded = decodeURIComponent(match[1]);
      if (decoded) return decoded;
    } catch {
      if (match[1]) return match[1];
    }
  }
  return "krishihaat";
}

export async function connectDB(): Promise<void> {
  if (!env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured");
  }

  // Explicitly pass dbName so Mongoose and BetterAuth (web) always use the same database.
  const dbName = getDbNameFromUri(env.MONGODB_URI);
  await mongoose.connect(env.MONGODB_URI, { dbName });
  console.log("MongoDB connected");
}
