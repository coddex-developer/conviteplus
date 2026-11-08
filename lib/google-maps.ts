const googleMapsHostPattern =
  /^(?:(?:www|maps)\.)?google\.(?:com(?:\.[a-z]{2})?|co(?:\.[a-z]{2})?|[a-z]{2,3})$/i;

export function isGoogleMapsUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (googleMapsHostPattern.test(url.hostname) ||
        url.hostname === "maps.app.goo.gl")
    );
  } catch {
    return false;
  }
}

function coordinatesFrom(value: string | null) {
  if (!value) return null;
  const match = value.match(
    /(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/,
  );
  if (!match) return null;

  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }
  return `${latitude},${longitude}`;
}

export function getGoogleMapsEmbedUrl(
  locationUrl: string,
  fallbackAddress: string,
) {
  if (!isGoogleMapsUrl(locationUrl)) return null;
  const url = new URL(locationUrl);

  const markerCoordinates = url.pathname.match(
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
  );
  const coordinates =
    (markerCoordinates
      ? coordinatesFrom(`${markerCoordinates[1]},${markerCoordinates[2]}`)
      : null) ??
    coordinatesFrom(url.searchParams.get("q")) ??
    coordinatesFrom(url.searchParams.get("query")) ??
    coordinatesFrom(url.pathname.match(/@([^/]+)/)?.[1] ?? null) ??
    coordinatesFrom(url.searchParams.get("ll"));
  const query =
    coordinates ||
    url.searchParams.get("q") ||
    url.searchParams.get("query") ||
    fallbackAddress;
  const embedUrl = new URL("https://www.google.com/maps");
  embedUrl.searchParams.set("output", "embed");
  embedUrl.searchParams.set("q", query);

  const zoom =
    url.searchParams.get("z") ??
    url.pathname.match(/@-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?,(\d{1,2})z/)?.[1];
  if (
    zoom &&
    /^\d{1,2}$/.test(zoom) &&
    Number(zoom) >= 1 &&
    Number(zoom) <= 21
  ) {
    embedUrl.searchParams.set("z", zoom);
  }

  return embedUrl.toString();
}
