import type { RequestItem, RequestStatus } from "./types";

/**
 * In-memory storage (PRD §9: permitted, database optional).
 * Kept on globalThis so the seed data survives Next.js dev hot-reloads.
 * Data resets when the server restarts / redeploys — documented in README.
 * Swap this module for a database adapter without touching the routes:
 * the routes only use listRequests / getRequest / insertRequest /
 * saveRequest, and the workflow rules live in lib/workflow.ts.
 */

interface StoreState {
  requests: Map<string, RequestItem>;
  seeded: boolean;
  seq: number;
}

const globalStore = globalThis as unknown as { __rwfStore?: StoreState };

function getStore(): StoreState {
  if (!globalStore.__rwfStore) {
    globalStore.__rwfStore = { requests: new Map(), seeded: false, seq: 0 };
  }
  return globalStore.__rwfStore;
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function seed() {
  const store = getStore();
  if (store.seeded) return;
  store.seeded = true;

  const seedRequests: RequestItem[] = [
    {
      id: "req-seed-1",
      title: "New laptop for the design team",
      description:
        "One 16-inch laptop with 32 GB RAM for the design team to run Figma and video editing without swapping machines.",
      status: "Draft",
      createdBy: "creator-1",
      createdByName: "Alice Rahman",
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
      history: [
        {
          from: null,
          to: "Draft",
          by: "creator-1",
          byName: "Alice Rahman",
          byRole: "Creator",
          at: daysAgo(2),
        },
      ],
    },
    {
      id: "req-seed-2",
      title: "Conference travel — ICEAI 2026",
      description:
        "Travel and accommodation for one presenter at ICEAI 2026 in Mardan, 2 nights, economy travel.",
      status: "Submitted",
      createdBy: "creator-2",
      createdByName: "Sara Khan",
      createdAt: daysAgo(3),
      updatedAt: daysAgo(1),
      history: [
        {
          from: null,
          to: "Draft",
          by: "creator-2",
          byName: "Sara Khan",
          byRole: "Creator",
          at: daysAgo(3),
        },
        {
          from: "Draft",
          to: "Submitted",
          by: "creator-2",
          byName: "Sara Khan",
          byRole: "Creator",
          at: daysAgo(1),
        },
      ],
    },
    {
      id: "req-seed-3",
      title: "Office chairs replacement",
      description:
        "Replace 4 broken office chairs in the CS lab with ergonomic chairs, within the department maintenance budget.",
      status: "Approved",
      createdBy: "creator-1",
      createdByName: "Alice Rahman",
      createdAt: daysAgo(6),
      updatedAt: daysAgo(4),
      history: [
        {
          from: null,
          to: "Draft",
          by: "creator-1",
          byName: "Alice Rahman",
          byRole: "Creator",
          at: daysAgo(6),
        },
        {
          from: "Draft",
          to: "Submitted",
          by: "creator-1",
          byName: "Alice Rahman",
          byRole: "Creator",
          at: daysAgo(5),
        },
        {
          from: "Submitted",
          to: "Approved",
          by: "reviewer-1",
          byName: "Daniel Ahmed",
          byRole: "Reviewer",
          at: daysAgo(4),
        },
      ],
    },
    {
      id: "req-seed-4",
      title: "Software licence renewal",
      description:
        "Renew the annual licence for the team's diagramming tool for 10 seats.",
      status: "Rejected",
      createdBy: "creator-2",
      createdByName: "Sara Khan",
      createdAt: daysAgo(5),
      updatedAt: daysAgo(3),
      rejectionReason: "Budget already allocated to the laptop purchase this quarter.",
      history: [
        {
          from: null,
          to: "Draft",
          by: "creator-2",
          byName: "Sara Khan",
          byRole: "Creator",
          at: daysAgo(5),
        },
        {
          from: "Draft",
          to: "Submitted",
          by: "creator-2",
          byName: "Sara Khan",
          byRole: "Creator",
          at: daysAgo(4),
        },
        {
          from: "Submitted",
          to: "Rejected",
          by: "reviewer-1",
          byName: "Daniel Ahmed",
          byRole: "Reviewer",
          at: daysAgo(3),
          note: "Budget already allocated to the laptop purchase this quarter.",
        },
      ],
    },
  ];

  for (const r of seedRequests) store.requests.set(r.id, r);
  store.seq = seedRequests.length;
}

export function listRequests(filter?: {
  status?: RequestStatus;
  createdBy?: string;
}): RequestItem[] {
  seed();
  const all = [...getStore().requests.values()].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt),
  );
  return all.filter(
    (r) =>
      (!filter?.status || r.status === filter.status) &&
      (!filter?.createdBy || r.createdBy === filter.createdBy),
  );
}

export function getRequest(id: string): RequestItem | undefined {
  seed();
  return getStore().requests.get(id);
}

export function nextId(): string {
  const store = getStore();
  store.seq += 1;
  return `req-${Date.now().toString(36)}-${store.seq}`;
}

export function insertRequest(request: RequestItem): RequestItem {
  seed();
  getStore().requests.set(request.id, request);
  return request;
}

export function saveRequest(request: RequestItem): RequestItem {
  getStore().requests.set(request.id, request);
  return request;
}
