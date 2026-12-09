import { NextResponse } from "next/server";
import { z } from "zod";

/** Structured error shape returned by every API route. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message: string, details?: unknown) {
  return new ApiError(400, "VALIDATION_ERROR", message, details);
}

export function unauthorized(message = "Missing or invalid user headers.") {
  return new ApiError(401, "UNAUTHORIZED", message);
}

export function forbidden(message: string) {
  return new ApiError(403, "FORBIDDEN", message);
}

export function notFound(message = "Request not found.") {
  return new ApiError(404, "NOT_FOUND", message);
}

export function toErrorResponse(err: unknown): NextResponse<ApiErrorBody> {
  if (err instanceof ApiError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message, details: err.details } },
      { status: err.status },
    );
  }
  if (err instanceof z.ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid input.",
          details: err.issues.map((i) => ({
            field: i.path.join(".") || "(body)",
            message: i.message,
          })),
        },
      },
      { status: 400 },
    );
  }
  console.error(err);
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong." } },
    { status: 500 },
  );
}

/** Wrap a route handler so ApiError / ZodError become structured JSON. */
export function withErrors(
  handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
  return handler().catch((err: unknown) => toErrorResponse(err));
}
