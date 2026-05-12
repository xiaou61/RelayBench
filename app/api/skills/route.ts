import { NextResponse } from "next/server";
import { readLocalSkills } from "@/lib/local-skills";

export const dynamic = "force-dynamic";

export async function GET() {
  const items = await readLocalSkills();
  return NextResponse.json({ items });
}
