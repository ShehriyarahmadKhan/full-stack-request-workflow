import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { createRequest, listAll } from "@/lib/service";
import { createRequestSchema, listQuerySchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const user = getCurrentUser(request.headers);
    void user; // any signed-in demo user may list; filtering is by query, not by role
    const url = new URL(request.url);
    const query = listQuerySchema.parse({
      status: url.searchParams.get("status") ?? undefined,
      createdBy: url.searchParams.get("createdBy") ?? undefined,
    });
    return NextResponse.json({ data: listAll(query) });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = getCurrentUser(request.headers);
    const body: unknown = await request.json().catch(() => null);
    const input = createRequestSchema.parse(body);
    const created = createRequest(input, user);
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
