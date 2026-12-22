export const USER_SESSION_COOKIE = 'session_token';
export const USER_SESSION_VAULT_COOKIE = 'session_vault';
export const ADMIN_SESSION_COOKIE = 'admin_session';
export const MAX_VAULT_SESSIONS = 5;

export function parseSessionVaultCookie(
  rawValue: string | undefined,
): string[] {
  if (!rawValue) return [];
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of rawValue.split('|')) {
    const trimmed = part.trim();
    if (/^[a-f0-9]{32,128}$/i.test(trimmed) && !seen.has(trimmed)) {
      seen.add(trimmed);
      tokens.push(trimmed);
      if (tokens.length >= MAX_VAULT_SESSIONS) break;
    }
  }
  return tokens;
}

export function serializeSessionVault(tokens: string[]): string {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const token of tokens) {
    const trimmed = token.trim();
    if (/^[a-f0-9]{32,128}$/i.test(trimmed) && !seen.has(trimmed)) {
      seen.add(trimmed);
      clean.push(trimmed);
      if (clean.length >= MAX_VAULT_SESSIONS) break;
    }
  }
  return clean.join('|');
}

export function isHttpsRequest(requestUrl: string, headers: Headers): boolean {
  const proto = headers.get('x-forwarded-proto');
  if (proto) return proto.toLowerCase() === 'https';
  try {
    return new URL(requestUrl).protocol === 'https:';
  } catch {
    return false;
  }
}
