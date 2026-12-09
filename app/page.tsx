"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { allowedNextStatuses } from "@/lib/workflow";
import type { RequestItem, RequestStatus, Role, User } from "@/lib/types";
import { STATUSES } from "@/lib/types";

const STATUS_STYLE: Record<RequestStatus, string> = {
  Draft: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  Submitted: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  Approved: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  Rejected: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  Cancelled: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
};

const ACTION_LABEL: Record<RequestStatus, string> = {
  Draft: "Back to Draft",
  Submitted: "Submit",
  Approved: "Approve",
  Rejected: "Reject",
  Cancelled: "Cancel",
};

interface FieldError {
  field: string;
  message: string;
}

function apiErrorMessage(body: unknown, fallback: string): string {
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    body.error &&
    typeof body.error === "object" &&
    "message" in body.error
  ) {
    return String(body.error.message);
  }
  return fallback;
}

export default function Home() {
  const [users, setUsers] = useState<User[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>("creator-1");
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [filter, setFilter] = useState<"All" | RequestStatus>("All");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [formErrors, setFormErrors] = useState<FieldError[]>([]);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const currentUser = useMemo(
    () => users.find((u) => u.id === currentUserId) ?? users[0],
    [users, currentUserId],
  );

  const headers = useCallback((): HeadersInit => {
    if (!currentUser) return {};
    return { "x-user-id": currentUser.id, "x-user-role": currentUser.role };
  }, [currentUser]);

  // Pure fetch (no setState) so the effect below can call it from an
  // async callback; loadRequests wraps it for event handlers.
  const fetchRequests = useCallback(async (): Promise<RequestItem[]> => {
    if (!currentUser) return [];
    const res = await fetch("/api/requests", { headers: headers() });
    const body = await res.json();
    if (!res.ok) throw new Error(apiErrorMessage(body, "Could not load requests."));
    return body.data as RequestItem[];
  }, [currentUser, headers]);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      setRequests(await fetchRequests());
    } catch (err) {
      setNotice({ kind: "err", text: err instanceof Error ? err.message : "Could not load requests." });
    } finally {
      setLoading(false);
    }
  }, [fetchRequests]);

  useEffect(() => {
    fetch("/api/users")
      .then((r) => r.json())
      .then((body) => {
        setUsers(body.data as User[]);
        const saved = window.localStorage.getItem("rwf-user-id");
        if (saved && (body.data as User[]).some((u) => u.id === saved)) {
          setCurrentUserId(saved);
        }
      })
      .catch(() => setNotice({ kind: "err", text: "Could not load demo users." }));
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await fetchRequests();
        if (!cancelled) setRequests(data);
      } catch (err) {
        if (!cancelled)
          setNotice({ kind: "err", text: err instanceof Error ? err.message : "Could not load requests." });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchRequests]);

  function switchUser(id: string) {
    setCurrentUserId(id);
    window.localStorage.setItem("rwf-user-id", id);
    setNotice(null);
    setRejectingId(null);
  }

  async function createRequest(e: React.FormEvent) {
    e.preventDefault();
    setFormErrors([]);
    setNotice(null);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { ...headers(), "Content-Type": "application/json" },
        body: JSON.stringify({ title, description }),
      });
      const body = await res.json();
      if (!res.ok) {
        const details = (body?.error?.details as FieldError[] | undefined) ?? [];
        if (details.length > 0) setFormErrors(details);
        throw new Error(apiErrorMessage(body, "Could not create request."));
      }
      setTitle("");
      setDescription("");
      setNotice({ kind: "ok", text: `Draft created: “${(body.data as RequestItem).title}”.` });
      await loadRequests();
    } catch (err) {
      setNotice({ kind: "err", text: err instanceof Error ? err.message : "Could not create request." });
    }
  }

  async function transition(id: string, status: RequestStatus, rejectionReason?: string) {
    setBusyId(id);
    setNotice(null);
    try {
      const res = await fetch(`/api/requests/${id}`, {
        method: "PATCH",
        headers: { ...headers(), "Content-Type": "application/json" },
        body: JSON.stringify({ status, rejectionReason }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(apiErrorMessage(body, "Transition failed."));
      setRejectingId(null);
      setRejectReason("");
      setNotice({
        kind: "ok",
        text: `“${(body.data as RequestItem).title}” is now ${status}.`,
      });
      await loadRequests();
    } catch (err) {
      setNotice({ kind: "err", text: err instanceof Error ? err.message : "Transition failed." });
    } finally {
      setBusyId(null);
    }
  }

  const visible = filter === "All" ? requests : requests.filter((r) => r.status === filter);
  const counts = useMemo(() => {
    const c: Record<string, number> = { All: requests.length };
    for (const s of STATUSES) c[s] = requests.filter((r) => r.status === s).length;
    return c;
  }, [requests]);

  const fieldError = (field: string) =>
    formErrors.find((e) => e.field === field)?.message;

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Request Workflow</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Draft → Submitted → Approved / Rejected / Cancelled. Roles and
          transitions are enforced by the API — the buttons below only preview
          what the backend allows for the signed-in user.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs font-medium">
          {["Draft", "Submitted", "Approved", "Rejected", "Cancelled"].map((s, i) => (
            <span key={s} className="flex items-center gap-1.5">
              <span className={`rounded-full px-2.5 py-1 ${STATUS_STYLE[s as RequestStatus]}`}>{s}</span>
              {i < 4 && <span className="text-zinc-400">→</span>}
            </span>
          ))}
        </div>
      </header>

      {/* Who is acting */}
      <section className="mb-6 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <label htmlFor="user" className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
          Acting as (demo auth — sent as x-user-id / x-user-role headers)
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          {users.map((u) => (
            <button
              key={u.id}
              onClick={() => switchUser(u.id)}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                currentUser?.id === u.id
                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                  : "border-zinc-300 bg-white hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"
              }`}
            >
              {u.name} · {u.role}
            </button>
          ))}
        </div>
        {currentUser?.role === "Reviewer" && (
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Reviewers can approve or reject Submitted requests, but cannot create or submit them.
          </p>
        )}
      </section>

      {notice && (
        <div
          role="alert"
          className={`mb-6 rounded-lg border px-4 py-3 text-sm ${
            notice.kind === "ok"
              ? "border-green-200 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-300"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Create form — Creators only */}
      {currentUser?.role === "Creator" ? (
        <section className="mb-8 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="font-semibold">Create a draft request</h2>
          <form onSubmit={createRequest} className="mt-3 space-y-3">
            <div>
              <label htmlFor="title" className="text-sm font-medium">Title</label>
              <input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. New laptop for the design team"
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
              {fieldError("title") && <p className="mt-1 text-xs text-red-600">{fieldError("title")}</p>}
            </div>
            <div>
              <label htmlFor="description" className="text-sm font-medium">Description</label>
              <textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="What is needed, and why? (at least 10 characters)"
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
              {fieldError("description") && (
                <p className="mt-1 text-xs text-red-600">{fieldError("description")}</p>
              )}
            </div>
            <button
              type="submit"
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Create draft
            </button>
          </form>
        </section>
      ) : (
        <section className="mb-8 rounded-xl border border-dashed border-zinc-300 p-4 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
          Switch to a Creator above to create a draft request.
        </section>
      )}

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-2">
        {(["All", ...STATUSES] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`rounded-full border px-3 py-1 text-xs font-medium ${
              filter === s
                ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-900"
            }`}
          >
            {s} ({counts[s] ?? 0})
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <p className="text-sm text-zinc-500">Loading requests…</p>
      ) : visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500 dark:border-zinc-700">
          No requests in this status yet.
        </p>
      ) : (
        <ul className="space-y-4">
          {visible.map((r) => {
            const isOwner = currentUser?.id === r.createdBy;
            const allowed = currentUser
              ? allowedNextStatuses({ from: r.status, role: currentUser.role as Role, isOwner: !!isOwner })
              : [];
            return (
              <li
                key={r.id}
                className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{r.title}</h3>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{r.description}</p>
                    <p className="mt-2 text-xs text-zinc-500">
                      Created by {r.createdByName}
                      {isOwner ? " (you)" : ""} · {new Date(r.createdAt).toLocaleDateString()} ·{" "}
                      <code className="font-mono">{r.id}</code>
                    </p>
                    {r.status === "Rejected" && r.rejectionReason && (
                      <p className="mt-2 text-sm text-red-700 dark:text-red-400">
                        Rejection reason: {r.rejectionReason}
                      </p>
                    )}
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[r.status]}`}>
                    {r.status}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {allowed.length === 0 ? (
                    <span className="text-xs text-zinc-500">
                      No actions available for you on a {r.status} request
                      {r.status === "Draft" && !isOwner ? " you do not own" : ""}.
                    </span>
                  ) : (
                    allowed.map((target) =>
                      target === "Rejected" ? (
                        <button
                          key={target}
                          disabled={busyId === r.id}
                          onClick={() => {
                            setRejectingId(r.id);
                            setRejectReason("");
                          }}
                          className="rounded-lg border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950"
                        >
                          Reject
                        </button>
                      ) : (
                        <button
                          key={target}
                          disabled={busyId === r.id}
                          onClick={() => transition(r.id, target)}
                          className="rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-white dark:text-zinc-900"
                        >
                          {ACTION_LABEL[target]}
                        </button>
                      ),
                    )
                  )}
                  <button
                    onClick={() => setExpandedId(expandedId === r.id ? null : r.id)}
                    className="ml-auto text-xs font-medium text-zinc-500 underline underline-offset-2"
                  >
                    {expandedId === r.id ? "Hide history" : "Show history"}
                  </button>
                </div>

                {rejectingId === r.id && (
                  <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-900 dark:bg-red-950">
                    <label htmlFor={`reason-${r.id}`} className="text-sm font-medium text-red-800 dark:text-red-300">
                      Rejection reason (required)
                    </label>
                    <textarea
                      id={`reason-${r.id}`}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      rows={2}
                      className="mt-1 w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm dark:border-red-800 dark:bg-zinc-950"
                    />
                    <div className="mt-2 flex gap-2">
                      <button
                        disabled={busyId === r.id || rejectReason.trim().length < 3}
                        onClick={() => transition(r.id, "Rejected", rejectReason.trim())}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-50"
                      >
                        Confirm rejection
                      </button>
                      <button
                        onClick={() => setRejectingId(null)}
                        className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {expandedId === r.id && (
                  <ol className="mt-3 space-y-1 border-t border-zinc-100 pt-3 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                    {r.history.map((h, i) => (
                      <li key={i}>
                        {h.from ? `${h.from} → ` : ""}{h.to} — {h.byName} ({h.byRole}),{" "}
                        {new Date(h.at).toLocaleString()}
                        {h.note ? ` — “${h.note}”` : ""}
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <footer className="mt-10 border-t border-zinc-200 pt-4 text-xs text-zinc-500 dark:border-zinc-800">
        API: <code className="font-mono">GET / POST /api/requests</code> ·{" "}
        <code className="font-mono">GET / PATCH /api/requests/[id]</code> ·{" "}
        <code className="font-mono">GET /api/users</code>. In-memory data resets on server restart.
        Try the forbidden paths: as a Reviewer, approve a Draft, or as a Creator, submit someone else&apos;s draft — the API answers 403 / 400.
      </footer>
    </main>
  );
}
