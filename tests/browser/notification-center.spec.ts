import { test as base, expect, type APIRequestContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createNotificationFixture, notificationTestOrigin as origin, type NotificationFixture, type NotificationTestActor } from "../helpers/notification-center-fixture";
import type { NotificationFeed, NotificationMutationAction } from "../../lib/notification-center/types";

const test = base.extend<{ notifications: NotificationFixture }>({
  notifications: async ({ baseURL }, provide) => {
    expect(baseURL).toBe(origin);
    const fixture = await createNotificationFixture();
    try { await provide(fixture); } finally { await fixture.dispose(); }
  },
});
const headers = (actor: NotificationTestActor) => ({ Origin: origin, Cookie: `conviteplus_${actor.role}_session=${actor.token}` });
const sourceId = (kind: string, id: { toString(): string }, date: Date) => `${kind}:${id}:${date.getTime()}`;
async function feed(request: APIRequestContext, actor: NotificationTestActor, query: Record<string, string> = {}) {
  const response = await request.get("/api/notification-center?" + new URLSearchParams({ role: actor.role, ...query }), { headers: headers(actor) });
  expect(response.status()).toBe(200);
  return await response.json() as NotificationFeed;
}
async function mutate(request: APIRequestContext, actor: NotificationTestActor, action: NotificationMutationAction, ids: string[], status = 200) {
  const response = await request.patch(`/api/notification-center?role=${actor.role}`, { headers: headers(actor), data: { role: actor.role, action, ids } });
  expect(response.status()).toBe(status);
  return response;
}

test("notification feed authenticates roles, isolates organizations and guests, and rejects mixed ownership atomically", async ({ request, notifications: f }) => {
  expect((await request.get("/api/notification-center?role=guest")).status()).toBe(401);
  expect((await request.get("/api/notification-center?role=organizer", { headers: headers(f.guest) })).status()).toBe(401);
  expect((await request.get("/api/notification-center?role=admin", { headers: headers(f.organizer) })).status()).toBe(401);
  const own = await feed(request, f.guest, { pageSize: "50" });
  expect(own.pagination.total).toBe(28);
  expect(own.counts).toEqual({ total: 28, unread: 27, important: 25, archived: 0 });
  expect(own.items.some(item => item.id.includes(String(f.foreignRequest._id)) || item.id.includes(String(f.legacyRequest._id)))).toBe(false);
  expect(own.items.find(item => item.id.includes(String(f.requests[25]._id)))?.canMarkUnread).toBe(false);
  const organizer = await feed(request, f.organizer, { category: "requests", pageSize: "50" });
  expect(organizer.items).toHaveLength(26);
  expect(organizer.items.every(item => f.eventIds.slice(0, 26).some(id => String(id) === item.eventId))).toBe(true);
  const other = await feed(request, f.otherOrganizer, { category: "requests" });
  expect(other.items.map(item => item.id)).toEqual([sourceId("request", f.foreignRequest._id, f.foreignRequest.createdAt)]);
  const admin = await request.get("/api/notification-center?" + new URLSearchParams({ role: "admin", category: "requests", q: f.label }), { headers: { Origin: origin, Cookie: "conviteplus_admin_session=" + "D".repeat(43) } });
  expect(admin.status()).toBe(200);
  expect((await admin.json() as NotificationFeed).items.map(item => item.id)).toEqual([sourceId("request", f.legacyRequest._id, f.legacyRequest.createdAt)]);
  expect(await f.db.collection("notificationstatedbs").countDocuments({ recipientKey: `guest:${f.guest.id}` })).toBe(0);
  const ownId = sourceId("request", f.requests[0]._id, f.requests[0].updatedAt);
  const foreignId = sourceId("request", f.foreignRequest._id, f.foreignRequest.updatedAt);
  await mutate(request, f.guest, "read", [ownId, foreignId], 404);
  expect((await f.db.collection("participationrequestdbs").findOne({ _id: f.requests[0]._id }))?.guestReadAt).toBeNull();
  expect(await f.db.collection("notificationstatedbs").countDocuments({ recipientKey: `guest:${f.guest.id}` })).toBe(0);
  expect((await feed(request, f.guest)).counts.unread).toBe(27);
});

