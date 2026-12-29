import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import {
  MAX_LIST_DESCRIPTION_LENGTH,
  MAX_LIST_NAME_LENGTH,
  MAX_LISTS_PER_USER,
  MAX_MEMBERS_PER_LIST,
  MIN_LIST_NAME_LENGTH,
} from '../routes/lists';
import { CsvParseError, type ParsedCsvRow, parseCsv } from './csv';
import type { ExportCsvCategory } from './data-export';
import {
  canonicalizeMutedWordContexts,
  DEFAULT_MUTED_WORD_ACTION,
  DEFAULT_MUTED_WORD_CONTEXTS,
  isValidMutedWordAction,
  isValidMutedWordActorScope,
  isValidMutedWordContext,
  isValidMutedWordTarget,
  MAX_MUTED_WORD_LENGTH,
  MAX_MUTED_WORDS_PER_USER,
  type MutedWordAction,
  type MutedWordActorScope,
  type MutedWordContext,
  type MutedWordTarget,
  normalizeMutedWordAction,
  normalizeMutedWordKeyword,
  parseMutedWordContexts,
  serializeMutedWordContexts,
} from './safety';
import {
  computeWindowStartIso,
  evaluateSlidingWindowRateLimit,
} from './sliding-window-rate-limit';

export const MAX_IMPORT_CSV_BYTES = 1024 * 1024; // 1 MiB
export const MAX_IMPORT_CSV_ROWS = 2000;
export const DEFAULT_IMPORT_WINDOW_SECONDS = 60;
export const DEFAULT_IMPORT_MAX_PER_WINDOW = 5;

// D1 enforces a hard cap of 100 bound parameters per SQL statement.
// All chunk sizes below stay strictly within 90-92 bound parameters per statement.
const D1_SAFE_BIND_PARAMS = 90;
const D1_IN_CLAUSE_CHUNK_SIZE = D1_SAFE_BIND_PARAMS; // 90 params (or 91-92 with 1-2 leading scope params)
const D1_BIDIRECTIONAL_IN_CHUNK_SIZE = 45; // 2 scope params + 45 * 2 = 92 <= 100
const D1_THREE_COL_VALUES_CHUNK_SIZE = Math.floor(D1_SAFE_BIND_PARAMS / 3); // 30 rows = 90 params
const D1_FIVE_COL_VALUES_CHUNK_SIZE = Math.floor(D1_SAFE_BIND_PARAMS / 5); // 18 rows = 90 params
const D1_SIX_COL_VALUES_CHUNK_SIZE = Math.floor(D1_SAFE_BIND_PARAMS / 6); // 15 rows = 90 params
const D1_ELEVEN_COL_VALUES_CHUNK_SIZE = Math.floor(D1_SAFE_BIND_PARAMS / 11); // 8 rows = 88 params
const D1_MAX_BATCH_STATEMENTS = 100;

export const CSV_IMPORT_MODES = ['merge', 'overwrite'] as const;
export type CsvImportMode = (typeof CSV_IMPORT_MODES)[number];

export interface ImportRuntimeConfig {
  windowSeconds: number;
  maxPerWindow: number;
}

export interface ImportRateLimitCheck {
  allowed: boolean;
  retryAfterSeconds: number;
  nextAvailableAt: string | null;
}

export interface CsvImportIssue {
  lineNumber: number;
  kind: 'skipped' | 'failed';
  identifier: string;
  reason: string;
}

export interface CsvImportSummary {
  totalRows: number;
  toAdd: number;
  toUpdate: number;
  toRequest: number;
  toSkip: number;
  toFail: number;
  toRemove: number;
}

export interface CsvImportPreviewResult {
  category: ExportCsvCategory;
  mode: CsvImportMode;
  headers: string[];
  summary: CsvImportSummary;
  issues: CsvImportIssue[];
  canApply: boolean;
}

export interface CsvImportExecuteResult {
  category: ExportCsvCategory;
  mode: CsvImportMode;
  summary: {
    totalRows: number;
    imported: number;
    updated: number;
    requested: number;
    skipped: number;
    failed: number;
    removed: number;
  };
  issues: CsvImportIssue[];
  importedAt: string;
}

export class CsvImportValidationError extends Error {
  status: 400;

  constructor(message: string) {
    super(message);
    this.name = 'CsvImportValidationError';
    this.status = 400;
  }
}

export function isValidImportMode(value: string): value is CsvImportMode {
  return (CSV_IMPORT_MODES as readonly string[]).includes(value);
}

function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
  min = 1,
): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min) {
    return fallback;
  }
  return parsed;
}

export function resolveImportConfig(env: {
  IMPORT_CSV_WINDOW_SECONDS?: string;
  IMPORT_CSV_MAX_PER_WINDOW?: string;
}): ImportRuntimeConfig {
  return {
    windowSeconds: parsePositiveInt(
      env.IMPORT_CSV_WINDOW_SECONDS,
      DEFAULT_IMPORT_WINDOW_SECONDS,
      1,
    ),
    maxPerWindow: parsePositiveInt(
      env.IMPORT_CSV_MAX_PER_WINDOW,
      DEFAULT_IMPORT_MAX_PER_WINDOW,
      1,
    ),
  };
}

export async function checkCsvImportRateLimit(
  db: D1Database,
  userId: string,
  category: ExportCsvCategory,
  windowSeconds: number,
  maxPerWindow: number,
  nowMs = Date.now(),
): Promise<ImportRateLimitCheck> {
  const windowStartIso = computeWindowStartIso(nowMs, windowSeconds);
  const rows = await db
    .prepare(
      `SELECT created_at
       FROM user_import_logs
       WHERE user_id = ?
         AND category = ?
         AND status = 'completed'
         AND created_at >= ?
       ORDER BY created_at ASC`,
    )
    .bind(userId, category, windowStartIso)
    .all<{ created_at: string }>();

  const recent = (rows.results ?? []).map((row) => row.created_at);
  return evaluateSlidingWindowRateLimit(
    recent,
    windowSeconds,
    maxPerWindow,
    nowMs,
  );
}

export async function recordImportLog(
  db: D1Database,
  params: {
    userId: string;
    category: ExportCsvCategory;
    mode: CsvImportMode;
    status?: 'completed' | 'failed';
    totalRows: number;
    importedCount: number;
    skippedCount: number;
    failedCount: number;
    removedCount: number;
    createdAt: string;
  },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO user_import_logs (
         id, user_id, category, mode, status,
         total_rows, imported_count, skipped_count, failed_count, removed_count,
         created_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      crypto.randomUUID(),
      params.userId,
      params.category,
      params.mode,
      params.status ?? 'completed',
      params.totalRows,
      params.importedCount,
      params.skippedCount,
      params.failedCount,
      params.removedCount,
      params.createdAt,
    )
    .run();
}

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function runStatementsInBatches<T = Record<string, unknown>>(
  db: D1Database,
  statements: D1PreparedStatement[],
  batchSize = D1_MAX_BATCH_STATEMENTS,
): Promise<D1Result<T>[]> {
  if (statements.length === 0) {
    return [];
  }
  const allResults: D1Result<T>[] = [];
  for (const chunk of chunkArray(statements, batchSize)) {
    if (chunk.length === 0) continue;
    const res = await db.batch<T>(chunk);
    allResults.push(...res);
  }
  return allResults;
}

function buildValuesPlaceholders(rowCount: number, colsPerRow: number): string {
  const rowTuple = `(${Array.from({ length: colsPerRow }, () => '?').join(', ')})`;
  return Array.from({ length: rowCount }, () => rowTuple).join(', ');
}

function buildInClauseStatements<T>(
  items: readonly T[],
  chunkSize: number,
  buildStatement: (placeholders: string, chunk: T[]) => D1PreparedStatement,
): D1PreparedStatement[] {
  const statements: D1PreparedStatement[] = [];
  for (const chunk of chunkArray(items, chunkSize)) {
    if (chunk.length === 0) continue;
    const placeholders = chunk.map(() => '?').join(', ');
    statements.push(buildStatement(placeholders, chunk));
  }
  return statements;
}

function buildMultiRowStatements<T>(
  db: D1Database,
  items: readonly T[],
  chunkSize: number,
  colsPerRow: number,
  appendBindings: (item: T, bindings: unknown[]) => void,
  buildSql: (valuesSql: string) => string,
): D1PreparedStatement[] {
  const statements: D1PreparedStatement[] = [];
  for (const chunk of chunkArray(items, chunkSize)) {
    if (chunk.length === 0) continue;
    const valuesSql = buildValuesPlaceholders(chunk.length, colsPerRow);
    const bindings: unknown[] = [];
    for (const item of chunk) {
      appendBindings(item, bindings);
    }
    statements.push(db.prepare(buildSql(valuesSql)).bind(...bindings));
  }
  return statements;
}

