import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PostImagesGrid } from '@/components/PostImagesGrid';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function extractImgTags(html: string): string[] {
  return html.match(/<img\b[^>]*>/gi) ?? [];
}

describe('Mobile LCP image priority in PostImagesGrid', () => {
  it('sets eager loading and high fetchPriority only on the first image of a priority card', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [
          { url: 'https://cdn.example.com/1.webp', alt: '首图' },
          { url: 'https://cdn.example.com/2.webp', alt: '次图' },
        ],
        fallbackAlt: '动态配图',
        variant: 'card',
        isPriorityLcp: true,
      }),
    );

    const imgs = extractImgTags(html);
    assert.equal(imgs.length, 2);
    assert.match(imgs[0], /\bloading="eager"/);
    assert.match(imgs[0], /\bfetchpriority="high"/i);
    assert.match(imgs[1], /\bloading="lazy"/);
    assert.doesNotMatch(imgs[1], /\bfetchpriority=/i);
  });

  it('keeps non-priority feed cards lazy-loaded without fetchPriority', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [
          {
            url: 'https://cdn.example.com/non-priority.webp',
            alt: '普通卡片图',
          },
        ],
        fallbackAlt: '动态配图',
        variant: 'card',
      }),
    );

    const imgs = extractImgTags(html);
    assert.equal(imgs.length, 1);
    assert.match(imgs[0], /\bloading="lazy"/);
    assert.doesNotMatch(imgs[0], /\bfetchpriority=/i);
  });

  it('keeps blurred sensitive images lazy-loaded even on priority card or detail view', () => {
    const cardHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [
          { url: 'https://cdn.example.com/sensitive-1.webp', alt: '敏感图' },
        ],
        fallbackAlt: '动态配图',
        variant: 'card',
        isPriorityLcp: true,
        isSensitive: true,
      }),
    );
    const cardImgs = extractImgTags(cardHtml);
    assert.equal(cardImgs.length, 1);
    assert.match(cardImgs[0], /\bloading="lazy"/);
    assert.doesNotMatch(cardImgs[0], /\bfetchpriority=/i);

    const detailHtml = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [
          {
            url: 'https://cdn.example.com/sensitive-2.webp',
            alt: '详情敏感图',
          },
        ],
        fallbackAlt: '动态配图',
        variant: 'detail',
        isSensitive: true,
      }),
    );
    const detailImgs = extractImgTags(detailHtml);
    assert.equal(detailImgs.length, 1);
    assert.match(detailImgs[0], /\bloading="lazy"/);
    assert.doesNotMatch(detailImgs[0], /\bfetchpriority=/i);
  });

  it('preserves eager + high fetchPriority on the first non-blurred detail image', () => {
    const html = renderToStaticMarkup(
      React.createElement(PostImagesGrid, {
        images: [
          { url: 'https://cdn.example.com/detail-1.webp', alt: '详情首图' },
          { url: 'https://cdn.example.com/detail-2.webp', alt: '详情次图' },
        ],
        fallbackAlt: '动态配图',
        variant: 'detail',
      }),
    );

    const imgs = extractImgTags(html);
    assert.equal(imgs.length, 2);
    assert.match(imgs[0], /\bloading="eager"/);
    assert.match(imgs[0], /\bfetchpriority="high"/i);
    assert.match(imgs[1], /\bloading="lazy"/);
    assert.doesNotMatch(imgs[1], /\bfetchpriority=/i);
  });
});

describe('FeedPostList / PostCard wiring and App.tsx static CommunityPage import', () => {
  it('passes isPriorityLcp={index === 0} from FeedPostList through PostCard to PostImagesGrid', () => {
    const feedPostListSrc = fs.readFileSync(
      path.join(repoRoot, 'client', 'src', 'components', 'FeedPostList.tsx'),
      'utf8',
    );
    const postCardSrc = fs.readFileSync(
      path.join(repoRoot, 'client', 'src', 'components', 'PostCard.tsx'),
      'utf8',
    );

    assert.match(
      feedPostListSrc,
      /posts\.map\(\(\s*post\s*,\s*index\s*\)\s*=>[\s\S]*?<PostCard[\s\S]*?isPriorityLcp=\{index === 0\}/,
    );
    assert.match(postCardSrc, /\bisPriorityLcp\?:\s*boolean/);
    assert.match(
      postCardSrc,
      /<PostImagesGrid[\s\S]*?isPriorityLcp=\{isPriorityLcp\}/,
    );
  });

  it('statically imports CommunityPage in App.tsx while keeping AdminPage and SettingsPage lazy-loaded', () => {
    const appSrc = fs.readFileSync(
      path.join(repoRoot, 'client', 'src', 'App.tsx'),
      'utf8',
    );

    assert.match(
      appSrc,
      /import\s*\{\s*CommunityPage\s*\}\s*from\s*['"]@\/pages\/CommunityPage['"]/,
    );
    assert.doesNotMatch(appSrc, /React\.lazy\([\s\S]*?@\/pages\/CommunityPage/);
    assert.match(
      appSrc,
      /const\s+AdminPage\s*=\s*React\.lazy\([\s\S]*?import\(['"]@\/pages\/AdminPage['"]\)/,
    );
    assert.match(
      appSrc,
      /const\s+SettingsPage\s*=\s*React\.lazy\([\s\S]*?import\(['"]@\/pages\/SettingsPage['"]\)/,
    );
  });
});
