import { redirect } from "next/navigation";
import { InvestmentsScreen } from "@/features/investments/InvestmentsScreen";
import { getCurrentUser } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  let user: Awaited<ReturnType<typeof getCurrentUser>>;

  try {
    user = await getCurrentUser();
  } catch (error) {
    console.error("Member dashboard session check failed", error);
    redirect("/masuk?error=session_unavailable");
  }

  if (!user) {
    redirect("/masuk?error=session_required");
  }

  return <InvestmentsScreen />;
}