test("notification search, category filters and pagination cover the complete feed without changing global counts", async ({ request, notifications: f }) => {
  const pages = [];
  for (const page of [1, 2, 3]) pages.push(await feed(request, f.guest, { page: String(page), pageSize: "10" }));
  expect(pages.map(page => page.items.length)).toEqual([10, 10, 8]);
  expect(pages.every(page => page.pagination.total === 28 && page.pagination.totalPages === 3)).toBe(true);
  expect(new Set(pages.flatMap(page => page.items.map(item => item.id))).size).toBe(28);
  const distant = await feed(request, f.guest, { q: "[VIP]", category: "requests", pageSize: "10" });
  expect(distant.items).toHaveLength(1);
  expect(distant.items[0].eventId).toBe(String(f.eventIds[24]));
  expect(distant.counts).toEqual(pages[0].counts);
  const absent = await feed(request, f.guest, { q: `${f.label} inexiste` });
  expect(absent.items).toEqual([]);
  expect(absent.pagination.total).toBe(0);
  expect(absent.counts).toEqual(pages[0].counts);
  const requests = await feed(request, f.guest, { filter: "unread", category: "requests", pageSize: "50" });
  expect(requests.items).toHaveLength(25);
  expect(requests.items.every(item => item.canMarkUnread && item.readAt === null)).toBe(true);
  const visibleTitle = await feed(request, f.organizer, { q: "Presença confirmada", category: "activity" });
  expect(visibleTitle.items.map(item => item.id)).toEqual([sourceId("change", f.change._id, f.change.createdAt)]);
  expect((await request.get("/api/notification-center?role=guest&page=0", { headers: headers(f.guest) })).status()).toBe(400);
});

test("read, unread, archive and restore persist while a later response never inherits the previous receipt", async ({ request, notifications: f }) => {
  const id = sourceId("request", f.requests[0]._id, f.requests[0].updatedAt);
  await mutate(request, f.guest, "read", [id]);
  expect((await feed(request, f.guest)).counts.unread).toBe(26);
  expect((await f.db.collection("participationrequestdbs").findOne({ _id: f.requests[0]._id }))?.updatedAt).toEqual(f.requests[0].updatedAt);
  await mutate(request, f.guest, "archive", [id]);
  expect((await feed(request, f.guest)).counts).toEqual({ total: 27, unread: 26, important: 24, archived: 1 });
  const archived = await feed(request, f.guest, { filter: "archived" });
  expect(archived.items.map(item => item.id)).toEqual([id]);
  expect(archived.items[0].readAt).not.toBeNull();
  await mutate(request, f.guest, "restore", [id]);
  await mutate(request, f.guest, "unread", [id]);
  expect((await feed(request, f.guest)).counts).toEqual({ total: 28, unread: 27, important: 25, archived: 0 });
  const oldRsvp = sourceId("rsvp", f.rsvp._id, f.rsvp.guestResponseAt);
  await mutate(request, f.guest, "read", [oldRsvp]);
  await mutate(request, f.guest, "archive", [oldRsvp]);
  const newer = new Date(f.rsvp.guestResponseAt.getTime() + 5000);
  await f.db.collection("rsvpdbs").updateOne({ _id: f.rsvp._id }, { $set: { status: "maybe", guestResponseAt: newer, guestResponseReadAt: null, guestResponseDismissedAt: null } });
  await mutate(request, f.guest, "read", [oldRsvp], 404);
  const fresh = await feed(request, f.guest, { category: "activity", filter: "unread" });
  expect(fresh.items).toHaveLength(1);
  expect(fresh.items[0].id).toBe(sourceId("rsvp", f.rsvp._id, newer));
  expect(fresh.items[0].readAt).toBeNull();
  expect(fresh.items[0].archivedAt).toBeNull();
  expect((await f.db.collection("rsvpdbs").findOne({ _id: f.rsvp._id }))?.guestResponseReadAt).toBeNull();
});

test("notification preferences persist per account with strict validation and same-origin protection", async ({ request, notifications: f }) => {
  const path = "/api/notification-center/preferences?role=guest";
  const first = await request.get(path, { headers: headers(f.guest) });
  expect(first.status()).toBe(200);
  const initial = await first.json();
  expect(initial.preferences.channels).toEqual({ push: false, email: false });
  const preferences = {
    ...initial.preferences,
    categories: { requests: true, activity: false, billing: true, support: false },
    quietHours: { enabled: true, start: "21:30", end: "07:15", timeZone: "America/Sao_Paulo" },
    groupByEvent: false,
  };
  expect((await request.patch(path, { headers: { ...headers(f.guest), Origin: "https://foreign.invalid" }, data: preferences })).status()).toBe(403);
  expect((await request.patch(path, { headers: headers(f.guest), data: { ...preferences, recipientKey: `guest:${f.otherGuest.id}` } })).status()).toBe(400);
  expect((await request.patch(path, { headers: headers(f.guest), data: { ...preferences, quietHours: { ...preferences.quietHours, start: "25:00" } } })).status()).toBe(400);
  const saved = await request.patch(path, { headers: headers(f.guest), data: preferences });
  expect(saved.status()).toBe(200);
  expect((await saved.json()).preferences).toEqual(preferences);
  const reloaded = await request.get(path, { headers: headers(f.guest) });
  expect((await reloaded.json()).preferences).toEqual(preferences);
  const other = await request.get(path, { headers: headers(f.otherGuest) });
  expect((await other.json()).preferences).toEqual(initial.preferences);
  expect((await request.get(path)).status()).toBe(401);
});