function flattenResultRows<TRow>(
  results: readonly D1Result<unknown>[],
): TRow[] {
  const rows: TRow[] = [];
  for (const res of results) {
    for (const row of (res.results ?? []) as TRow[]) {
      rows.push(row);
    }
  }
  return rows;
}

function countReturnedRows(results: readonly D1Result<unknown>[]): number {
  let count = 0;
  for (const res of results) {
    count += (res.results ?? []).length;
  }
  return count;
}

async function queryRowsInChunks<TItem, TRow>(
  db: D1Database,
  items: readonly TItem[],
  chunkSize: number,
  buildStatement: (placeholders: string, chunk: TItem[]) => D1PreparedStatement,
): Promise<TRow[]> {
  if (items.length === 0) {
    return [];
  }
  const statements = buildInClauseStatements(items, chunkSize, buildStatement);
  const results = await runStatementsInBatches<TRow>(db, statements);
  return flattenResultRows<TRow>(results);
}

function tallyUpsertCounts(items: ReadonlyArray<{ isUpdate: boolean }>): {
  imported: number;
  updated: number;
} {
  let imported = 0;
  let updated = 0;
  for (const item of items) {
    if (item.isUpdate) {
      updated += 1;
    } else {
      imported += 1;
    }
  }
  return { imported, updated };
}

function buildScopedInDeleteStatements(
  db: D1Database,
  table: string,
  scopeCol: string,
  scopeVal: string,
  keyCol: string,
  keys: readonly string[],
): D1PreparedStatement[] {
  return buildInClauseStatements(
    keys,
    D1_IN_CLAUSE_CHUNK_SIZE,
    (placeholders, chunk) =>
      db
        .prepare(
          `DELETE FROM ${table}
           WHERE ${scopeCol} = ? AND ${keyCol} IN (${placeholders})
           RETURNING ${keyCol}`,
        )
        .bind(scopeVal, ...chunk),
  );
}

function buildUserTargetInsertIgnoreStatements(
  db: D1Database,
  table: string,
  userCol: string,
  targetCol: string,
  userId: string,
  targetIds: readonly string[],
  nowIso: string,
): D1PreparedStatement[] {
  return buildMultiRowStatements(
    db,
    targetIds,
    D1_THREE_COL_VALUES_CHUNK_SIZE,
    3,
    (targetId, bindings) => {
      bindings.push(userId, targetId, nowIso);
    },
    (valuesSql) =>
      `INSERT OR IGNORE INTO ${table} (${userCol}, ${targetCol}, created_at)
       VALUES ${valuesSql}
       RETURNING ${targetCol}`,
  );
}

function buildFollowersCountUpdateStatements(
  db: D1Database,
  userIds: readonly string[],
  delta: 1 | -1,
): D1PreparedStatement[] {
  const expr =
    delta === 1 ? 'followers_count + 1' : 'MAX(0, followers_count - 1)';
  return buildInClauseStatements(
    userIds,
    D1_IN_CLAUSE_CHUNK_SIZE,
    (placeholders, chunk) =>
      db
        .prepare(
          `UPDATE users
           SET followers_count = ${expr}
           WHERE id IN (${placeholders})`,
        )
        .bind(...chunk),
  );
}

function charLength(value: string): number {
  return Array.from(value).length;
}

function findColumnIndex(
  normalizedHeaders: readonly string[],
  aliases: readonly string[],
): number {
  for (const alias of aliases) {
    const idx = normalizedHeaders.indexOf(alias);
    if (idx !== -1) return idx;
  }
  return -1;
}

function readCell(row: ParsedCsvRow, index: number): string {
  if (index < 0 || index >= row.values.length) {
    return '';
  }
  return row.values[index] ?? '';
}

function parseOptionalBoolean(
  raw: string,
  defaultValue: boolean,
): { ok: true; value: boolean } | { ok: false } {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) {
    return { ok: true, value: defaultValue };
  }
  if (trimmed === 'true' || trimmed === '1' || trimmed === 'yes') {
    return { ok: true, value: true };
  }
  if (trimmed === 'false' || trimmed === '0' || trimmed === 'no') {
    return { ok: true, value: false };
  }
  return { ok: false };
}

function parseOptionalFutureIso(
  raw: string,
  nowMs: number,
):
  | { ok: true; status: 'none'; value: null }
  | { ok: true; status: 'future'; value: string }
  | { ok: true; status: 'expired'; value: string }
  | { ok: false } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, status: 'none', value: null };
  }
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) {
    return { ok: false };
  }
  const iso = new Date(ms).toISOString();
  if (ms <= nowMs) {
    return { ok: true, status: 'expired', value: iso };
  }
  return { ok: true, status: 'future', value: iso };
}

function parseOptionalEnumCell<T extends string>(params: {
  row: ParsedCsvRow;
  colIdx: number;
  defaultValue: T;
  isValid: (value: string) => value is T;
  identifier: string;
  invalidReason: string;
  issues: CsvImportIssue[];
  normalize?: (raw: string) => string;
}): T | null {
  const raw = readCell(params.row, params.colIdx).trim();
  const normalized = params.normalize ? params.normalize(raw) : raw;
  if (!normalized) {
    return params.defaultValue;
  }
  if (!params.isValid(normalized)) {
    params.issues.push({
      lineNumber: params.row.lineNumber,
      kind: 'failed',
      identifier: params.identifier,
      reason: params.invalidReason,
    });
    return null;
  }
  return normalized;
}

function checkQuotaSlot(params: {
  mode: CsvImportMode;
  hasExisting: boolean;
  currentCount: number;
  maxCount: number;
}): { allowed: true; nextCount: number } | { allowed: false } {
  const takesNewSlot = params.mode === 'overwrite' || !params.hasExisting;
  if (takesNewSlot && params.currentCount >= params.maxCount) {
    return { allowed: false };
  }
  return {
    allowed: true,
    nextCount: takesNewSlot ? params.currentCount + 1 : params.currentCount,
  };
}

interface UserLookupRow {
  id: string;
  status: string;
  is_private: number;
}

function buildUsersByIdsStatements(
  db: D1Database,
  ids: readonly string[],
): D1PreparedStatement[] {
  return buildInClauseStatements(
    ids,
    D1_IN_CLAUSE_CHUNK_SIZE,
    (placeholders, chunk) =>
      db
        .prepare(
          `SELECT id, status, COALESCE(is_private, 0) AS is_private
           FROM users
           WHERE id IN (${placeholders})`,
        )
        .bind(...chunk),
  );
}

function parseUsersByIdsResults(
  results: readonly D1Result<unknown>[],
): Map<string, { active: boolean; isPrivate: boolean }> {
  const map = new Map<string, { active: boolean; isPrivate: boolean }>();
  for (const row of flattenResultRows<UserLookupRow>(results)) {
    map.set(row.id, {
      active: row.status === 'active',
      isPrivate: Boolean(row.is_private),
    });
  }
  return map;
}

function buildOfficialUserIdsStatements(
  db: D1Database,
  ids: readonly string[],
): D1PreparedStatement[] {
  return buildInClauseStatements(
    ids,
    D1_IN_CLAUSE_CHUNK_SIZE,
    (placeholders, chunk) =>
      db
        .prepare(
          `SELECT user_id
           FROM official_accounts
           WHERE user_id IN (${placeholders})`,
        )
        .bind(...chunk),
  );
}

function parseOfficialUserIdsResults(
  results: readonly D1Result<unknown>[],
): Set<string> {
  const set = new Set<string>();
  for (const row of flattenResultRows<{ user_id: string }>(results)) {
    set.add(row.user_id);
  }
  return set;
}

function buildBlockedBetweenStatements(
  db: D1Database,
  userId: string,
  targetIds: readonly string[],
): D1PreparedStatement[] {
  // 45 * 2 + 2 = 92 bind params (safely under D1's 100 bind cap)
  return buildInClauseStatements(
    targetIds,
    D1_BIDIRECTIONAL_IN_CHUNK_SIZE,
    (placeholders, chunk) =>
      db
        .prepare(
          `SELECT blocker_id, blocked_id
           FROM user_blocks
           WHERE (blocker_id = ? AND blocked_id IN (${placeholders}))
              OR (blocked_id = ? AND blocker_id IN (${placeholders}))`,
        )
        .bind(userId, ...chunk, userId, ...chunk),
  );
}

function parseBlockedBetweenResults(
  userId: string,
  results: readonly D1Result<unknown>[],
): Set<string> {
  const blocked = new Set<string>();
  for (const row of flattenResultRows<{
    blocker_id: string;
    blocked_id: string;
  }>(results)) {
    if (row.blocker_id === userId) {
      blocked.add(row.blocked_id);
    } else {
      blocked.add(row.blocker_id);
    }
  }
  return blocked;
}

interface FollowsPlan {
  kind: 'follows';
  headers: string[];
  summary: CsvImportSummary;
  issues: CsvImportIssue[];
  publicToAdd: string[];
  privateToRequest: string[];
  toRemove: string[];
}

