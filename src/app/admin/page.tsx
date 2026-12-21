import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/server/session";
import { AdminCashMovementsScreen } from "@/features/admin/AdminCashMovementsScreen";
import { AdminUserControl } from "@/features/admin/AdminUserControl";

export const runtime = "nodejs";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/masuk?next=%2Fadmin");
  if (user.role !== "admin") redirect("/");

  return <>
    <AdminCashMovementsScreen adminName={user.displayName} />
    <AdminUserControl />
  </>;
}
