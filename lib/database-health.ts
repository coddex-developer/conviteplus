import mongoose from "mongoose";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import OrganizationDB from "@/models/OrganizationDB";
import RSVPDB from "@/models/RSVPDB";
import SupportTicketDB from "@/models/SupportTicketDB";
import UserDB from "@/models/UserDB";

type ModelCounter = {
  label: string;
  collection: string;
  model: mongoose.Model<unknown>;
};

const counters: ModelCounter[] = [
  { label: "Eventos", collection: "eventdbs", model: EventDB as mongoose.Model<unknown> },
  { label: "Convidados", collection: "guestaccountdbs", model: GuestAccountDB as mongoose.Model<unknown> },
  { label: "Respostas", collection: "rsvpdbs", model: RSVPDB as mongoose.Model<unknown> },
  { label: "Organizações", collection: "organizationdbs", model: OrganizationDB as mongoose.Model<unknown> },
  { label: "Usuários", collection: "userdbs", model: UserDB as mongoose.Model<unknown> },
  { label: "Chamados", collection: "supportticketdbs", model: SupportTicketDB as mongoose.Model<unknown> },
];

function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

async function createdByDay(model: mongoose.Model<unknown>, start: Date) {
  return model.aggregate<{ _id: string; total: number }>([
    { $match: { createdAt: { $gte: start } } },
    { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, total: { $sum: 1 } } },
  ]);
}

export async function getDatabaseHealth() {
  const startedAt = Date.now();
  const connection = await dbConnect();
  const db = connection.connection.db;
  if (!db) throw new Error("Conexão com o banco indisponível.");

  await db.command({ ping: 1 });
  const latencyMs = Date.now() - startedAt;
  const stats = await db.command({ dbStats: 1, scale: 1 });

  const modelCountsPromise = Promise.all(counters.map(async ({ label, collection, model }) => ({
    label,
    collection,
    documents: await model.estimatedDocumentCount(),
  })));
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - 6);
  const [modelCounts, eventsByDay, guestsByDay, organizersByDay] = await Promise.all([
    modelCountsPromise,
    createdByDay(EventDB as mongoose.Model<unknown>, start),
    createdByDay(GuestAccountDB as mongoose.Model<unknown>, start),
    createdByDay(UserDB as mongoose.Model<unknown>, start),
  ]);

  const eventMap = new Map(eventsByDay.map((row) => [row._id, row.total]));
  const guestMap = new Map(guestsByDay.map((row) => [row._id, row.total]));
  const organizerMap = new Map(organizersByDay.map((row) => [row._id, row.total]));
  const activity = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    const key = dayKey(date);
    return {
      date: key,
      events: eventMap.get(key) ?? 0,
      guests: guestMap.get(key) ?? 0,
      users: organizerMap.get(key) ?? 0,
    };
  });

  const dataSize = Number(stats.dataSize ?? 0);
  const indexSize = Number(stats.indexSize ?? 0);
  const storageSize = Number(stats.storageSize ?? 0);
  return {
    status: mongoose.connection.readyState === 1 ? "healthy" as const : "degraded" as const,
    checkedAt: new Date().toISOString(),
    latencyMs,
    database: stats.db ?? db.databaseName,
    collections: Number(stats.collections ?? 0),
    objects: Number(stats.objects ?? 0),
    dataSize,
    indexSize,
    storageSize,
    documentCollections: modelCounts,
    activity,
  };
}
