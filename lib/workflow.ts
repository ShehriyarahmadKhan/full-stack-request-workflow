import type { RequestStatus, Role } from "./types";

/**
 * Centralised status-transition validation (PRD §5, §9).
 *
 * This is the single source of truth for the workflow. Both the API
 * routes (via lib/service.ts) and the UI (to decide which buttons to
 * show) call it — but only the backend result is enforced.
 *
 * Workflow:
 *   Draft     -> Submitted  (Creator, owner only)
 *   Draft     -> Cancelled  (Creator, owner only)
 *   Submitted -> Approved   (Reviewer)
 *   Submitted -> Rejected   (Reviewer)
 *   Submitted -> Cancelled  (Creator, owner only)
 *   Approved / Rejected / Cancelled are terminal.
 *
 * Assumption (documented in README): "cancel before approval" means
 * cancel is allowed only from Draft and Submitted — i.e. before a
 * final decision. A Rejected request is already decided, so it cannot
 * be cancelled; an Approved request can never be cancelled.
 */

export interface TransitionCheck {
  allowed: boolean;
  reason?: string;
}

interface TransitionRule {
  to: RequestStatus;
  roles: Role[];
  ownerOnly: boolean;
  label: string;
}

const RULES: Record<RequestStatus, TransitionRule[]> = {
  Draft: [
    { to: "Submitted", roles: ["Creator"], ownerOnly: true, label: "submit" },
    { to: "Cancelled", roles: ["Creator"], ownerOnly: true, label: "cancel" },
  ],
  Submitted: [
    { to: "Approved", roles: ["Reviewer"], ownerOnly: false, label: "approve" },
    { to: "Rejected", roles: ["Reviewer"], ownerOnly: false, label: "reject" },
    { to: "Cancelled", roles: ["Creator"], ownerOnly: true, label: "cancel" },
  ],
  Approved: [],
  Rejected: [],
  Cancelled: [],
};

export function canTransition(input: {
  from: RequestStatus;
  to: RequestStatus;
  role: Role;
  isOwner: boolean;
}): TransitionCheck {
  const { from, to, role, isOwner } = input;

  if (from === to) {
    return {
      allowed: false,
      reason: `Request is already ${from}.`,
    };
  }

  const rule = RULES[from].find((r) => r.to === to);
  if (!rule) {
    return {
      allowed: false,
      reason: `Invalid transition: ${from} -> ${to} is not allowed.`,
    };
  }

  if (!rule.roles.includes(role)) {
    return {
      allowed: false,
      reason: `Only ${rule.roles.join(" or ")} can ${rule.label} a ${from} request.`,
    };
  }

  if (rule.ownerOnly && !isOwner) {
    return {
      allowed: false,
      reason: `Only the creator who owns this request can ${rule.label} it.`,
    };
  }

  return { allowed: true };
}

/** Statuses the given user may move a request in `from` to. */
export function allowedNextStatuses(input: {
  from: RequestStatus;
  role: Role;
  isOwner: boolean;
}): RequestStatus[] {
  return RULES[input.from]
    .filter(
      (r) =>
        r.roles.includes(input.role) && (!r.ownerOnly || input.isOwner),
    )
    .map((r) => r.to);
}

export function isTerminal(status: RequestStatus): boolean {
  return RULES[status].length === 0;
}
