import { NextResponse } from "next/server";
import { isSameOriginJsonRequest, jsonError } from "@/lib/server/http";
import { revokeCurrentSession } from "@/lib/server/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOriginJsonRequest(request)) {
    return jsonError("Permintaan tidak valid.", 403);
  }

  try {
    await revokeCurrentSession();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Logout failed", error);
    return jsonError("Logout gagal.", 500);
  }
}
