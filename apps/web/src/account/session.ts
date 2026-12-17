import { API_PREFIX, PROTOCOL_HEADER, PROTOCOL_VERSION } from "@discvault/sync-protocol";
import { vaultWorker } from "../db/rpc.js";
import { signOut as authSignOut } from "./auth-client.js";
import { forgetAccount, listLocalAccounts, rememberAccount } from "./local-accounts.js";

export interface AccountResponse {
  user: { id: string; name: string | null; email: string; image: string | null };
  vault: { id: string; name: string };
}

/** Small JSON calls only (account, devices, usage) — sync and pack transfers use `sync/transport.ts`. */
const API_TIMEOUT_MS = 15_000;

/** The server answered with a non-2xx status (as opposed to the request never getting an answer). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function apiRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_PREFIX}${path}`, {
      method,
      credentials: "same-origin",
      headers: {
        [PROTOCOL_HEADER]: String(PROTOCOL_VERSION),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      // A server that accepts the connection but never answers would otherwise leave the app on
      // "Loading DiscVault…" forever; timing out surfaces the Retry screen instead.
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error(`${method} ${path} timed out after ${API_TIMEOUT_MS / 1000}s`);
    }
    throw error;
  }
  if (!response.ok) throw new ApiError(`${method} ${path} failed: ${response.status}`, response.status);
  return response.json() as Promise<T>;
}

/**
 * Runs once the session cookie is set, whether that's right after the Google redirect or on a
 * normal app start while already signed in (§3.3, §3.4): confirms the account and vault with the
 * server, opens that vault's local DB, and registers this device.
 */
export async function bootstrapAccount(): Promise<AccountResponse & { offline?: boolean }> {
  let account: AccountResponse;
  try {
    account = await apiRequest<AccountResponse>("GET", "/account");
  } catch (error) {
    // Offline-first (§3.4): no answer from the server (offline, DNS, timeout) — not a 401 — so open
    // the last account used on this device from its local copy. Sync catches up once back online.
    const cached = error instanceof ApiError ? undefined : listLocalAccounts()[0];
    if (!cached) throw error;
    await vaultWorker().open(cached.vaultId);
    return {
      user: { id: cached.userId, name: cached.name, email: cached.email, image: cached.image },
      vault: { id: cached.vaultId, name: "" },
      offline: true,
    };
  }
  await vaultWorker().open(account.vault.id);

  const deviceId = await vaultWorker().deviceId();
  const deviceName = typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 100) : "DiscVault device";
  await apiRequest("POST", "/devices", { id: deviceId, name: deviceName });

  rememberAccount({
    userId: account.user.id,
    vaultId: account.vault.id,
    email: account.user.email,
    name: account.user.name,
    image: account.user.image,
  });
  return account;
}

/**
 * Ends the Google session but keeps this device's copy of the vault for the next sign-in. The
 * account is forgotten so an offline launch no longer opens it without signing in again.
 */
export async function signOutKeepData(userId: string): Promise<void> {
  // Server first: if this fails (offline) the session cookie is still valid, so nothing local may
  // pretend the user signed out — the next launch would silently sign them straight back in.
  await signOutOfServer();
  forgetAccount(userId);
  await vaultWorker().close();
}

/** Ends the server session, throwing if it didn't (better-auth reports some failures as `{ error }`). */
async function signOutOfServer(): Promise<void> {
  const result = (await authSignOut()) as { error?: { message?: string } | null } | undefined;
  if (result?.error) throw new Error(result.error.message ?? "sign-out failed");
}

/** Signs out of Google and deletes this device's copy of that vault only (§3.4). */
export async function signOutAndWipe(userId: string, vaultId: string): Promise<void> {
  // Server first, for the same reason as signOutKeepData: wiping while the session stays valid would
  // just re-download everything on the next launch.
  await signOutOfServer();
  await vaultWorker().wipe(vaultId);
  forgetAccount(userId);
}
