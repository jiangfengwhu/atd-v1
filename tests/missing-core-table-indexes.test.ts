import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { D1Database } from '@cloudflare/workers-types';
import { getPlatformProxy } from 'wrangler';

interface QueryPlanRow {
  detail: string;
}

interface IndexMasterRow {
  name: string;
  tbl_name: string;
  sql: string | null;
}

async function explainPlan(
  db: D1Database,
  sql: string,
  params: (string | number)[],
): Promise<string[]> {
  const res = await db
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .bind(...params)
    .all<QueryPlanRow>();
  return (res.results ?? []).map((row) => String(row.detail));
}

describe('0092_missing_core_table_indexes: core table index presence and EXPLAIN QUERY PLAN regressions', () => {
  let disposeProxy: () => Promise<void>;
  let db: D1Database;

  before(async () => {
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.toml'),
    });
    db = proxy.env.DB;
    disposeProxy = proxy.dispose;
  });

  after(async () => {
    await disposeProxy();
  });

  it('creates all six expected non-unique secondary and expression indexes', async () => {
    const expectedIndexes: Array<{
      name: string;
      table: string;
      pattern: RegExp;
    }> = [
      {
        name: 'idx_notifications_comment_id',
        table: 'notifications',
        pattern:
          /^CREATE INDEX idx_notifications_comment_id\s+ON notifications\s*\(\s*comment_id\s*\)$/i,
      },
      {
        name: 'idx_notifications_actor_id',
        table: 'notifications',
        pattern:
          /^CREATE INDEX idx_notifications_actor_id\s+ON notifications\s*\(\s*actor_id\s*\)$/i,
      },
      {
        name: 'idx_content_reports_target_author_id',
        table: 'content_reports',
        pattern:
          /^CREATE INDEX idx_content_reports_target_author_id\s+ON content_reports\s*\(\s*target_author_id\s*\)$/i,
      },
      {
        name: 'idx_dm_reactions_user_id',
        table: 'direct_message_reactions',
        pattern:
          /^CREATE INDEX idx_dm_reactions_user_id\s+ON direct_message_reactions\s*\(\s*user_id\s*\)$/i,
      },
      {
        name: 'idx_users_email_lower',
        table: 'users',
        pattern:
          /^CREATE INDEX idx_users_email_lower\s+ON users\s*\(\s*LOWER\(email\)\s*\)$/i,
      },
      {
        name: 'idx_email_otps_email_lower',
        table: 'email_otps',
        pattern:
          /^CREATE INDEX idx_email_otps_email_lower\s+ON email_otps\s*\(\s*LOWER\(email\)\s*\)$/i,
      },
    ];

    const names = expectedIndexes.map((idx) => idx.name);
    const placeholders = names.map(() => '?').join(', ');
    const res = await db
      .prepare(
        `SELECT name, tbl_name, sql
         FROM sqlite_master
         WHERE type = 'index' AND name IN (${placeholders})`,
      )
      .bind(...names)
      .all<IndexMasterRow>();

    const byName = new Map(
      (res.results ?? []).map((row) => [row.name, row] as const),
    );

    for (const expected of expectedIndexes) {
      const actual = byName.get(expected.name);
      assert.ok(actual, `Expected index ${expected.name} to exist`);
      assert.equal(actual.tbl_name, expected.table);
      assert.ok(actual.sql, `Expected SQL definition for ${expected.name}`);
      assert.match(actual.sql.trim(), expected.pattern);
      assert.doesNotMatch(
        actual.sql,
        /CREATE\s+UNIQUE\s+INDEX/i,
        `${expected.name} must remain non-unique`,
      );
    }
  });

  it('EXPLAIN QUERY PLAN: moderation comment deletion hits idx_notifications_comment_id without SCAN', async () => {
    const plan = await explainPlan(
      db,
      'DELETE FROM notifications WHERE comment_id = ?',
      ['comment_test_id'],
    );
    const planText = plan.join('\n');
    assert.match(
      planText,
      /SEARCH notifications USING INDEX idx_notifications_comment_id/i,
    );
    assert.doesNotMatch(planText, /\bSCAN notifications\b/i);
  });

  it('EXPLAIN QUERY PLAN: account deletion notifications cleanup uses MULTI-INDEX OR without SCAN', async () => {
    const plan = await explainPlan(
      db,
      'DELETE FROM notifications WHERE recipient_id = ? OR actor_id = ?',
      ['user_test_id', 'user_test_id'],
    );
    const planText = plan.join('\n');
    assert.match(planText, /MULTI-INDEX OR/i);
    assert.match(planText, /SEARCH notifications USING/i);
    assert.match(planText, /idx_notifications_actor_id/i);
    assert.doesNotMatch(planText, /\bSCAN notifications\b/i);
  });

  it('EXPLAIN QUERY PLAN: account deletion content_reports cleanup uses MULTI-INDEX OR without SCAN', async () => {
    const plan = await explainPlan(
      db,
      'DELETE FROM content_reports WHERE reporter_id = ? OR target_author_id = ?',
      ['user_test_id', 'user_test_id'],
    );
    const planText = plan.join('\n');
    assert.match(planText, /MULTI-INDEX OR/i);
    assert.match(planText, /SEARCH content_reports USING/i);
    assert.match(planText, /idx_content_reports_target_author_id/i);
    assert.doesNotMatch(planText, /\bSCAN content_reports\b/i);
  });

  it('EXPLAIN QUERY PLAN: account deletion direct_message_reactions cleanup uses MULTI-INDEX OR without SCAN', async () => {
    const plan = await explainPlan(
      db,
      `DELETE FROM direct_message_reactions
       WHERE user_id = ?
          OR message_id IN (
            SELECT id FROM direct_messages WHERE sender_id = ? OR receiver_id = ?
          )`,
      ['user_test_id', 'user_test_id', 'user_test_id'],
    );
    const planText = plan.join('\n');
    assert.match(planText, /MULTI-INDEX OR/i);
    assert.match(planText, /SEARCH direct_message_reactions USING/i);
    assert.match(planText, /idx_dm_reactions_user_id/i);
    assert.doesNotMatch(planText, /\bSCAN direct_message_reactions\b/i);
  });

  it('EXPLAIN QUERY PLAN: email change occupancy check hits idx_users_email_lower without SCAN', async () => {
    const plan = await explainPlan(
      db,
      'SELECT id FROM users WHERE LOWER(email) = ? AND id != ? LIMIT 1',
      ['alice@example.com', 'user_test_id'],
    );
    const planText = plan.join('\n');
    assert.match(planText, /SEARCH users USING INDEX idx_users_email_lower/i);
    assert.doesNotMatch(planText, /\bSCAN users\b/i);
  });

  it('EXPLAIN QUERY PLAN: email_otps cleanup queries use MULTI-INDEX OR with idx_email_otps_email_lower without SCAN', async () => {
    const changeEmailPlan = await explainPlan(
      db,
      'DELETE FROM email_otps WHERE (user_id = ? OR LOWER(email) = ?) AND consumed = 0',
      ['user_test_id', 'alice@example.com'],
    );
    const changeEmailPlanText = changeEmailPlan.join('\n');
    assert.match(changeEmailPlanText, /MULTI-INDEX OR/i);
    assert.match(changeEmailPlanText, /SEARCH email_otps USING/i);
    assert.match(changeEmailPlanText, /idx_email_otps_email_lower/i);
    assert.doesNotMatch(changeEmailPlanText, /\bSCAN email_otps\b/i);

    const accountDeletePlan = await explainPlan(
      db,
      'DELETE FROM email_otps WHERE user_id = ? OR LOWER(email) = ?',
      ['user_test_id', 'alice@example.com'],
    );
    const accountDeletePlanText = accountDeletePlan.join('\n');
    assert.match(accountDeletePlanText, /MULTI-INDEX OR/i);
    assert.match(accountDeletePlanText, /SEARCH email_otps USING/i);
    assert.match(accountDeletePlanText, /idx_email_otps_email_lower/i);
    assert.doesNotMatch(accountDeletePlanText, /\bSCAN email_otps\b/i);
  });
});
