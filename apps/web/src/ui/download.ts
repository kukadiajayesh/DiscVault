import { vaultWorker } from "../db/rpc.js";

/**
 * Saves a blob as a file. The object URL is revoked a little later, not right after `click()`:
 * some browsers (Safari) start the download asynchronously and would read a revoked URL.
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Builds a `.dvault` archive of the whole local catalog and downloads it as `<prefix>-YYYY-MM-DD.dvault`. */
export async function downloadVaultArchive(prefix: string): Promise<void> {
  const { zip } = await vaultWorker().exportArchive();
  downloadBlob(new Blob([new Uint8Array(zip)], { type: "application/zip" }), `${prefix}-${new Date().toISOString().slice(0, 10)}.dvault`);
}
