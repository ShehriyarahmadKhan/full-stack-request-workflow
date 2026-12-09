import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { getByIdOrThrow, transitionRequest } from "@/lib/service";
import { transitionSchema } from "@/lib/validation";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    getCurrentUser(request.headers);
    const { id } = await ctx.params;
    return NextResponse.json({ data: getByIdOrThrow(id) });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const user = getCurrentUser(request.headers);
    const { id } = await ctx.params;
    const body: unknown = await request.json().catch(() => null);
    const input = transitionSchema.parse(body);
    const updated = transitionRequest(id, input, user);
    return NextResponse.json({ data: updated });
  } catch (err) {
    return toErrorResponse(err);
  }
}
