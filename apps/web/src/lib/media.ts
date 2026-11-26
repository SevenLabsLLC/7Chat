/** Same-origin stored images can request a size. An older https URL is returned unchanged. */
export function mediaUrl(url: string | null | undefined, size?: number): string | undefined {
  if (!url) return undefined;
  if (!size || !url.startsWith("/api/v1/media/")) return url;
  const split = url.indexOf("?");
  const path = split === -1 ? url : url.slice(0, split);
  const params = new URLSearchParams(split === -1 ? "" : url.slice(split + 1));
  params.set("size", String(size));
  return `${path}?${params.toString()}`;
}
