import type { SqlDb } from "@discvault/schema";
import { SYNCED_TABLES, type SyncedTableName, validateRowId } from "@discvault/sync-protocol";
import { getState, setState } from "./local-db.js";
import type { OutboxRow } from "./rows.js";

/** Sync & storage screen's "Pending changes" list, oldest first (push order). */
export function listOutbox(db: SqlDb): OutboxRow[] {
  return db.all<OutboxRow>(`SELECT * FROM outbox ORDER BY rowid`);
}

/** "Discard" on one pending change: it is dropped and never pushed. */
export function discardOutboxEntry(db: SqlDb, id: string): void {
  db.run(`DELETE FROM outbox WHERE id = ?`, [id]);
}

export interface ConflictRow {
  id: string;
  table_name: SyncedTableName;
  row_id: string;
  mine_json: string;
  theirs_json: string;
  reason: string;
  created_at: string;
}

export function listConflicts(db: SqlDb): ConflictRow[] {
  return db.all<ConflictRow>(
    `SELECT id, table_name, row_id, mine_json, theirs_json, reason, created_at FROM conflict ORDER BY created_at DESC`,
  );
}

interface ConflictWithOutbox extends ConflictRow {
  outbox_id: string | null;
}

function parseTheirs(row: ConflictRow): Record<string, unknown> | null {
  const theirs: unknown = JSON.parse(row.theirs_json);
  return theirs && typeof theirs === "object" && !Array.isArray(theirs) ? (theirs as Record<string, unknown>) : null;
}

/**
 * §8 overlay F, "keep theirs": drops every unsent local change to the row and lets the next pull
 * bring in the server's *current* row. The `theirs` snapshot is not re-applied: by now the server
 * row may have moved on (another device's edit, or this device's own pack commit), and writing the
 * older snapshot back would roll the row back to a version the pull cursor has already passed.
 */
export function keepTheirs(db: SqlDb, conflictId: string): void {
  const row = db.get<ConflictWithOutbox>(`SELECT * FROM conflict WHERE id = ?`, [conflictId]);
  if (!row) return;
  const theirsVersion = Number(parseTheirs(row)?.version ?? 0);
  db.transaction(() => {
    db.run(`DELETE FROM outbox WHERE table_name = ? AND row_id = ?`, [row.table_name, row.row_id]);
    if (row.table_name === "disc") db.run(`DELETE FROM pending_pack_part WHERE disc_no = ?`, [Number(row.row_id)]);
    // The local row may still carry re-applied local fields under a server version, so mark it stale
    // (version 0) — the pull then overwrites it — and rewind the cursor so that pull includes it.
    const id = validateRowId(row.table_name, row.row_id);
    if (id.ok) db.run(`UPDATE ${row.table_name} SET version = 0 WHERE ${SYNCED_TABLES[row.table_name].primaryKey} = ?`, [id.value]);
    const lastSeq = Number(getState(db, "last_seq") ?? 0);
    setState(db, "last_seq", Math.max(0, Math.min(lastSeq, theirsVersion - 1)));
    db.run(`DELETE FROM conflict WHERE id = ?`, [conflictId]);
  });
}

/**
 * §8 overlay F, "keep mine": clears the conflict and unblocks the local change so the next push
 * retries it — based on the server's current version, so it overwrites theirs instead of hitting
 * the same "already exists" conflict again.
 */
export function dismissConflict(db: SqlDb, conflictId: string): void {
  const row = db.get<ConflictWithOutbox>(`SELECT * FROM conflict WHERE id = ?`, [conflictId]);
  if (!row) return;
  const theirsVersion = Number(parseTheirs(row)?.version ?? 0);
  db.transaction(() => {
    if (row.outbox_id) {
      db.run(`UPDATE outbox SET blocked = 0, last_error = NULL, base_version = max(base_version, ?) WHERE id = ?`, [
        theirsVersion,
        row.outbox_id,
      ]);
    }
    db.run(`DELETE FROM conflict WHERE id = ?`, [conflictId]);
  });
}
