import { test, expect } from "vitest";
import { noticeDate, noticeDay, noticeTime } from "@/components/notifications/notification-utils";

test("Brazilian notification dates use São Paulo midnight even at the year boundary", () => {
  const now = "2027-01-01T03:00:00.000Z";
  const last = "2027-01-01T02:59:00.000Z";
  expect(noticeDay(now, now).label).toBe("Hoje · 01/01/2027");
  expect(noticeDay(last, now).label).toBe("Ontem · 31/12/2026");
  expect(noticeDay("2026-12-20T14:00:00Z", now).label).toBe("20/12/2026");
  expect(noticeTime(now)).toBe("00:00");
  expect(noticeDate(last)).toBe("31/12/2026 às 23:59");
  expect(noticeDate("invalid")).toBe("Data indisponível");
});
