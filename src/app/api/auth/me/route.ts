import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/session";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return NextResponse.json({ user });
  } catch (error) {
    console.error("Session lookup failed", error);
    return NextResponse.json({ error: "Layanan autentikasi belum siap." }, { status: 503 });
  }
}
