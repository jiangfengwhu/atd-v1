import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeTagDiff,
  computeTextDiff,
  tokenizeForInlineDiff,
} from '@/lib/textDiff';

describe('textDiff (Chinese-friendly inline diff & tag diff)', () => {
  it('tokenizes Chinese characters individually while preserving ASCII words/numbers and emoji', () => {
    const tokens = tokenizeForInlineDiff('你好 World 123!\n第二行🎉');
    assert.deepEqual(tokens, [
      '你',
      '好',
      ' ',
      'World',
      ' ',
      '123',
      '!',
      '\n',
      '第',
      '二',
      '行',
      '🎉',
    ]);
  });

  it('computes inline diff for Chinese and mixed English edits', () => {
    const res = computeTextDiff(
      '今天下午3点在会议室A开会，讨论v1方案。',
      '今天下午4点在会议室B开会，讨论v2发布方案。',
    );
    assert.equal(res.mode, 'inline');
    assert.equal(res.hasChanges, true);

    const reconstructedOld = res.segments
      .filter((s) => s.kind !== 'insert')
      .map((s) => s.text)
      .join('');
    const reconstructedNew = res.segments
      .filter((s) => s.kind !== 'delete')
      .map((s) => s.text)
      .join('');
    assert.equal(reconstructedOld, '今天下午3点在会议室A开会，讨论v1方案。');
    assert.equal(
      reconstructedNew,
      '今天下午4点在会议室B开会，讨论v2发布方案。',
    );

    assert.ok(
      res.segments.some((s) => s.kind === 'delete' && s.text.includes('3')),
    );
    assert.ok(
      res.segments.some((s) => s.kind === 'insert' && s.text.includes('4')),
    );
    assert.ok(
      res.segments.some((s) => s.kind === 'insert' && s.text.includes('发布')),
    );
  });

  it('returns hasChanges=false for identical content', () => {
    const res = computeTextDiff('完全一致的内容', '完全一致的内容');
    assert.equal(res.mode, 'inline');
    assert.equal(res.hasChanges, false);
    assert.deepEqual(res.segments, [{ kind: 'equal', text: '完全一致的内容' }]);
  });

  it('downgrades to line mode when text exceeds inline threshold', () => {
    const prevLines = Array.from({ length: 120 }, (_, i) => `第${i}行原始内容`);
    const nextLines = [...prevLines];
    nextLines[50] = '第50行已修改内容';
    const prev = prevLines.join('\n');
    const next = nextLines.join('\n');

    const res = computeTextDiff(prev, next, {
      maxInlineChars: 500,
      maxLineChars: 20000,
    });
    assert.equal(res.mode, 'line');
    assert.equal(res.hasChanges, true);
    assert.ok(
      res.segments.some(
        (s) => s.kind === 'delete' && s.text.includes('第50行原始内容'),
      ),
    );
    assert.ok(
      res.segments.some(
        (s) => s.kind === 'insert' && s.text.includes('第50行已修改内容'),
      ),
    );
  });

  it('downgrades to plain mode when text exceeds line diff threshold', () => {
    const prev = '甲'.repeat(600);
    const next = '乙'.repeat(600);
    const res = computeTextDiff(prev, next, {
      maxInlineChars: 200,
      maxLineChars: 400,
    });
    assert.equal(res.mode, 'plain');
    assert.equal(res.hasChanges, true);
    assert.deepEqual(res.segments, [{ kind: 'equal', text: prev }]);
  });

  it('computes unchanged, removed, and added tags accurately', () => {
    const diff = computeTagDiff(['社区', '公告', '旧标签'], ['社区', '新标签']);
    assert.equal(diff.hasChanges, true);
    assert.deepEqual(diff.unchanged, ['社区']);
    assert.deepEqual(diff.removed, ['公告', '旧标签']);
    assert.deepEqual(diff.added, ['新标签']);

    const same = computeTagDiff(['社区', '公告'], ['公告', '社区']);
    assert.equal(same.hasChanges, false);
    assert.deepEqual(same.added, []);
    assert.deepEqual(same.removed, []);
  });
});
