import { findUserById } from "./users";
import { unauthorized, type ApiError } from "./errors";
import type { User } from "./types";

/**
 * Demo "authentication": the acting user is identified by headers
 *   x-user-id:   creator-1 | creator-2 | reviewer-1
 *   x-user-role: Creator | Reviewer
 * The id must exist in lib/users.ts and the role must match the stored
 * user, so a client cannot simply claim to be a Reviewer by sending a
 * different role header for a Creator id (or vice versa).
 *
 * This is an assignment-sized stand-in for a real session/JWT. It is
 * deliberately kept server-side: the UI never decides permissions,
 * it only sends these headers and renders what the API allows.
 */
export function getCurrentUser(headers: Headers): User {
  const id = headers.get("x-user-id");
  const role = headers.get("x-user-role");
  if (!id || !role) {
    throw unauthorized(
      "Missing x-user-id / x-user-role headers. Pick a user in the UI or send the headers with your request.",
    );
  }
  const user = findUserById(id);
  if (!user || user.role !== role) {
    throw unauthorized("Unknown user, or role does not match that user.");
  }
  return user;
}

/** Like getCurrentUser, but returns null instead of throwing (for optional use). */
export function tryGetCurrentUser(headers: Headers): User | null {
  try {
    return getCurrentUser(headers);
  } catch (err) {
    if (err instanceof Error && (err as ApiError).status === 401) return null;
    throw err;
  }
}