interface BlocksPlan {
  kind: 'blocks';
  headers: string[];
  summary: CsvImportSummary;
  issues: CsvImportIssue[];
  toAdd: string[];
  toRemove: string[];
}

interface MutesPlan {
  kind: 'mutes';
  headers: string[];
  summary: CsvImportSummary;
  issues: CsvImportIssue[];
  toUpsert: Array<{
    userId: string;
    muteNotifications: boolean;
    expiresAt: string | null;
    isUpdate: boolean;
  }>;
  toRemove: string[];
}

interface MutedWordsPlan {
  kind: 'muted_words';
  headers: string[];
  summary: CsvImportSummary;
  issues: CsvImportIssue[];
  toUpsert: Array<{
    keyword: string;
    target: MutedWordTarget;
    actorScope: MutedWordActorScope;
    action: MutedWordAction;
    contexts: MutedWordContext[];
    muteNotifications: boolean;
    wholeWord: boolean;
    expiresAt: string | null;
    isUpdate: boolean;
  }>;
  toRemoveKeywords: string[];
}

interface ListsPlan {
  kind: 'lists';
  headers: string[];
  summary: CsvImportSummary;
  issues: CsvImportIssue[];
  listsToCreate: Array<{ name: string; description: string }>;
  listsToUpdate: Array<{ id: string; name: string; description: string }>;
  listIdsToDelete: string[];
  membersToAdd: Array<{
    listName: string;
    existingListId: string | null;
    memberUserId: string;
  }>;
  membersToRemove: Array<{ listId: string; memberUserId: string }>;
}

type CategoryImportPlan =
  FollowsPlan | BlocksPlan | MutesPlan | MutedWordsPlan | ListsPlan;

function parseAndValidateCsvInput(csvText: string) {
  let parsed: ReturnType<typeof parseCsv>;
  try {
    parsed = parseCsv(csvText, { maxDataRows: MAX_IMPORT_CSV_ROWS });
  } catch (err) {
    if (err instanceof CsvParseError) {
      throw new CsvImportValidationError(
        `第 ${err.lineNumber} 行解析失败：${err.message}`,
      );
    }
    throw new CsvImportValidationError('CSV 文件格式无效，无法解析');
  }

  if (parsed.headers.length === 0) {
    throw new CsvImportValidationError(
      'CSV 文件内容为空，请上传包含表头的 CSV 文件',
    );
  }

  return parsed;
}

const USER_ID_ALIASES = [
  'user_id',
  'userid',
  'id',
  'account_id',
  'account_address',
] as const;

const EXPIRES_AT_ALIASES = ['expires_at', 'expire_at'] as const;

interface MuteOptionFields {
  muteNotifications: boolean;
  expiresAt: string | null;
}

function parseMuteOptionFields(params: {
  row: ParsedCsvRow;
  normalizedHeaders: readonly string[];
  muteNotificationsAliases: readonly string[];
  expiresAtAliases?: readonly string[];
  defaultMuteNotifications: boolean;
  nowMs: number;
  identifier: string;
  expiredReason: string;
}):
  | { ok: true; value: MuteOptionFields }
  | { ok: false; issue: CsvImportIssue } {
  const muteNotifIdx = findColumnIndex(
    params.normalizedHeaders,
    params.muteNotificationsAliases,
  );
  const expiresAtIdx = findColumnIndex(
    params.normalizedHeaders,
    params.expiresAtAliases ?? EXPIRES_AT_ALIASES,
  );

  const notifParsed = parseOptionalBoolean(
    readCell(params.row, muteNotifIdx),
    params.defaultMuteNotifications,
  );
  if (!notifParsed.ok) {
    return {
      ok: false,
      issue: {
        lineNumber: params.row.lineNumber,
        kind: 'failed',
        identifier: params.identifier,
        reason: 'mute_notifications 必须为 true 或 false',
      },
    };
  }

  const expiresParsed = parseOptionalFutureIso(
    readCell(params.row, expiresAtIdx),
    params.nowMs,
  );
  if (!expiresParsed.ok) {
    return {
      ok: false,
      issue: {
        lineNumber: params.row.lineNumber,
        kind: 'failed',
        identifier: params.identifier,
        reason: 'expires_at 时间格式无效',
      },
    };
  }
  if (expiresParsed.status === 'expired') {
    return {
      ok: false,
      issue: {
        lineNumber: params.row.lineNumber,
        kind: 'skipped',
        identifier: params.identifier,
        reason: params.expiredReason,
      },
    };
  }

  return {
    ok: true,
    value: {
      muteNotifications: notifParsed.value,
      expiresAt: expiresParsed.value,
    },
  };
}

function collectUserIdImportCandidates<
  TExtra extends object = Record<never, never>,
>(params: {
  csvText: string;
  userId: string;
  missingHeaderMessage: string;
  selfActionReason: string;
  parseRowExtra?: (context: {
    row: ParsedCsvRow;
    normalizedHeaders: readonly string[];
    targetId: string;
    issues: CsvImportIssue[];
  }) => TExtra | null;
}): {
  headers: string[];
  totalRows: number;
  issues: CsvImportIssue[];
  candidates: Array<{ lineNumber: number; targetId: string } & TExtra>;
} {
  const parsed = parseAndValidateCsvInput(params.csvText);
  const userIdIdx = findColumnIndex(parsed.normalizedHeaders, USER_ID_ALIASES);
  if (userIdIdx === -1) {
    throw new CsvImportValidationError(params.missingHeaderMessage);
  }

  const issues: CsvImportIssue[] = [];
  const seen = new Set<string>();
  const candidates: Array<{ lineNumber: number; targetId: string } & TExtra> =
    [];

  for (const row of parsed.rows) {
    const targetId = readCell(row, userIdIdx).trim();
    if (!targetId) {
      issues.push({
        lineNumber: row.lineNumber,
        kind: 'failed',
        identifier: '(空)',
        reason: '缺少 user_id 字段',
      });
      continue;
    }
    if (seen.has(targetId)) {
      issues.push({
        lineNumber: row.lineNumber,
        kind: 'skipped',
        identifier: targetId,
        reason: 'CSV 中存在重复记录',
      });
      continue;
    }
    seen.add(targetId);

    if (targetId === params.userId) {
      issues.push({
        lineNumber: row.lineNumber,
        kind: 'failed',
        identifier: targetId,
        reason: params.selfActionReason,
      });
      continue;
    }

    if (params.parseRowExtra) {
      const extra = params.parseRowExtra({
        row,
        normalizedHeaders: parsed.normalizedHeaders,
        targetId,
        issues,
      });
      if (!extra) {
        continue;
      }
      candidates.push({ lineNumber: row.lineNumber, targetId, ...extra });
    } else {
      candidates.push({
        lineNumber: row.lineNumber,
        targetId,
      } as { lineNumber: number; targetId: string } & TExtra);
    }
  }

  return {
    headers: parsed.headers,
    totalRows: parsed.rows.length,
    issues,
    candidates,
  };
}

function computeOverwriteRemovals(
  mode: CsvImportMode,
  existingKeys: Iterable<string>,
  desiredKeys: ReadonlySet<string>,
): string[] {
  if (mode !== 'overwrite') {
    return [];
  }
  const toRemove: string[] = [];
  for (const existingKey of existingKeys) {
    if (!desiredKeys.has(existingKey)) {
      toRemove.push(existingKey);
    }
  }
  return toRemove;
}

function buildCsvImportSummary(params: {
  totalRows: number;
  toAdd: number;
  toUpdate?: number;
  toRequest?: number;
  toRemove: number;
  issues: readonly CsvImportIssue[];
}): CsvImportSummary {
  let toSkip = 0;
  let toFail = 0;
  for (const issue of params.issues) {
    if (issue.kind === 'skipped') {
      toSkip += 1;
    } else {
      toFail += 1;
    }
  }
  return {
    totalRows: params.totalRows,
    toAdd: params.toAdd,
    toUpdate: params.toUpdate ?? 0,
    toRequest: params.toRequest ?? 0,
    toSkip,
    toFail,
    toRemove: params.toRemove,
  };
}

