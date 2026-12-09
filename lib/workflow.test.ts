import { describe, expect, it } from "vitest";
import { allowedNextStatuses, canTransition, isTerminal } from "./workflow";

describe("canTransition — the centralised workflow rules", () => {
  it("lets the owning Creator submit a Draft", () => {
    expect(
      canTransition({ from: "Draft", to: "Submitted", role: "Creator", isOwner: true }),
    ).toEqual({ allowed: true });
  });

  it("blocks a Reviewer from submitting a Draft", () => {
    const r = canTransition({ from: "Draft", to: "Submitted", role: "Reviewer", isOwner: false });
    expect(r.allowed).toBe(false);
    expect(r.reason).toMatch(/Only Creator/);
  });

  it("blocks a Creator from submitting someone else's Draft", () => {
    const r = canTransition({ from: "Draft", to: "Submitted", role: "Creator", isOwner: false });
    expect(r.allowed).toBe(false);
    expect(r.reason).toMatch(/Only the creator/);
  });

  it("lets a Reviewer approve or reject a Submitted request", () => {
    expect(
      canTransition({ from: "Submitted", to: "Approved", role: "Reviewer", isOwner: false }),
    ).toEqual({ allowed: true });
    expect(
      canTransition({ from: "Submitted", to: "Rejected", role: "Reviewer", isOwner: false }),
    ).toEqual({ allowed: true });
  });

  it("blocks a Creator from approving a Submitted request", () => {
    const r = canTransition({ from: "Submitted", to: "Approved", role: "Creator", isOwner: true });
    expect(r.allowed).toBe(false);
  });

  it("blocks approving a Draft (must go through Submitted first)", () => {
    const r = canTransition({ from: "Draft", to: "Approved", role: "Reviewer", isOwner: false });
    expect(r.allowed).toBe(false);
    expect(r.reason).toMatch(/Invalid transition/);
  });

  it("lets the owning Creator cancel a Draft or Submitted request", () => {
    expect(
      canTransition({ from: "Draft", to: "Cancelled", role: "Creator", isOwner: true }),
    ).toEqual({ allowed: true });
    expect(
      canTransition({ from: "Submitted", to: "Cancelled", role: "Creator", isOwner: true }),
    ).toEqual({ allowed: true });
  });

  it("never lets an Approved request be cancelled or changed", () => {
    for (const to of ["Submitted", "Rejected", "Cancelled"] as const) {
      expect(
        canTransition({ from: "Approved", to, role: "Reviewer", isOwner: false }).allowed,
      ).toBe(false);
    }
    expect(isTerminal("Approved")).toBe(true);
    expect(isTerminal("Rejected")).toBe(true);
    expect(isTerminal("Cancelled")).toBe(true);
    expect(isTerminal("Draft")).toBe(false);
  });

  it("rejects a no-op transition", () => {
    expect(
      canTransition({ from: "Draft", to: "Draft", role: "Creator", isOwner: true }).allowed,
    ).toBe(false);
  });
});

describe("allowedNextStatuses", () => {
  it("shows a Reviewer only Approve / Reject on a Submitted request", () => {
    expect(
      allowedNextStatuses({ from: "Submitted", role: "Reviewer", isOwner: false }),
    ).toEqual(["Approved", "Rejected"]);
  });

  it("shows the owning Creator Submit / Cancel on a Draft, and nothing to a non-owner", () => {
    expect(
      allowedNextStatuses({ from: "Draft", role: "Creator", isOwner: true }),
    ).toEqual(["Submitted", "Cancelled"]);
    expect(
      allowedNextStatuses({ from: "Draft", role: "Creator", isOwner: false }),
    ).toEqual([]);
  });
});
