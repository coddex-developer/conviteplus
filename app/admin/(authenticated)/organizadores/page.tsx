import { redirect } from "next/navigation";
import { AdminAccountDirectory } from "@/components/dashboard/admin-account-directory";
import { AdminOrganizerForm } from "@/components/dashboard/admin-organizer-form";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { directoryFilters, type DirectoryParams } from "@/lib/admin-account-directory";
import dbConnect from "@/lib/mongodb";
import { dateStringInTimeZone } from "@/lib/timezone";
import UserDB from "@/models/UserDB";

export default async function Page({ searchParams }: { searchParams: Promise<DirectoryParams> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  await dbConnect();
  const { query, status, verification, page, filter } = directoryFilters(await searchParams, true);
  const [rows, total, active, unverified, matched] = await Promise.all([
    UserDB.find(filter).select("name login phone active emailVerifiedAt createdAt").sort({ _id: -1 }).skip((page - 1) * 25).limit(25).lean(),
    UserDB.countDocuments({ role: "organizer" }),
    UserDB.countDocuments({ role: "organizer", active: { $ne: false } }),
    UserDB.countDocuments({ role: "organizer", emailVerifiedAt: null }),
    UserDB.countDocuments(filter),
  ]);
  const accounts = rows.map(row => ({
    id: String(row._id), name: row.name ?? "", email: row.login ?? "", phone: row.phone ?? "",
    active: row.active !== false, verified: Boolean(row.emailVerifiedAt),
    createdAt: row.createdAt ? dateStringInTimeZone(undefined, row.createdAt).split("-").reverse().join("/") : "Não informado",
  }));
  return <AdminAccountDirectory title="Contas de organizadores" singular="organizador" base="/admin/organizadores" form={<AdminOrganizerForm />}
    accounts={accounts} total={total} active={active} unverified={unverified} matched={matched}
    query={query} status={status} verification={verification} page={page} />;
}