async function planFollowsImport(
  db: D1Database,
  userId: string,
  csvText: string,
  mode: CsvImportMode,
): Promise<FollowsPlan> {
  const { headers, totalRows, issues, candidates } =
    collectUserIdImportCandidates({
      csvText,
      userId,
      missingHeaderMessage: '关注名单 CSV 缺少必需表头列：user_id',
      selfActionReason: '不能关注自己',
    });

  const candidateIds = candidates.map((c) => c.targetId);
  const userLookupStmts = buildUsersByIdsStatements(db, candidateIds);
  const blockedLookupStmts = buildBlockedBetweenStatements(
    db,
    userId,
    candidateIds,
  );
  const existingFollowsStmt = db
    .prepare('SELECT following_id FROM user_follows WHERE follower_id = ?')
    .bind(userId);
  const existingRequestsStmt = db
    .prepare('SELECT target_id FROM follow_requests WHERE requester_id = ?')
    .bind(userId);

  const batchResults = await runStatementsInBatches<unknown>(db, [
    ...userLookupStmts,
    ...blockedLookupStmts,
    existingFollowsStmt,
    existingRequestsStmt,
  ]);

  const userEnd = userLookupStmts.length;
  const blockedEnd = userEnd + blockedLookupStmts.length;
  const userMap = parseUsersByIdsResults(batchResults.slice(0, userEnd));
  const blockedSet = parseBlockedBetweenResults(
    userId,
    batchResults.slice(userEnd, blockedEnd),
  );
  const existingFollowsRes = batchResults[blockedEnd] as
    | D1Result<{ following_id: string }>
    | undefined;
  const existingRequestsRes = batchResults[blockedEnd + 1] as
    | D1Result<{ target_id: string }>
    | undefined;

  const existingFollows = new Set(
    (existingFollowsRes?.results ?? []).map((r) => r.following_id),
  );
  const existingRequests = new Set(
    (existingRequestsRes?.results ?? []).map((r) => r.target_id),
  );

  const publicToAdd: string[] = [];
  const privateToRequest: string[] = [];
  const desiredFollowSet = new Set<string>();

  for (const item of candidates) {
    const info = userMap.get(item.targetId);
    if (!info?.active) {
      issues.push({
        lineNumber: item.lineNumber,
        kind: 'failed',
        identifier: item.targetId,
        reason: '目标用户不存在或已停用',
      });
      continue;
    }
    if (blockedSet.has(item.targetId)) {
      issues.push({
        lineNumber: item.lineNumber,
        kind: 'failed',
        identifier: item.targetId,
        reason: '因拉黑限制无法关注该用户',
      });
      continue;
    }
    if (existingFollows.has(item.targetId)) {
      desiredFollowSet.add(item.targetId);
      issues.push({
        lineNumber: item.lineNumber,
        kind: 'skipped',
        identifier: item.targetId,
        reason: '已在关注列表中',
      });
      continue;
    }
    if (info.isPrivate) {
      if (existingRequests.has(item.targetId)) {
        issues.push({
          lineNumber: item.lineNumber,
          kind: 'skipped',
          identifier: item.targetId,
          reason: '已发送过关注申请，等待对方审核',
        });
      } else {
        privateToRequest.push(item.targetId);
      }
      continue;
    }
    desiredFollowSet.add(item.targetId);
    publicToAdd.push(item.targetId);
  }

  const toRemove = computeOverwriteRemovals(
    mode,
    existingFollows,
    desiredFollowSet,
  );

  return {
    kind: 'follows',
    headers,
    summary: buildCsvImportSummary({
      totalRows,
      toAdd: publicToAdd.length,
      toRequest: privateToRequest.length,
      toRemove: toRemove.length,
      issues,
    }),
    issues,
    publicToAdd,
    privateToRequest,
    toRemove,
  };
}

async function planBlocksImport(
  db: D1Database,
  userId: string,
  csvText: string,
  mode: CsvImportMode,
): Promise<BlocksPlan> {
  const { headers, totalRows, issues, candidates } =
    collectUserIdImportCandidates({
      csvText,
      userId,
      missingHeaderMessage: '拉黑名单 CSV 缺少必需表头列：user_id',
      selfActionReason: '不能拉黑自己',
    });

  const candidateIds = candidates.map((c) => c.targetId);
  const userLookupStmts = buildUsersByIdsStatements(db, candidateIds);
  const officialLookupStmts = buildOfficialUserIdsStatements(db, candidateIds);
  const existingBlocksStmt = db
    .prepare('SELECT blocked_id FROM user_blocks WHERE blocker_id = ?')
    .bind(userId);

  const batchResults = await runStatementsInBatches<unknown>(db, [
    ...userLookupStmts,
    ...officialLookupStmts,
    existingBlocksStmt,
  ]);

  const userEnd = userLookupStmts.length;
  const officialEnd = userEnd + officialLookupStmts.length;
  const userMap = parseUsersByIdsResults(batchResults.slice(0, userEnd));
  const officialSet = parseOfficialUserIdsResults(
    batchResults.slice(userEnd, officialEnd),
  );
  const existingBlocksRes = batchResults[officialEnd] as
    | D1Result<{ blocked_id: string }>
    | undefined;

  const existingBlocks = new Set(
    (existingBlocksRes?.results ?? []).map((r) => r.blocked_id),
  );

  const toAdd: string[] = [];
  const desiredBlocks = new Set<string>();

  for (const item of candidates) {
    if (!userMap.has(item.targetId)) {
      issues.push({
        lineNumber: item.lineNumber,
        kind: 'failed',
        identifier: item.targetId,
        reason: '目标用户不存在',
      });
      continue;
    }
    if (officialSet.has(item.targetId)) {
      issues.push({
        lineNumber: item.lineNumber,
        kind: 'failed',
        identifier: item.targetId,
        reason: '官方服务账号不可拉黑',
      });
      continue;
    }
    desiredBlocks.add(item.targetId);
    if (existingBlocks.has(item.targetId)) {
      issues.push({
        lineNumber: item.lineNumber,
        kind: 'skipped',
        identifier: item.targetId,
        reason: '已在拉黑名单中',
      });
      continue;
    }
    toAdd.push(item.targetId);
  }

  const toRemove = computeOverwriteRemovals(
    mode,
    existingBlocks,
    desiredBlocks,
  );

  return {
    kind: 'blocks',
    headers,
    summary: buildCsvImportSummary({
      totalRows,
      toAdd: toAdd.length,
      toRemove: toRemove.length,
      issues,
    }),
    issues,
    toAdd,
    toRemove,
  };
}

async function planMutesImport(
  db: D1Database,
  userId: string,
  csvText: string,
  mode: CsvImportMode,
  nowMs: number,
): Promise<MutesPlan> {
  const { headers, totalRows, issues, candidates } =
    collectUserIdImportCandidates({
      csvText,
      userId,
      missingHeaderMessage: '屏蔽名单 CSV 缺少必需表头列：user_id',
      selfActionReason: '不能屏蔽自己',
      parseRowExtra: ({
        row,
        normalizedHeaders,
        targetId,
        issues: rowIssues,
      }) => {
        const optionFields = parseMuteOptionFields({
          row,
          normalizedHeaders,
          muteNotificationsAliases: [
            'mute_notifications',
            'hide_notifications',
          ],
          defaultMuteNotifications: true,
          nowMs,
          identifier: targetId,
          expiredReason: '屏蔽规则已过期，已跳过',
        });
        if (!optionFields.ok) {
          rowIssues.push(optionFields.issue);
          return null;
        }
        return optionFields.value;
      },
    });

  const candidateIds = candidates.map((c) => c.targetId);
  const nowIso = new Date(nowMs).toISOString();
  const userLookupStmts = buildUsersByIdsStatements(db, candidateIds);
  const existingMutesStmt = db
    .prepare(
      `SELECT muted_id, mute_notifications, expires_at
       FROM user_mutes
       WHERE muter_id = ?
         AND (expires_at IS NULL OR expires_at > ?)`,
    )
    .bind(userId, nowIso);

  const batchResults = await runStatementsInBatches<unknown>(db, [
    ...userLookupStmts,
    existingMutesStmt,
  ]);

  const userMap = parseUsersByIdsResults(
    batchResults.slice(0, userLookupStmts.length),
  );
  const existingMutesRes = batchResults[userLookupStmts.length] as
    | D1Result<{
        muted_id: string;
        mute_notifications: number;
        expires_at: string | null;
      }>
    | undefined;

  const existingMutes = new Map(
    (existingMutesRes?.results ?? []).map((r) => [
      r.muted_id,
      {
        muteNotifications: Boolean(r.mute_notifications),
        expiresAt: r.expires_at ?? null,
      },
    ]),
  );

  const toUpsert: MutesPlan['toUpsert'] = [];
  const desiredMutes = new Set<string>();
  let toAddCount = 0;
  let toUpdateCount = 0;

  for (const item of candidates) {
    if (!userMap.has(item.targetId)) {
      issues.push({
        lineNumber: item.lineNumber,
        kind: 'failed',
        identifier: item.targetId,
        reason: '目标用户不存在',
      });
      continue;
    }

    desiredMutes.add(item.targetId);
    const existing = existingMutes.get(item.targetId);
    if (
      existing &&
      existing.muteNotifications === item.muteNotifications &&
      existing.expiresAt === item.expiresAt
    ) {
      issues.push({
        lineNumber: item.lineNumber,
        kind: 'skipped',
        identifier: item.targetId,
        reason: '已在屏蔽名单中且配置一致',
      });
      continue;
    }
    const isUpdate = Boolean(existing);
    if (isUpdate) {
      toUpdateCount += 1;
    } else {
      toAddCount += 1;
    }
    toUpsert.push({
      userId: item.targetId,
      muteNotifications: item.muteNotifications,
      expiresAt: item.expiresAt,
      isUpdate,
    });
  }

  const toRemove = computeOverwriteRemovals(
    mode,
    existingMutes.keys(),
    desiredMutes,
  );

  return {
    kind: 'mutes',
    headers,
    summary: buildCsvImportSummary({
      totalRows,
      toAdd: toAddCount,
      toUpdate: toUpdateCount,
      toRemove: toRemove.length,
      issues,
    }),
    issues,
    toUpsert,
    toRemove,
  };
}

