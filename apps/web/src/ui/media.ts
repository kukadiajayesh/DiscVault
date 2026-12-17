/**
 * Nominal capacity of a disc's media type, in KB. Media type is free text: discs scanned in the app
 * store labels like "DVD-9"/"Blu-ray", seed rows use codes like "DVD9"/"BD25", so both are matched.
 * Unknown types fall back to a single-layer DVD.
 */
export function mediaCapacityKb(mediaType: string | null | undefined): number {
  const t = (mediaType ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (t.startsWith("BD50") || t.includes("BLURAYDL")) return 48_877_568;
  if (t.startsWith("BD") || t.includes("BLURAY")) return 24_438_784;
  if (t.startsWith("DVD9") || t.endsWith("DL")) return 8_343_424;
  if (t.startsWith("CD")) return 720_000;
  return 4_590_208;
}

/** How full a disc is, 0-100, against its media type's nominal capacity. */
export function capacityPct(totalKb: number | null | undefined, mediaType: string | null | undefined): number {
  if (!totalKb || totalKb <= 0) return 0;
  return Math.min(100, (totalKb / mediaCapacityKb(mediaType)) * 100);
}
