import { NextResponse } from "next/server";
import { readLogs } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  const items = await readLogs();

  return NextResponse.json({
    items,
  });
}