async function planMutedWordsImport(
  db: D1Database,
  userId: string,
  csvText: string,
  mode: CsvImportMode,
  nowMs: number,
): Promise<MutedWordsPlan> {
  const parsed = parseAndValidateCsvInput(csvText);
  const keywordIdx = findColumnIndex(parsed.normalizedHeaders, [
    'keyword',
    'word',
    'phrase',
    'filter',
    'term',
  ]);
  if (keywordIdx === -1) {
    throw new CsvImportValidationError('屏蔽词 CSV 缺少必需表头列：keyword');
  }
  const targetIdx = findColumnIndex(parsed.normalizedHeaders, ['target']);
  const actorScopeIdx = findColumnIndex(parsed.normalizedHeaders, [
    'actor_scope',
    'actorscope',
  ]);
  const actionIdx = findColumnIndex(parsed.normalizedHeaders, [
    'action',
    'filter_action',
    'filteraction',
  ]);
  const contextsIdx = findColumnIndex(parsed.normalizedHeaders, [
    'contexts',
    'context',
  ]);
  const wholeWordIdx = findColumnIndex(parsed.normalizedHeaders, [
    'whole_word',
    'wholeword',
  ]);

  const nowIso = new Date(nowMs).toISOString();
  const existingRes = await db
    .prepare(
      `SELECT keyword, target, actor_scope, action, contexts, mute_notifications, whole_word, expires_at
       FROM user_muted_words
       WHERE user_id = ?
         AND (expires_at IS NULL OR expires_at > ?)`,
    )
    .bind(userId, nowIso)
    .all<{
      keyword: string;
      target: MutedWordTarget;
      actor_scope: MutedWordActorScope;
      action?: string | null;
      contexts?: string | null;
      mute_notifications: number;
      whole_word?: number | null;
      expires_at: string | null;
    }>();

  const existingActive = new Map(
    (existingRes.results ?? []).map((r) => [
      r.keyword,
      {
        target: r.target,
        actorScope: r.actor_scope,
        action: normalizeMutedWordAction(r.action),
        contextsJson: serializeMutedWordContexts(
          parseMutedWordContexts(r.contexts),
        ),
        muteNotifications: Boolean(r.mute_notifications),
        wholeWord: Boolean(r.whole_word),
        expiresAt: r.expires_at ?? null,
      },
    ]),
  );

  const issues: CsvImportIssue[] = [];
  const seenKeywords = new Set<string>();
  const validCandidates: Array<{
    lineNumber: number;
    keyword: string;
    target: MutedWordTarget;
    actorScope: MutedWordActorScope;
    action: MutedWordAction;
    contexts: MutedWordContext[];
    muteNotifications: boolean;
    wholeWord: boolean;
    expiresAt: string | null;
  }> = [];

  for (const row of parsed.rows) {
    const rawKeyword = readCell(row, keywordIdx);
    const keyword = normalizeMutedWordKeyword(rawKeyword);
    if (!keyword) {
      issues.push({
        lineNumber: row.lineNumber,
        kind: 'failed',
        identifier: rawKeyword.trim() || '(空)',
        reason: '屏蔽词不能为空',
      });
      continue;
    }
    if (keyword.length > MAX_MUTED_WORD_LENGTH) {
      issues.push({
        lineNumber: row.lineNumber,
        kind: 'failed',
        identifier: keyword.slice(0, 24),
        reason: `屏蔽词长度不能超过 ${MAX_MUTED_WORD_LENGTH} 个字符`,
      });
      continue;
    }
    if (seenKeywords.has(keyword)) {
      issues.push({
        lineNumber: row.lineNumber,
        kind: 'skipped',
        identifier: keyword,
        reason: 'CSV 中存在重复屏蔽词',
      });
      continue;
    }
    seenKeywords.add(keyword);

    const target = parseOptionalEnumCell({
      row,
      colIdx: targetIdx,
      defaultValue: 'both',
      isValid: isValidMutedWordTarget,
      identifier: keyword,
      invalidReason: 'target 无效（支持 content / tag / both）',
      issues,
    });
    if (!target) continue;

    const actorScope = parseOptionalEnumCell({
      row,
      colIdx: actorScopeIdx,
      defaultValue: 'all',
      isValid: isValidMutedWordActorScope,
      identifier: keyword,
      invalidReason: 'actor_scope 无效（支持 all / exclude_following）',
      issues,
    });
    if (!actorScope) continue;

    const action = parseOptionalEnumCell({
      row,
      colIdx: actionIdx,
      defaultValue: DEFAULT_MUTED_WORD_ACTION,
      isValid: isValidMutedWordAction,
      identifier: keyword,
      invalidReason: 'action 无效（支持 hide / warn）',
      issues,
      normalize: (raw) => raw.toLowerCase(),
    });
    if (!action) continue;

    const rawContexts = readCell(row, contextsIdx).trim();
    let hasExplicitContexts = false;
    let contexts: MutedWordContext[] = [...DEFAULT_MUTED_WORD_CONTEXTS];
    if (rawContexts) {
      let rawTokens: unknown[] | null = null;
      if (rawContexts.startsWith('[')) {
        try {
          const parsedJson: unknown = JSON.parse(rawContexts);
          if (Array.isArray(parsedJson)) {
            rawTokens = parsedJson;
          }
        } catch {
          rawTokens = null;
        }
      } else {
        rawTokens = rawContexts
          .split(/[|,;]+/)
          .map((item) => item.trim())
          .filter(Boolean);
      }

      if (!rawTokens || rawTokens.length === 0) {
        issues.push({
          lineNumber: row.lineNumber,
          kind: 'failed',
          identifier: keyword,
          reason:
            'contexts 无效（支持 home / discover / profile / notifications）',
        });
        continue;
      }

      const validContexts: MutedWordContext[] = [];
      let hasInvalidContext = false;
      for (const token of rawTokens) {
        if (typeof token !== 'string') {
          hasInvalidContext = true;
          break;
        }
        const normalizedToken = token.trim().toLowerCase();
        if (!isValidMutedWordContext(normalizedToken)) {
          hasInvalidContext = true;
          break;
        }
        validContexts.push(normalizedToken);
      }
      if (hasInvalidContext || validContexts.length === 0) {
        issues.push({
          lineNumber: row.lineNumber,
          kind: 'failed',
          identifier: keyword,
          reason:
            'contexts 无效（支持 home / discover / profile / notifications）',
        });
        continue;
      }
      contexts = canonicalizeMutedWordContexts(validContexts);
      hasExplicitContexts = true;
    }

    const optionFields = parseMuteOptionFields({
      row,
      normalizedHeaders: parsed.normalizedHeaders,
      muteNotificationsAliases: ['mute_notifications', 'mutenotifications'],
      defaultMuteNotifications: false,
      nowMs,
      identifier: keyword,
      expiredReason: '屏蔽词规则已过期，已跳过',
    });
    if (!optionFields.ok) {
      issues.push(optionFields.issue);
      continue;
    }

    const wholeWordParsed = parseOptionalBoolean(
      readCell(row, wholeWordIdx),
      false,
    );
    if (!wholeWordParsed.ok) {
      issues.push({
        lineNumber: row.lineNumber,
        kind: 'failed',
        identifier: keyword,
        reason: 'whole_word 无效（支持 true / false / 1 / 0）',
      });
      continue;
    }

    const muteNotifications = hasExplicitContexts
      ? contexts.includes('notifications')
      : optionFields.value.muteNotifications;

    validCandidates.push({
      lineNumber: row.lineNumber,
      keyword,
      target,
      actorScope,
      action,
      contexts,
      muteNotifications,
      wholeWord: wholeWordParsed.value,
      expiresAt: optionFields.value.expiresAt,
    });
  }

  const toUpsert: MutedWordsPlan['toUpsert'] = [];
  const desiredKeywords = new Set<string>();
  let toAddCount = 0;
  let toUpdateCount = 0;
  let projectedCount = mode === 'merge' ? existingActive.size : 0;

  for (const item of validCandidates) {
    const existing = existingActive.get(item.keyword);
    const quota = checkQuotaSlot({
      mode,
      hasExisting: Boolean(existing),
      currentCount: projectedCount,
      maxCount: MAX_MUTED_WORDS_PER_USER,
    });
    if (!quota.allowed) {
      issues.push({
        lineNumber: item.lineNumber,
        kind: 'failed',
        identifier: item.keyword,
        reason: `超出最多 ${MAX_MUTED_WORDS_PER_USER} 条屏蔽词上限`,
      });
      continue;
    }

    projectedCount = quota.nextCount;
    desiredKeywords.add(item.keyword);

    const itemContextsJson = serializeMutedWordContexts(item.contexts);
    if (
      existing &&
      existing.target === item.target &&
      existing.actorScope === item.actorScope &&
      existing.action === item.action &&
      existing.contextsJson === itemContextsJson &&
      existing.muteNotifications === item.muteNotifications &&
      existing.wholeWord === item.wholeWord &&
      existing.expiresAt === item.expiresAt
    ) {
      issues.push({
        lineNumber: item.lineNumber,
        kind: 'skipped',
        identifier: item.keyword,
        reason: '屏蔽词已存在且配置一致',
      });
      continue;
    }
    const isUpdate = Boolean(existing);
    if (isUpdate) {
      toUpdateCount += 1;
    } else {
      toAddCount += 1;
    }
    toUpsert.push({
      keyword: item.keyword,
      target: item.target,
      actorScope: item.actorScope,
      action: item.action,
      contexts: item.contexts,
      muteNotifications: item.muteNotifications,
      wholeWord: item.wholeWord,
      expiresAt: item.expiresAt,
      isUpdate,
    });
  }

  const toRemoveKeywords = computeOverwriteRemovals(
    mode,
    existingActive.keys(),
    desiredKeywords,
  );

  return {
    kind: 'muted_words',
    headers: parsed.headers,
    summary: buildCsvImportSummary({
      totalRows: parsed.rows.length,
      toAdd: toAddCount,
      toUpdate: toUpdateCount,
      toRemove: toRemoveKeywords.length,
      issues,
    }),
    issues,
    toUpsert,
    toRemoveKeywords,
  };
}

