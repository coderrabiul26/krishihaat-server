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

let connectPromise: Promise<typeof mongoose> | null = null;

export async function connectDB(): Promise<void> {
  if (!env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured");
  }

  if (mongoose.connection.readyState === 1) return;

  // Reuse the in-flight connection attempt. If a previous attempt failed or the
  // connection was dropped, create a new one so future requests can retry.
  if (!connectPromise || mongoose.connection.readyState === 0 || mongoose.connection.readyState === 3) {
    const dbName = getDbNameFromUri(env.MONGODB_URI);
    connectPromise = mongoose.connect(env.MONGODB_URI, {
      dbName,
      serverSelectionTimeoutMS: 10000,
    });
  }

  try {
    await connectPromise;
  } catch (error) {
    // Clear the cached promise so a transient failure does not block future retries.
    connectPromise = null;
    throw error;
  }
}
