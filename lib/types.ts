export const ROLES = ["Creator", "Reviewer"] as const;
export type Role = (typeof ROLES)[number];

export const STATUSES = [
  "Draft",
  "Submitted",
  "Approved",
  "Rejected",
  "Cancelled",
] as const;
export type RequestStatus = (typeof STATUSES)[number];

export interface User {
  id: string;
  name: string;
  role: Role;
}

export interface StatusHistoryEntry {
  from: RequestStatus | null;
  to: RequestStatus;
  by: string;
  byName: string;
  byRole: Role;
  at: string;
  note?: string;
}

export interface RequestItem {
  id: string;
  title: string;
  description: string;
  status: RequestStatus;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  rejectionReason?: string | null;
  history: StatusHistoryEntry[];
}