async function planListsImport(
  db: D1Database,
  userId: string,
  csvText: string,
  mode: CsvImportMode,
): Promise<ListsPlan> {
  const parsed = parseAndValidateCsvInput(csvText);
  const listNameIdx = findColumnIndex(parsed.normalizedHeaders, [
    'list_name',
    'name',
    'title',
  ]);
  if (listNameIdx === -1) {
    throw new CsvImportValidationError(
      '自定义列表 CSV 缺少必需表头列：list_name',
    );
  }
  const listDescIdx = findColumnIndex(parsed.normalizedHeaders, [
    'list_description',
    'description',
  ]);
  const memberIdIdx = findColumnIndex(parsed.normalizedHeaders, [
    'member_user_id',
    'user_id',
    'member_id',
    'account_address',
  ]);

  const issues: CsvImportIssue[] = [];
  const parsedRows: Array<{
    lineNumber: number;
    listName: string;
    description: string;
    memberUserId: string;
  }> = [];

  for (const row of parsed.rows) {
    const listName = readCell(row, listNameIdx).trim();
    const listNameLen = charLength(listName);
    if (
      listNameLen < MIN_LIST_NAME_LENGTH ||
      listNameLen > MAX_LIST_NAME_LENGTH
    ) {
      issues.push({
        lineNumber: row.lineNumber,
        kind: 'failed',
        identifier: listName.slice(0, 24) || '(空)',
        reason: `列表名称长度需在 ${MIN_LIST_NAME_LENGTH} 到 ${MAX_LIST_NAME_LENGTH} 个字符之间`,
      });
      continue;
    }

    const description = readCell(row, listDescIdx).trim();
    if (charLength(description) > MAX_LIST_DESCRIPTION_LENGTH) {
      issues.push({
        lineNumber: row.lineNumber,
        kind: 'failed',
        identifier: listName,
        reason: `列表简介不能超过 ${MAX_LIST_DESCRIPTION_LENGTH} 个字符`,
      });
      continue;
    }

    const memberUserId = readCell(row, memberIdIdx).trim();
    parsedRows.push({
      lineNumber: row.lineNumber,
      listName,
      description,
      memberUserId,
    });
  }

  const memberIds = Array.from(
    new Set(parsedRows.map((r) => r.memberUserId).filter(Boolean)),
  );

  const existingListsStmt = db
    .prepare(
      `SELECT id, name, description
       FROM user_lists
       WHERE owner_id = ?
       ORDER BY created_at ASC`,
    )
    .bind(userId);
  const userLookupStmts = buildUsersByIdsStatements(db, memberIds);
  const blockedLookupStmts = buildBlockedBetweenStatements(
    db,
    userId,
    memberIds,
  );

  const preReadResults = await runStatementsInBatches<unknown>(db, [
    existingListsStmt,
    ...userLookupStmts,
    ...blockedLookupStmts,
  ]);

  const existingListsRes = preReadResults[0] as
    | D1Result<{ id: string; name: string; description: string }>
    | undefined;
  const userEnd = 1 + userLookupStmts.length;
  const userMap = parseUsersByIdsResults(preReadResults.slice(1, userEnd));
  const blockedSet = parseBlockedBetweenResults(
    userId,
    preReadResults.slice(userEnd),
  );

  const existingLists = existingListsRes?.results ?? [];
  const existingByName = new Map<
    string,
    { id: string; name: string; description: string }
  >();
  for (const list of existingLists) {
    if (!existingByName.has(list.name)) {
      existingByName.set(list.name, list);
    }
  }

  const existingMembersByListId = new Map<string, Set<string>>();
  const existingMemberRows = await queryRowsInChunks<
    string,
    { list_id: string; member_user_id: string }
  >(
    db,
    existingLists.map((l) => l.id),
    D1_IN_CLAUSE_CHUNK_SIZE,
    (placeholders, chunk) =>
      db
        .prepare(
          `SELECT list_id, member_user_id
           FROM user_list_members
           WHERE list_id IN (${placeholders})`,
        )
        .bind(...chunk),
  );
  for (const row of existingMemberRows) {
    const set = existingMembersByListId.get(row.list_id) ?? new Set<string>();
    set.add(row.member_user_id);
    existingMembersByListId.set(row.list_id, set);
  }

  const listsToCreate: ListsPlan['listsToCreate'] = [];
  const listsToUpdate: ListsPlan['listsToUpdate'] = [];
  const membersToAdd: ListsPlan['membersToAdd'] = [];
  const membersToRemove: ListsPlan['membersToRemove'] = [];

  const acceptedListNames = new Set<string>();
  const rejectedListNames = new Set<string>();
  const listDescriptionMap = new Map<string, string>();
  const seenPairs = new Set<string>();
  const projectedMemberCounts = new Map<string, number>();
  const desiredMembersByListName = new Map<string, Set<string>>();

  let projectedListCount = mode === 'merge' ? existingLists.length : 0;
  let toAddCount = 0;
  let toUpdateCount = 0;

  const pushListLimitIssue = (row: (typeof parsedRows)[number]) => {
    issues.push({
      lineNumber: row.lineNumber,
      kind: 'failed',
      identifier: row.memberUserId
        ? `${row.listName} / ${row.memberUserId}`
        : row.listName,
      reason: `超出最多 ${MAX_LISTS_PER_USER} 个自定义列表上限`,
    });
  };

  for (const row of parsedRows) {
    if (rejectedListNames.has(row.listName)) {
      pushListLimitIssue(row);
      continue;
    }

    const existingList = existingByName.get(row.listName) ?? null;

    if (!acceptedListNames.has(row.listName)) {
      const listQuota = checkQuotaSlot({
        mode,
        hasExisting: Boolean(existingList),
        currentCount: projectedListCount,
        maxCount: MAX_LISTS_PER_USER,
      });
      if (!listQuota.allowed) {
        rejectedListNames.add(row.listName);
        pushListLimitIssue(row);
        continue;
      }
      projectedListCount = listQuota.nextCount;
      acceptedListNames.add(row.listName);
      listDescriptionMap.set(row.listName, row.description);
      desiredMembersByListName.set(row.listName, new Set());
      if (existingList) {
        const currentCount =
          mode === 'merge'
            ? (existingMembersByListId.get(existingList.id)?.size ?? 0)
            : 0;
        projectedMemberCounts.set(row.listName, currentCount);
        const nextDesc =
          mode === 'overwrite'
            ? row.description
            : row.description || existingList.description;
        if (nextDesc !== existingList.description) {
          listsToUpdate.push({
            id: existingList.id,
            name: row.listName,
            description: nextDesc,
          });
          toUpdateCount += 1;
        }
      } else {
        projectedMemberCounts.set(row.listName, 0);
        listsToCreate.push({
          name: row.listName,
          description: row.description,
        });
        if (!row.memberUserId) {
          toAddCount += 1;
        }
      }
    } else if (row.description && !listDescriptionMap.get(row.listName)) {
      listDescriptionMap.set(row.listName, row.description);
      const createdEntry = listsToCreate.find((l) => l.name === row.listName);
      if (createdEntry) {
        createdEntry.description = row.description;
      }
    }

    if (!row.memberUserId) {
      if (existingList) {
        issues.push({
          lineNumber: row.lineNumber,
          kind: 'skipped',
          identifier: row.listName,
          reason: '列表已存在（无成员记录）',
        });
      }
      continue;
    }

    const pairKey = `${row.listName}\u0000${row.memberUserId}`;
    if (seenPairs.has(pairKey)) {
      issues.push({
        lineNumber: row.lineNumber,
        kind: 'skipped',
        identifier: `${row.listName} / ${row.memberUserId}`,
        reason: 'CSV 中存在重复列表成员记录',
      });
      continue;
    }
    seenPairs.add(pairKey);

    if (!userMap.has(row.memberUserId)) {
      issues.push({
        lineNumber: row.lineNumber,
        kind: 'failed',
        identifier: `${row.listName} / ${row.memberUserId}`,
        reason: '目标成员用户不存在',
      });
      continue;
    }

    if (blockedSet.has(row.memberUserId)) {
      issues.push({
        lineNumber: row.lineNumber,
        kind: 'failed',
        identifier: `${row.listName} / ${row.memberUserId}`,
        reason: '因拉黑限制无法将该用户加入列表',
      });
      continue;
    }

    const existingMemberSet = existingList
      ? existingMembersByListId.get(existingList.id)
      : undefined;
    const alreadyMember = Boolean(existingMemberSet?.has(row.memberUserId));

    const currentProjected = projectedMemberCounts.get(row.listName) ?? 0;
    const memberQuota = checkQuotaSlot({
      mode,
      hasExisting: alreadyMember,
      currentCount: currentProjected,
      maxCount: MAX_MEMBERS_PER_LIST,
    });
    if (!memberQuota.allowed) {
      issues.push({
        lineNumber: row.lineNumber,
        kind: 'failed',
        identifier: `${row.listName} / ${row.memberUserId}`,
        reason: `超出单个列表最多 ${MAX_MEMBERS_PER_LIST} 名成员上限`,
      });
      continue;
    }

    projectedMemberCounts.set(row.listName, memberQuota.nextCount);
    desiredMembersByListName.get(row.listName)?.add(row.memberUserId);

    if (alreadyMember) {
      issues.push({
        lineNumber: row.lineNumber,
        kind: 'skipped',
        identifier: `${row.listName} / ${row.memberUserId}`,
        reason: '该用户已在列表中',
      });
      continue;
    }

    membersToAdd.push({
      listName: row.listName,
      existingListId: existingList ? existingList.id : null,
      memberUserId: row.memberUserId,
    });
    toAddCount += 1;
  }

  const listIdsToDelete: string[] = [];
  if (mode === 'overwrite') {
    for (const existingList of existingLists) {
      if (!acceptedListNames.has(existingList.name)) {
        listIdsToDelete.push(existingList.id);
      } else {
        const desired = desiredMembersByListName.get(existingList.name);
        const existingMembers = existingMembersByListId.get(existingList.id);
        if (existingMembers) {
          for (const memberId of existingMembers) {
            if (!desired?.has(memberId)) {
              membersToRemove.push({
                listId: existingList.id,
                memberUserId: memberId,
              });
            }
          }
        }
      }
    }
  }

  return {
    kind: 'lists',
    headers: parsed.headers,
    summary: buildCsvImportSummary({
      totalRows: parsed.rows.length,
      toAdd: toAddCount,
      toUpdate: toUpdateCount,
      toRemove: listIdsToDelete.length + membersToRemove.length,
      issues,
    }),
    issues,
    listsToCreate,
    listsToUpdate,
    listIdsToDelete,
    membersToAdd,
    membersToRemove,
  };
}

