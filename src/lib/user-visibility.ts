/**
 * Shared SQL visibility predicates for `users` table rows.
 *
 * Only statically whitelisted table aliases are accepted so callers cannot
 * interpolate untrusted input into SQL strings.
 */

export type UserVisibilityTableAlias = 'u' | 'mu' | 'ru' | 'cu' | 'qu';

const ALLOWED_USER_TABLE_ALIASES: Readonly<
  Record<UserVisibilityTableAlias, UserVisibilityTableAlias>
> = Object.freeze({
  u: 'u',
  mu: 'mu',
  ru: 'ru',
  cu: 'cu',
  qu: 'qu',
});

function resolveSafeUserAlias(
  alias: UserVisibilityTableAlias,
): UserVisibilityTableAlias {
  if (!Object.hasOwn(ALLOWED_USER_TABLE_ALIASES, alias)) {
    throw new RangeError(`Unsupported users table alias: ${String(alias)}`);
  }
  return ALLOWED_USER_TABLE_ALIASES[alias];
}

/**
 * Search-engine indexable user predicate (SSR directory/topic pages, Sitemaps,
 * and shared related-topic co-occurrence queries).
 */
export function SEO_INDEXABLE_USER_CLAUSE(
  alias: UserVisibilityTableAlias = 'u',
): string {
  const safeAlias = resolveSafeUserAlias(alias);
  return `${safeAlias}.status = 'active' AND ${safeAlias}.noindex = 0 AND ${safeAlias}.hide_from_logged_out = 0`;
}

/**
 * Logged-out guest visible user predicate (unauthenticated public APIs and
 * guest-facing SSR aggregations such as comment counts and collection members).
 */
export function GUEST_VISIBLE_USER_CLAUSE(
  alias: UserVisibilityTableAlias = 'u',
): string {
  const safeAlias = resolveSafeUserAlias(alias);
  return `${safeAlias}.status = 'active' AND COALESCE(${safeAlias}.hide_from_logged_out, 0) = 0`;
}
