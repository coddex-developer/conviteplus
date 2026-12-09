/** Only filters already-authorized links for presentation. */
export function eventVisibleNavigation<T extends { id: string; label: string }>(links: readonly T[], selectedId?: string): T[] {
  const rsvp = links.some(link => link.id === "preview" || link.id === "guests");
  return links.filter(link =>
    !["preview", "print"].includes(link.id) &&
    !(rsvp && link.id === "edit") &&
    !(rsvp && link.id === "guests" && selectedId !== "guests")
  ).map(link => link.id === "responses" ? { ...link, label: "Pedidos de participação" } : link);
}
