import assert from "node:assert/strict";
import { test } from "vitest";
import { activeShellHref, shellDestinations, shellNavigation } from "../components/dashboard/app-shell-navigation.tsx";

test("navigation and command search stay within the signed-in role", () => {
  for (const [role, prefix] of [["guest", "/convidado"], ["organizer", "/organizador"], ["admin", "/admin"]]) {
    const navigation = shellNavigation(role, { ticketingEnabled: true, canReceive: true });
    const destinations = shellDestinations(navigation);
    assert.ok(destinations.length > 0);
    assert.equal(new Set(destinations.map(item => item.href)).size, destinations.length);
    assert.ok([...destinations, ...navigation.quickLinks].every(item => item.href === prefix || item.href.startsWith(prefix + "/")));
  }
});

test("tickets require the existing flag and organizer receipts also require ownership", () => {
  const has = (navigation, href) => shellDestinations(navigation).some(item => item.href === href);
  assert.equal(has(shellNavigation("guest"), "/convidado/ingressos"), false);
  assert.equal(has(shellNavigation("guest", { ticketingEnabled: true }), "/convidado/ingressos"), true);
  for (const flags of [{}, { canReceive: true }, { ticketingEnabled: true }, { ticketingEnabled: true, canReceive: false }]) {
    assert.equal(has(shellNavigation("organizer", flags), "/organizador/ingressos/recebimentos"), false);
  }
  assert.equal(has(shellNavigation("organizer", { ticketingEnabled: true, canReceive: true }), "/organizador/ingressos/recebimentos"), true);
});

test("admin keeps six groups and all existing navigation destinations", () => {
  const navigation = shellNavigation("admin"), paths = new Set(shellDestinations(navigation).map(item => item.href));
  assert.equal(navigation.groups.length, 6);
  for (const path of ["", "/pendencias", "/planos", "/assinaturas", "/pagamentos", "/ingressos", "/marketing", "/organizadores", "/convidados", "/eventos", "/notificacoes", "/automacoes", "/notificacoes/emails", "/configuracoes/email", "/suporte", "/documentacao", "/configuracoes/integracoes", "/configuracoes", "/saude", "/webhooks", "/logs"]) {
    assert.ok(paths.has("/admin" + path), "Existing destination missing: /admin" + path);
  }
});

test("active navigation chooses the most specific path and respects segment boundaries", () => {
  assert.equal(activeShellHref("/admin/notificacoes/emails", shellNavigation("admin")), "/admin/notificacoes/emails");
  assert.equal(activeShellHref("/organizador/assinatura/pagamentos", shellNavigation("organizer")), "/organizador/assinatura/pagamentos");
  assert.equal(activeShellHref("/convidado/convites/123", shellNavigation("guest")), "/convidado/convites");
  assert.equal(activeShellHref("/convidado/conta/seguranca", shellNavigation("guest")), "/convidado/conta");
  assert.equal(activeShellHref("/convidado/convites-de-outro", shellNavigation("guest")), undefined);
  assert.equal(activeShellHref("/administrador", shellNavigation("admin")), undefined);
});

test("organizer separates ticket revenue from ConvitePlus purchases with distinct icons", () => {
  const navigation = shellNavigation("organizer", { ticketingEnabled: true, canReceive: true });
  const subscriptions = navigation.groups.find(group => group.label === "Planos e créditos");
  const tickets = navigation.groups.find(group => group.label === "Vendas de ingressos");
  assert.deepEqual(subscriptions.items.map(item => item.href), [
    "/organizador/assinatura", "/organizador/assinatura/ofertas", "/organizador/assinatura/pagamentos",
  ]);
  assert.deepEqual(tickets.items.map(item => item.href), ["/organizador/ingressos/recebimentos"]);
  const purchases = subscriptions.items.at(-1);
  assert.equal(purchases.label, "Minhas compras");
  assert.equal(tickets.items[0].label, "Recebimentos de ingressos");
  assert.notEqual(purchases.icon, tickets.items[0].icon);
  assert.deepEqual(navigation.quickLinks.map(item => item.href), [
    "/organizador", "/organizador/eventos", "/organizador/assinatura", "/organizador/conta",
  ]);
  assert.equal(shellNavigation("organizer",{ticketingEnabled:true,canReceive:false}).groups.some(group=>group.label==="Vendas de ingressos"),false);
});

test("admin menu destinations have distinct icons and only the five secondary groups are collapsible", () => {
  const navigation = shellNavigation("admin");
  const items = navigation.groups.flatMap(group => group.items);
  const groupIcons = navigation.groups.flatMap(group => group.icon ? [group.icon] : []);
  assert.equal(navigation.groups[0].label, "Visão do negócio");
  assert.equal(navigation.groups[0].icon, undefined);
  assert.equal(groupIcons.length, 5);
  const allIcons = [...items.map(item => item.icon), ...groupIcons];
  assert.equal(new Set(allIcons).size, allIcons.length);
});
