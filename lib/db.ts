import mongoose from "mongoose";
import dns from "dns";

// Fix Windows Node.js querySrv ETIMEOUT by setting reliable public DNS
try {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
} catch {
  // Ignore in restricted environments
}

/**
 * Global is used here to maintain a cached connection across hot reloads
 * in development. This prevents connections from growing exponentially
 * during API Route usage.
 */
let cached = (global as any).mongoose;

if (!cached) {
  cached = (global as any).mongoose = { conn: null, promise: null };
}

export const DEFAULT_MONGODB_URI = "mongodb://127.0.0.1:27017/ksac_office";

let hasWarnedMongoUri = false;

export async function connectDB() {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  // If connection was lost or disconnected, clear stale cached handles
  if (cached.conn && mongoose.connection.readyState !== 1) {
    cached.conn = null;
    cached.promise = null;
  }

  if (!cached.promise) {
    const opts = {
      bufferCommands: false,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      socketTimeoutMS: 15000,
    };

    const isProd = process.env.NODE_ENV === "production";
    const connStr = process.env.MONGODB_URI || (!isProd ? DEFAULT_MONGODB_URI : undefined);

    if (!connStr) {
      throw new Error("MONGODB_URI is missing in production environment.");
    }

    if (!process.env.MONGODB_URI && !hasWarnedMongoUri) {
      console.warn(
        "⚠️ [DATABASE WARNING] MONGODB_URI is not set in environment. Falling back to local development DB:",
        DEFAULT_MONGODB_URI
      );
      hasWarnedMongoUri = true;
    }

    cached.promise = mongoose.connect(connStr, opts).then(async (mongooseInstance) => {
      console.log("✅ MongoDB Connected (Optimized)");

      // Self-heal: ensure rollNo index on users collection is sparse to prevent duplicate key crashes on non-student accounts
      try {
        const collections = await mongooseInstance.connection.db?.listCollections({ name: "users" }).toArray();
        if (collections && collections.length > 0) {
          const userColl = mongooseInstance.connection.db?.collection("users");
          const indexes = await userColl?.indexes();
          const rollIndex = indexes?.find((idx) => idx.name === "rollNo_1");
          if (rollIndex && !rollIndex.sparse) {
            console.log("🔧 Dropping legacy non-sparse rollNo_1 index and recreating as sparse...");
            await userColl?.dropIndex("rollNo_1");
            await userColl?.createIndex({ rollNo: 1 }, { unique: true, sparse: true });
            console.log("✅ rollNo_1 sparse index recreated successfully.");
          }
        }
      } catch {
        // Silently continue if DB or collection isn't initialized yet
      }

      return mongooseInstance;
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    cached.conn = null;
    console.error("❌ MongoDB connection failed:", e);
    throw e;
  }

  return cached.conn;
}