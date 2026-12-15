import { describe, expect, it, vi, beforeEach } from "vitest";
const mocks = vi.hoisted(() => ({ readSession: vi.fn(), issueSession: vi.fn(), endSession: vi.fn(), clearSessionCookie: vi.fn(), guest: vi.fn(), organizer: vi.fn() }));
vi.mock("@/lib/session", () => ({ readSession: mocks.readSession, issueSession: mocks.issueSession, endSession: mocks.endSession, clearSessionCookie: mocks.clearSessionCookie }));
vi.mock("@/models/GuestAccountDB", () => ({ default: { findOne: mocks.guest } }));
vi.mock("@/models/UserDB", () => ({ default: { findOne: mocks.organizer } }));
import { suspendedIdentity, issueSuspendedSession, endSuspendedSession } from "../lib/suspended-session";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";

const id = new Types.ObjectId();
const request = new NextRequest("https://example.test/organizador/suspensa");
const query = (row: unknown) => ({ select: () => ({ lean: async () => row }) });

beforeEach(() => { vi.resetAllMocks(); });
describe("restricted support identity", () => {
  it("uses only the restricted role and never the ordinary cookie", async () => {
    mocks.readSession.mockResolvedValue(null);
    expect(await suspendedIdentity(request.cookies, "guest")).toBeNull();
    expect(mocks.readSession).toHaveBeenCalledWith(request.cookies, "guest_support");
    expect(mocks.guest).not.toHaveBeenCalled();
  });
  it("checks account ownership, suspension and verified email for both roles", async () => {
    mocks.readSession.mockResolvedValue({ subjectId: id });
    mocks.guest.mockReturnValue(query({ name: "Guest" }));
    mocks.organizer.mockReturnValue(query({ name: "Organizer" }));
    expect(await suspendedIdentity(request.cookies, "guest")).toEqual({ id, name: "Guest", role: "guest" });
    expect(mocks.guest).toHaveBeenCalledWith({ _id: id, active: false, emailVerified: true });
    expect(await suspendedIdentity(request.cookies, "organizer")).toEqual({ id, name: "Organizer", role: "organizer" });
    expect(mocks.organizer).toHaveBeenCalledWith({ _id: id, role: "organizer", active: false, emailVerifiedAt: { $type: "date" } });
    mocks.guest.mockReturnValue(query(null));
    expect(await suspendedIdentity(request.cookies, "guest")).toBeNull();
  });
  it("issues and clears separate support credentials", async () => {
    const response = NextResponse.json({});
    await issueSuspendedSession(response, "organizer", id);
    expect(mocks.clearSessionCookie).toHaveBeenCalledWith(response, "organizer");
    expect(mocks.issueSession).toHaveBeenCalledWith(response, "organizer_support", id);
    await endSuspendedSession(request, response, "organizer");
    expect(mocks.endSession).toHaveBeenCalledWith(request, response, "organizer_support");
  });
});
