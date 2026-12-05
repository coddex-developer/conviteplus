import { redirect } from "next/navigation";
import { AdminAccountDirectory } from "@/components/dashboard/admin-account-directory";
import { AdminGuestForm } from "@/components/dashboard/admin-guest-form";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { directoryFilters, type DirectoryParams } from "@/lib/admin-account-directory";
import dbConnect from "@/lib/mongodb";
import { dateStringInTimeZone } from "@/lib/timezone";
import GuestAccountDB from "@/models/GuestAccountDB";
import RSVPDB from "@/models/RSVPDB";

export default async function Page({ searchParams }: { searchParams: Promise<DirectoryParams> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  await dbConnect();
  const { query, status, verification, page, filter } = directoryFilters(await searchParams, false);
  const [rows, total, active, unverified, matched] = await Promise.all([
    GuestAccountDB.find(filter).select("name email phone active emailVerified createdAt").sort({ _id: -1 }).skip((page - 1) * 25).limit(25).lean(),
    GuestAccountDB.countDocuments({}),
    GuestAccountDB.countDocuments({ active: { $ne: false } }),
    GuestAccountDB.countDocuments({ emailVerified: { $ne: true } }),
    GuestAccountDB.countDocuments(filter),
  ]);
  const counts = await RSVPDB.aggregate<{ _id: unknown; count: number }>([
    { $match: { accountId: { $in: rows.map(row => row._id) } } },
    { $group: { _id: "$accountId", count: { $sum: 1 } } },
  ]);
  const countById = new Map(counts.map(row => [String(row._id), row.count]));
  const accounts = rows.map(row => ({
    id: String(row._id), name: row.name ?? "", email: row.email ?? "", phone: row.phone ?? "",
    active: row.active !== false, verified: row.emailVerified === true,
    createdAt: row.createdAt ? dateStringInTimeZone(undefined, row.createdAt).split("-").reverse().join("/") : "Não informado",
    events: countById.get(String(row._id)) ?? 0,
  }));
  return <AdminAccountDirectory title="Contas de convidados" singular="convidado" base="/admin/convidados" form={<AdminGuestForm />}
    accounts={accounts} total={total} active={active} unverified={unverified} matched={matched}
    query={query} status={status} verification={verification} page={page} />;
}
