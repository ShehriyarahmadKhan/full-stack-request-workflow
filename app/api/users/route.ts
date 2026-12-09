import { NextResponse } from "next/server";
import { DEMO_USERS } from "@/lib/users";

/** Demo users for the role switcher. No secrets are returned. */
export async function GET() {
  return NextResponse.json({ data: DEMO_USERS });
}