async function buildImportPlan(
  db: D1Database,
  userId: string,
  category: ExportCsvCategory,
  csvText: string,
  mode: CsvImportMode,
  nowMs: number,
): Promise<CategoryImportPlan> {
  switch (category) {
    case 'follows':
      return planFollowsImport(db, userId, csvText, mode);
    case 'blocks':
      return planBlocksImport(db, userId, csvText, mode);
    case 'mutes':
      return planMutesImport(db, userId, csvText, mode, nowMs);
    case 'muted_words':
      return planMutedWordsImport(db, userId, csvText, mode, nowMs);
    case 'lists':
      return planListsImport(db, userId, csvText, mode);
  }
}

export async function previewCategoryCsvImport(
  db: D1Database,
  userId: string,
  category: ExportCsvCategory,
  csvText: string,
  mode: CsvImportMode,
  now = new Date(),
): Promise<CsvImportPreviewResult> {
  const plan = await buildImportPlan(
    db,
    userId,
    category,
    csvText,
    mode,
    now.getTime(),
  );
  const { summary } = plan;
  const canApply =
    summary.toAdd + summary.toUpdate + summary.toRequest + summary.toRemove > 0;

  return {
    category,
    mode,
    headers: plan.headers,
    summary,
    issues: plan.issues,
    canApply,
  };
}