for (const [role, path] of [["guest", "/convidado/notificacoes"], ["organizer", "/organizador/notificacoes"], ["admin", "/admin/notificacoes"]] as const) {
  test(`${role} notification center is accessible in both themes and fits its viewport`, async ({ page, context, notifications: f }, info) => {
    const token = role === "admin" ? "D".repeat(43) : role === "guest" ? f.guest.token : f.organizer.token;
    await context.addCookies([{ name: `conviteplus_${role}_session`, value: token, url: origin, httpOnly: true, sameSite: role === "admin" ? "Strict" : "Lax" }]);
    for (const theme of ["light", "dark"]) {
      await context.addCookies([{ name: "cp_app_theme", value: theme, url: origin }]);
      await page.goto(path);
      const center = page.locator("[data-notification-center]").first();
      await expect(center.getByRole("heading", { name: "Central de notificações", exact: true })).toBeVisible();
      await center.getByRole("button", { name: "Buscar notificações" }).click();
      await center.getByRole("searchbox", { name: "Buscar nas notificações" }).fill(f.label);
      await center.getByRole("button", { name: "Mais opções de notificações" }).click();
      await center.getByRole("button", { name: "Solicitações", exact: true }).click();
      await expect(center.getByRole("button", { name: new RegExp(f.label) }).first()).toBeVisible();
      await expect(center.getByRole("button", { name: "Solicitações", exact: true })).toHaveAttribute("aria-pressed", "true");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      const result = await new AxeBuilder({ page }).include("[data-notification-center]").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      expect(result.violations.map(violation => ({ id: violation.id, targets: violation.nodes.map(node => node.target) }))).toEqual([]);
      await info.attach(`notification-center-${role}-${theme}.png`, { body: await page.screenshot({ fullPage: false }), contentType: "image/png" });
    }
  });
}

test("opening one notification reads only that item and exposes persistent archive, restore and unread actions", async ({ page, context, request, notifications: f }) => {
  await context.addCookies([{ name: "conviteplus_guest_session", value: f.guest.token, url: origin, httpOnly: true, sameSite: "Lax" }]);
  await page.goto("/convidado/notificacoes");
  const center = page.locator("[data-notification-center]").first();
  const detail = center.getByRole("complementary", { name: "Detalhes da notificação" });
  await center.getByRole("button", { name: "Buscar notificações" }).click();
  await center.getByRole("searchbox", { name: "Buscar nas notificações" }).fill("[VIP]");
  const row = center.getByRole("button", { name: /\[VIP\].*Seu pedido de participação foi aprovado/ });
  await expect(row).toBeVisible();
  expect((await feed(request, f.guest)).counts.unread).toBe(27);
  await row.click();
  await expect(detail.getByRole("heading", { name: f.label + " Evento distante [VIP]" })).toBeFocused();
  await expect(detail.getByRole("button", { name: "Marcar como não lida", exact: true })).toBeEnabled();
  await expect.poll(async () => (await feed(request, f.guest)).counts.unread).toBe(26);
  await detail.getByRole("button", { name: "Arquivar", exact: true }).click();
  await expect(detail.getByRole("button", { name: "Restaurar", exact: true })).toBeEnabled();
  await detail.getByRole("button", { name: "Fechar detalhes" }).click();
  await center.getByRole("button", { name: "Mais opções de notificações" }).click();
  await center.getByRole("button", { name: "Arquivadas", exact: true }).click();
  await row.click();
  await detail.getByRole("button", { name: "Restaurar", exact: true }).click();
  await expect(detail.getByRole("button", { name: "Arquivar", exact: true })).toBeEnabled();
  await detail.getByRole("button", { name: "Marcar como não lida", exact: true }).click();
  await expect(detail.getByRole("button", { name: "Marcar como lida", exact: true })).toBeEnabled();
  await expect.poll(async () => (await feed(request, f.guest)).counts.unread).toBe(27);
  await page.reload();
  const persisted = await feed(request, f.guest, { q: "[VIP]" });
  expect(persisted.items[0].readAt).toBeNull();
  expect(persisted.items[0].archivedAt).toBeNull();
  expect((await feed(request, f.guest)).counts.unread).toBe(27);
});

