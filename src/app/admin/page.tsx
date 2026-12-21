import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/server/admin";
import { AdminConsoleScreen } from "@/features/admin/AdminConsoleScreen";

export const runtime="nodejs";

export default async function AdminPage(){
  const admin=await getCurrentAdmin();
  if(!admin)redirect("/masuk?error=admin_required");
  return <AdminConsoleScreen />;
}
