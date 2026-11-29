export function eventSlug(name: string, id: string) {
  const title = name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/, "");
  return title ? `${title}-${id}` : `evento-${id}`;
}
