import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { extractUrlsFromContent } from '../../shared/urls';

export interface PostLinkEntry {
  url: string;
  domainLower: string;
}

/**
 * Reverse dot-separated domain labels for B-Tree prefix range scans
 * (e.g. `sub.example.com` -> `com.example.sub`).
 */
export function reverseDomain(domain: string): string {
  const cleaned = domain.trim().toLowerCase().replace(/\.+$/, '');
  if (!cleaned) return '';
  return cleaned.split('.').reverse().join('.');
}

/**
 * Extract unique normalized external URLs and their lowercased hostnames
 * from post content for indexing in `post_links`.
 */
export function extractPostLinkEntries(
  content: string,
  maxUrls = 8,
): PostLinkEntry[] {
  const urls = extractUrlsFromContent(content, maxUrls);
  if (urls.length === 0) return [];

  const entries: PostLinkEntry[] = [];
  for (const url of urls) {
    try {
      const parsed = new URL(url);
      const domainLower = parsed.hostname.toLowerCase().replace(/\.+$/, '');
      if (!domainLower) continue;
      entries.push({ url, domainLower });
    } catch {
      // Ignore malformed URLs
    }
  }
  return entries;
}

export function buildInsertPostLinksStatements(
  db: D1Database,
  postId: string,
  content: string,
): D1PreparedStatement[] {
  const entries = extractPostLinkEntries(content);
  if (entries.length === 0) return [];
  return entries.map((entry) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO post_links (post_id, domain_lower, domain_reversed, url)
         VALUES (?, ?, ?, ?)`,
      )
      .bind(
        postId,
        entry.domainLower,
        reverseDomain(entry.domainLower),
        entry.url,
      ),
  );
}

export function buildSyncPostLinksStatements(
  db: D1Database,
  postId: string,
  content: string,
): D1PreparedStatement[] {
  return [
    db.prepare('DELETE FROM post_links WHERE post_id = ?').bind(postId),
    ...buildInsertPostLinksStatements(db, postId, content),
  ];
}