test("notification drawer preserves unread counts, traps focus and restores the trigger on close", async ({ page, context, request, notifications: f }) => {
  await context.addCookies([{ name: "conviteplus_guest_session", value: f.guest.token, url: origin, httpOnly: true, sameSite: "Lax" }]);
  await page.goto("/convidado/notificacoes");
  await expect(page.getByRole("heading", { name: "Central de notificações", exact: true })).toBeVisible();
  const trigger = page.locator("[data-shell-topbar]").getByRole("button", { name: /^Notificações/ });
  await trigger.click();
  const drawer = page.getByRole("dialog", { name: "Notificações", exact: true });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Fechar notificações" })).toBeFocused();
  await expect(drawer.getByRole("button", { name: new RegExp(f.label) }).first()).toBeVisible();
  expect((await feed(request, f.guest)).counts.unread).toBe(27);
  await page.keyboard.press("Shift+Tab");
  await expect.poll(() => drawer.evaluate(node => node.contains(document.activeElement))).toBe(true);
  const bounds = await drawer.boundingBox(), viewport = page.viewportSize()!;
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(-1);
  expect(bounds!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(bounds!.height).toBeLessThanOrEqual(viewport.height + 1);
  expect(bounds!.y).toBeGreaterThanOrEqual(-1);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height + 1);
  if (viewport.width <= 767) {
    expect(bounds!.x).toBeGreaterThanOrEqual(11);
    expect(bounds!.y).toBeGreaterThanOrEqual(11);
    expect(Math.abs(bounds!.x + bounds!.width / 2 - viewport.width / 2)).toBeLessThanOrEqual(2);
    expect(Math.abs(bounds!.y + bounds!.height / 2 - viewport.height / 2)).toBeLessThanOrEqual(2);
  } else {
    expect(Math.abs(bounds!.x + bounds!.width - viewport.width)).toBeLessThanOrEqual(2);
  }
  await page.keyboard.press("Escape");
  await expect(drawer).not.toBeVisible();
  await expect(trigger).toBeFocused();
  expect((await feed(request, f.guest)).counts.unread).toBe(27);
});

test("preferences deep link saves grouping and delivery choices and restores them on reopening", async ({ page, context, request, notifications: f }) => {
  await context.addCookies([{ name: "conviteplus_guest_session", value: f.guest.token, url: origin, httpOnly: true, sameSite: "Lax" }]);
  await page.goto("/convidado/notificacoes?preferencias=1");
  const dialog = page.getByRole("dialog", { name: "Do seu jeito", exact: true });
  await expect(dialog).toBeVisible();
  const grouped = dialog.getByRole("switch", { name: "Agrupar atividades do evento", exact: true });
  await expect(grouped).toHaveAttribute("aria-checked", "true");
  await grouped.click();
  await dialog.getByRole("switch", { name: "Suporte", exact: true }).click();
  await dialog.getByRole("switch", { name: "Horário silencioso", exact: true }).click();
  await dialog.getByRole("button", { name: "Salvar preferências", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  const response = await request.get("/api/notification-center/preferences?role=guest", { headers: headers(f.guest) });
  expect(response.status()).toBe(200);
  const saved = (await response.json()).preferences;
  expect(saved.groupByEvent).toBe(false);
  expect(saved.categories.support).toBe(false);
  expect(saved.quietHours.enabled).toBe(true);
  expect(saved.channels).toEqual({ push: false, email: false });
  const trigger = page.getByRole("button", { name: "Preferências de notificações", exact: true });
  await trigger.click();
  await expect(grouped).toHaveAttribute("aria-checked", "false");
  await expect(dialog.getByRole("switch", { name: "Suporte", exact: true })).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test("a feed failure offers a retry and recovers with real notifications", async ({ page, context, notifications: f }) => {
  await context.addCookies([{ name: "conviteplus_guest_session", value: f.guest.token, url: origin, httpOnly: true, sameSite: "Lax" }]);
  await page.route("**/api/notification-center?**", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ message: "Falha sintética de conexão." }) }));
  await page.goto("/convidado/notificacoes");
  const center = page.locator("[data-notification-center]").first();
  await expect(center.getByRole("alert")).toContainText("Falha sintética de conexão.");
  await page.unroute("**/api/notification-center?**");
  await center.getByRole("button", { name: "Tentar novamente", exact: true }).click();
  await expect(center.getByRole("button", { name: new RegExp(f.label) }).first()).toBeVisible();
  await expect(center.getByRole("alert")).toHaveCount(0);
});
