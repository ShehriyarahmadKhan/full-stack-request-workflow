import { ApiError, badRequest, forbidden, notFound } from "./errors";
import { getRequest, insertRequest, listRequests, nextId, saveRequest } from "./store";
import type { CreateRequestInput, TransitionInput } from "./validation";
import { canTransition } from "./workflow";
import type { RequestItem, RequestStatus, User } from "./types";

/**
 * Business logic — the layer between the API routes and the store.
 * Routes handle HTTP (headers, JSON, status codes); this module decides
 * what is allowed. Nothing here reads a Request object.
 */

export function listAll(filter?: {
  status?: RequestStatus;
  createdBy?: string;
}): RequestItem[] {
  return listRequests(filter);
}

export function getByIdOrThrow(id: string): RequestItem {
  const request = getRequest(id);
  if (!request) throw notFound(`No request with id "${id}".`);
  return request;
}

export function createRequest(input: CreateRequestInput, user: User): RequestItem {
  // PRD §3: only Creators create requests. Reviewers are read + review only.
  if (user.role !== "Creator") {
    throw forbidden("Only Creators can create requests.");
  }
  const now = new Date().toISOString();
  const request: RequestItem = {
    id: nextId(),
    title: input.title,
    description: input.description,
    status: "Draft", // PRD User Story 1: status defaults to Draft.
    createdBy: user.id,
    createdByName: user.name,
    createdAt: now,
    updatedAt: now,
    history: [
      {
        from: null,
        to: "Draft",
        by: user.id,
        byName: user.name,
        byRole: user.role,
        at: now,
      },
    ],
  };
  return insertRequest(request);
}

export function transitionRequest(
  id: string,
  input: TransitionInput,
  user: User,
): RequestItem {
  const request = getByIdOrThrow(id);

  // Centralised transition validation — the same rule the UI previews.
  const check = canTransition({
    from: request.status,
    to: input.status,
    role: user.role,
    isOwner: request.createdBy === user.id,
  });
  if (!check.allowed) {
    // Distinguish a forbidden role/owner from an impossible transition:
    // role + ownership problems are 403, an illegal state move is 400.
    const isRoleOrOwnerProblem =
      check.reason?.startsWith("Only ") &&
      (check.reason.includes("can ") || check.reason.includes("Only the creator"));
    if (isRoleOrOwnerProblem) throw forbidden(check.reason!);
    throw new ApiError(400, "INVALID_TRANSITION", check.reason!);
  }

  if (input.status === "Rejected" && !input.rejectionReason) {
    throw badRequest("A rejection reason is required.");
  }

  const now = new Date().toISOString();
  const updated: RequestItem = {
    ...request,
    status: input.status,
    updatedAt: now,
    rejectionReason:
      input.status === "Rejected" ? input.rejectionReason ?? null : request.rejectionReason ?? null,
    history: [
      ...request.history,
      {
        from: request.status,
        to: input.status,
        by: user.id,
        byName: user.name,
        byRole: user.role,
        at: now,
        note: input.rejectionReason ?? input.note ?? undefined,
      },
    ],
  };
  return saveRequest(updated);
}
