import { redirect } from "next/navigation";
import { InvestmentsScreen } from "@/features/investments/InvestmentsScreen";
import { getCurrentUser } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      redirect("/masuk?error=session_required");
    }
  } catch (error) {
    // Next.js redirect() throws a framework control-flow error. Re-throw it
    // unchanged so the intended redirect is not mistaken for a DB failure.
    if (
      error &&
      typeof error === "object" &&
      "digest" in error &&
      typeof error.digest === "string" &&
      error.digest.startsWith("NEXT_REDIRECT")
    ) {
      throw error;
    }

    console.error("Member dashboard session check failed", error);
    redirect("/masuk?error=session_unavailable");
  }

  return <InvestmentsScreen />;
}