export async function executeCategoryCsvImport(
  db: D1Database,
  userId: string,
  category: ExportCsvCategory,
  csvText: string,
  mode: CsvImportMode,
  now = new Date(),
): Promise<CsvImportExecuteResult> {
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const plan = await buildImportPlan(
    db,
    userId,
    category,
    csvText,
    mode,
    nowMs,
  );

  let imported = 0;
  let updated = 0;
  let requested = 0;
  let removed = 0;

  switch (plan.kind) {
    case 'follows': {
      const deleteStatements = buildScopedInDeleteStatements(
        db,
        'user_follows',
        'follower_id',
        userId,
        'following_id',
        plan.toRemove,
      );
      const insertStatements = buildUserTargetInsertIgnoreStatements(
        db,
        'user_follows',
        'follower_id',
        'following_id',
        userId,
        plan.publicToAdd,
        nowIso,
      );
      const reqStatements = buildUserTargetInsertIgnoreStatements(
        db,
        'follow_requests',
        'requester_id',
        'target_id',
        userId,
        plan.privateToRequest,
        nowIso,
      );

      const mutationResults = await runStatementsInBatches<unknown>(db, [
        ...deleteStatements,
        ...insertStatements,
        ...reqStatements,
      ]);

      const delEnd = deleteStatements.length;
      const insEnd = delEnd + insertStatements.length;

      const actuallyRemoved = flattenResultRows<{ following_id: string }>(
        mutationResults.slice(0, delEnd),
      ).map((row) => row.following_id);
      removed = actuallyRemoved.length;

      const newlyFollowed = flattenResultRows<{ following_id: string }>(
        mutationResults.slice(delEnd, insEnd),
      ).map((row) => row.following_id);
      imported = newlyFollowed.length;

      requested = countReturnedRows(mutationResults.slice(insEnd));

      await runStatementsInBatches(db, [
        ...buildFollowersCountUpdateStatements(db, actuallyRemoved, -1),
        ...buildFollowersCountUpdateStatements(db, newlyFollowed, 1),
      ]);
      break;
    }

    case 'blocks': {
      const delBlockStatements = buildScopedInDeleteStatements(
        db,
        'user_blocks',
        'blocker_id',
        userId,
        'blocked_id',
        plan.toRemove,
      );
      const insBlockStatements = buildUserTargetInsertIgnoreStatements(
        db,
        'user_blocks',
        'blocker_id',
        'blocked_id',
        userId,
        plan.toAdd,
        nowIso,
      );

      const delFollowStatements = buildInClauseStatements(
        plan.toAdd,
        D1_BIDIRECTIONAL_IN_CHUNK_SIZE,
        (placeholders, chunk) =>
          db
            .prepare(
              `DELETE FROM user_follows
               WHERE (follower_id = ? AND following_id IN (${placeholders}))
                  OR (following_id = ? AND follower_id IN (${placeholders}))
               RETURNING follower_id, following_id`,
            )
            .bind(userId, ...chunk, userId, ...chunk),
      );

      const delRequestStatements = buildInClauseStatements(
        plan.toAdd,
        D1_BIDIRECTIONAL_IN_CHUNK_SIZE,
        (placeholders, chunk) =>
          db
            .prepare(
              `DELETE FROM follow_requests
               WHERE (requester_id = ? AND target_id IN (${placeholders}))
                  OR (target_id = ? AND requester_id IN (${placeholders}))`,
            )
            .bind(userId, ...chunk, userId, ...chunk),
      );

      const mutationResults = await runStatementsInBatches<unknown>(db, [
        ...delBlockStatements,
        ...insBlockStatements,
        ...delFollowStatements,
        ...delRequestStatements,
      ]);

      const delBlockEnd = delBlockStatements.length;
      const insBlockEnd = delBlockEnd + insBlockStatements.length;
      const delFollowEnd = insBlockEnd + delFollowStatements.length;

      removed = countReturnedRows(mutationResults.slice(0, delBlockEnd));
      imported = countReturnedRows(
        mutationResults.slice(delBlockEnd, insBlockEnd),
      );

      const unfollowedTargetIds: string[] = [];
      let removedOwnFollowers = 0;
      for (const row of flattenResultRows<{
        follower_id: string;
        following_id: string;
      }>(mutationResults.slice(insBlockEnd, delFollowEnd))) {
        if (row.follower_id === userId) {
          unfollowedTargetIds.push(row.following_id);
        }
        if (row.following_id === userId) {
          removedOwnFollowers += 1;
        }
      }

      const counterStatements = buildFollowersCountUpdateStatements(
        db,
        unfollowedTargetIds,
        -1,
      );
      if (removedOwnFollowers > 0) {
        counterStatements.push(
          db
            .prepare(
              `UPDATE users
               SET followers_count = MAX(0, followers_count - ?)
               WHERE id = ?`,
            )
            .bind(removedOwnFollowers, userId),
        );
      }
      await runStatementsInBatches(db, counterStatements);
      break;
    }

    case 'mutes': {
      const delStatements = buildScopedInDeleteStatements(
        db,
        'user_mutes',
        'muter_id',
        userId,
        'muted_id',
        plan.toRemove,
      );

      const upsertStatements = buildMultiRowStatements(
        db,
        plan.toUpsert,
        D1_FIVE_COL_VALUES_CHUNK_SIZE,
        5,
        (item, bindings) => {
          bindings.push(
            userId,
            item.userId,
            item.muteNotifications ? 1 : 0,
            item.expiresAt,
            nowIso,
          );
        },
        (valuesSql) =>
          `INSERT INTO user_mutes (muter_id, muted_id, mute_notifications, expires_at, created_at)
           VALUES ${valuesSql}
           ON CONFLICT(muter_id, muted_id) DO UPDATE SET
             mute_notifications = excluded.mute_notifications,
             expires_at = excluded.expires_at,
             created_at = excluded.created_at`,
      );

      const mutationResults = await runStatementsInBatches<unknown>(db, [
        ...delStatements,
        ...upsertStatements,
      ]);

      removed = countReturnedRows(
        mutationResults.slice(0, delStatements.length),
      );
      ({ imported, updated } = tallyUpsertCounts(plan.toUpsert));
      break;
    }

    case 'muted_words': {
      const delStatements = buildScopedInDeleteStatements(
        db,
        'user_muted_words',
        'user_id',
        userId,
        'keyword',
        plan.toRemoveKeywords,
      );

      const upsertStatements = buildMultiRowStatements(
        db,
        plan.toUpsert,
        D1_ELEVEN_COL_VALUES_CHUNK_SIZE,
        11,
        (item, bindings) => {
          bindings.push(
            crypto.randomUUID(),
            userId,
            item.keyword,
            item.target,
            item.actorScope,
            item.action,
            serializeMutedWordContexts(item.contexts),
            item.muteNotifications ? 1 : 0,
            item.wholeWord ? 1 : 0,
            item.expiresAt,
            nowIso,
          );
        },
        (valuesSql) =>
          `INSERT INTO user_muted_words (
             id, user_id, keyword, target, actor_scope, action, contexts, mute_notifications, whole_word, expires_at, created_at
           )
           VALUES ${valuesSql}
           ON CONFLICT(user_id, keyword) DO UPDATE SET
             target = excluded.target,
             actor_scope = excluded.actor_scope,
             action = excluded.action,
             contexts = excluded.contexts,
             mute_notifications = excluded.mute_notifications,
             whole_word = excluded.whole_word,
             expires_at = excluded.expires_at,
             created_at = excluded.created_at`,
      );

      const mutationResults = await runStatementsInBatches<unknown>(db, [
        ...delStatements,
        ...upsertStatements,
      ]);

      removed = countReturnedRows(
        mutationResults.slice(0, delStatements.length),
      );
      ({ imported, updated } = tallyUpsertCounts(plan.toUpsert));
      break;
    }

    case 'lists': {
      const statements: D1PreparedStatement[] = [];
      const removedResultIndices: number[] = [];
      const importedResultIndices: number[] = [];

      const pushTrackedStatements = (
        nextStatements: readonly D1PreparedStatement[],
        trackIndices?: number[],
      ) => {
        for (const stmt of nextStatements) {
          if (trackIndices) {
            trackIndices.push(statements.length);
          }
          statements.push(stmt);
        }
      };

      if (plan.listIdsToDelete.length > 0) {
        pushTrackedStatements(
          buildInClauseStatements(
            plan.listIdsToDelete,
            D1_IN_CLAUSE_CHUNK_SIZE,
            (placeholders, chunk) =>
              db
                .prepare(
                  `DELETE FROM user_list_members
                   WHERE list_id IN (${placeholders})`,
                )
                .bind(...chunk),
          ),
        );
        pushTrackedStatements(
          buildScopedInDeleteStatements(
            db,
            'user_lists',
            'owner_id',
            userId,
            'id',
            plan.listIdsToDelete,
          ),
          removedResultIndices,
        );
      }

      if (plan.membersToRemove.length > 0) {
        const membersByListId = new Map<string, string[]>();
        for (const item of plan.membersToRemove) {
          const arr = membersByListId.get(item.listId) ?? [];
          arr.push(item.memberUserId);
          membersByListId.set(item.listId, arr);
        }
        for (const [listId, memberUserIds] of membersByListId) {
          pushTrackedStatements(
            buildScopedInDeleteStatements(
              db,
              'user_list_members',
              'list_id',
              listId,
              'member_user_id',
              memberUserIds,
            ),
            removedResultIndices,
          );
        }
      }

      if (plan.listsToUpdate.length > 0) {
        for (const item of plan.listsToUpdate) {
          statements.push(
            db
              .prepare(
                `UPDATE user_lists
                 SET description = ?, updated_at = ?
                 WHERE id = ? AND owner_id = ?`,
              )
              .bind(item.description, nowIso, item.id, userId),
          );
        }
        updated += plan.listsToUpdate.length;
      }

      const createdListIdsByName = new Map<string, string>();
      if (plan.listsToCreate.length > 0) {
        const listRowsToInsert = plan.listsToCreate.map((item) => {
          const id = crypto.randomUUID();
          createdListIdsByName.set(item.name, id);
          return { id, name: item.name, description: item.description };
        });
        pushTrackedStatements(
          buildMultiRowStatements(
            db,
            listRowsToInsert,
            D1_SIX_COL_VALUES_CHUNK_SIZE,
            6,
            (item, bindings) => {
              bindings.push(
                item.id,
                userId,
                item.name,
                item.description,
                nowIso,
                nowIso,
              );
            },
            (valuesSql) =>
              `INSERT INTO user_lists (id, owner_id, name, description, created_at, updated_at)
               VALUES ${valuesSql}`,
          ),
        );

        const listNamesWithMembers = new Set(
          plan.membersToAdd.map((m) => m.listName),
        );
        for (const item of plan.listsToCreate) {
          if (!listNamesWithMembers.has(item.name)) {
            imported += 1;
          }
        }
      }

      if (plan.membersToAdd.length > 0) {
        const touchedListIds = new Set<string>();
        const resolvedMembers: Array<{ listId: string; memberUserId: string }> =
          [];
        for (const item of plan.membersToAdd) {
          const listId =
            item.existingListId ?? createdListIdsByName.get(item.listName);
          if (!listId) continue;
          touchedListIds.add(listId);
          resolvedMembers.push({ listId, memberUserId: item.memberUserId });
        }

        pushTrackedStatements(
          buildMultiRowStatements(
            db,
            resolvedMembers,
            D1_THREE_COL_VALUES_CHUNK_SIZE,
            3,
            (item, bindings) => {
              bindings.push(item.listId, item.memberUserId, nowIso);
            },
            (valuesSql) =>
              `INSERT OR IGNORE INTO user_list_members (list_id, member_user_id, added_at)
               VALUES ${valuesSql}
               RETURNING member_user_id`,
          ),
          importedResultIndices,
        );

        pushTrackedStatements(
          buildInClauseStatements(
            Array.from(touchedListIds),
            D1_IN_CLAUSE_CHUNK_SIZE,
            (placeholders, chunk) =>
              db
                .prepare(
                  `UPDATE user_lists
                   SET updated_at = ?
                   WHERE owner_id = ? AND id IN (${placeholders})`,
                )
                .bind(nowIso, userId, ...chunk),
          ),
        );
      }

      const mutationResults = await runStatementsInBatches<unknown>(
        db,
        statements,
      );
      for (const idx of removedResultIndices) {
        removed += (mutationResults[idx]?.results ?? []).length;
      }
      for (const idx of importedResultIndices) {
        imported += (mutationResults[idx]?.results ?? []).length;
      }
      break;
    }
  }

  return {
    category,
    mode,
    summary: {
      totalRows: plan.summary.totalRows,
      imported,
      updated,
      requested,
      skipped: plan.summary.toSkip,
      failed: plan.summary.toFail,
      removed,
    },
    issues: plan.issues,
    importedAt: nowIso,
  };
}
