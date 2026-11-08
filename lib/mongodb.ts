
import mongoose from "mongoose";

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI não encontrada");
  }
  return uri;
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  guestPhoneIndexPromise: Promise<void> | null;
}

declare global {
  var mongooseCache: MongooseCache | undefined;
}

const cached = global.mongooseCache ?? {
  conn: null,
  promise: null,
  guestPhoneIndexPromise: null,
};

global.mongooseCache = cached;

async function dbConnect() {
  if (!cached.conn) {
    if (!cached.promise) {
      cached.promise = mongoose.connect(getMongoUri());
    }

    try {
      cached.conn = await cached.promise;
    } catch (error) {
      cached.promise = null;
      throw error;
    }
  }

  if (!cached.guestPhoneIndexPromise) {
    cached.guestPhoneIndexPromise = (async () => {
      const { default: GuestAccountDB } = await import("@/models/GuestAccountDB");
      const collection = GuestAccountDB.collection;
      let indexes: Awaited<ReturnType<typeof collection.indexes>>;
      try {
        indexes = await collection.indexes();
      } catch (error) {
        if (
          typeof error !== "object" ||
          error === null ||
          !("code" in error) ||
          error.code !== 26
        ) {
          throw error;
        }
        indexes = [];
      }

      const phoneIndex = indexes.find((index) => index.key.phone === 1);
      if (phoneIndex && (phoneIndex.unique !== true || phoneIndex.sparse !== true)) {
        if (!phoneIndex.name) {
          throw new Error("O índice de telefone da conta não tem nome");
        }
        await collection.dropIndex(phoneIndex.name);
      }
      await collection.createIndex(
        { phone: 1 },
        { unique: true, sparse: true, name: "phone_1" },
      );
    })();
  }

  try {
    await cached.guestPhoneIndexPromise;
  } catch (error) {
    cached.guestPhoneIndexPromise = null;
    throw error;
  }

  return cached.conn;
}

export default dbConnect;
