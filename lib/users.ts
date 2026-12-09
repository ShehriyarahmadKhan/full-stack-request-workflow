import type { User } from "./types";

/**
 * Demo users. There is no real authentication in this assignment build:
 * the UI (and API clients) identify the acting user with the
 * `x-user-id` / `x-user-role` headers, and the backend checks that the
 * id exists and that the role matches the stored user. See lib/auth.ts.
 * In production this would be replaced by a session / JWT.
 */
export const DEMO_USERS: User[] = [
  { id: "creator-1", name: "Alice Rahman", role: "Creator" },
  { id: "creator-2", name: "Sara Khan", role: "Creator" },
  { id: "reviewer-1", name: "Daniel Ahmed", role: "Reviewer" },
];

export function findUserById(id: string): User | undefined {
  return DEMO_USERS.find((u) => u.id === id);
}
