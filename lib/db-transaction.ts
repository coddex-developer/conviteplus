import mongoose, { type ClientSession } from "mongoose";
import dbConnect from "@/lib/mongodb";

export async function withDbTransaction<T>(work: (session: ClientSession) => Promise<T>) {
  await dbConnect();
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => work(session));
  } finally {
    await session.endSession();
  }
}
