const encoder = new TextEncoder();
const decoder = new TextDecoder();

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;
export const TOTP_DEFAULT_WINDOW = 1;
export const RECOVERY_CODE_COUNT = 10;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    throw new Error('Invalid hex string');
  }
  const out = new Uint8Array(new ArrayBuffer(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return bytesToHex(new Uint8Array(digest));
}

export function randomTokenHex(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export function randomSixDigitOtp(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  const code = arr[0] % 1_000_000;
  return code.toString().padStart(6, '0');
}

const PBKDF2_ITERATIONS = 100_000;

export async function hashPasswordPBKDF2(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derived))}`;
}

export async function verifyPasswordPBKDF2(
  password: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') {
    return false;
  }
  const iterations = Number(parts[1]);
  const saltHex = parts[2];
  const expectedHex = parts[3];
  if (
    !Number.isFinite(iterations) ||
    iterations < 1000 ||
    !saltHex ||
    !expectedHex
  ) {
    return false;
  }

  const salt = hexToBytes(saltHex);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  const actualHex = bytesToHex(new Uint8Array(derived));
  return constantTimeEqual(actualHex, expectedHex);
}

export function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(input: string): Uint8Array<ArrayBuffer> {
  const clean = input
    .toUpperCase()
    .replace(/[\s=-]+/g, '')
    .trim();
  if (!clean) {
    throw new Error('Empty Base32 input');
  }
  const out = new Uint8Array(
    new ArrayBuffer(Math.floor((clean.length * 5) / 8)),
  );
  let bits = 0;
  let value = 0;
  let index = 0;
  for (let i = 0; i < clean.length; i++) {
    const charIndex = BASE32_ALPHABET.indexOf(clean[i]);
    if (charIndex === -1) {
      throw new Error(`Invalid Base32 character: ${clean[i]}`);
    }
    value = (value << 5) | charIndex;
    bits += 5;
    if (bits >= 8) {
      out[index++] = (value >>> (bits - 8)) & 0xff;
      bits -= 8;
    }
  }
  return out;
}

export function generateTotpSecret(byteLength = 20): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return encodeBase32(bytes);
}

export function getTotpTimeStep(
  timestampMs: number = Date.now(),
  periodSeconds: number = TOTP_PERIOD_SECONDS,
): number {
  return Math.floor(timestampMs / 1000 / periodSeconds);
}

export async function generateTotpCodeForStep(
  secretBytes: Uint8Array<ArrayBuffer>,
  step: number,
  digits: number = TOTP_DIGITS,
): Promise<string> {
  if (!Number.isFinite(step) || step < 0) {
    throw new Error('Invalid TOTP time step');
  }
  const counterBytes = new Uint8Array(new ArrayBuffer(8));
  const view = new DataView(counterBytes.buffer);
  const high = Math.floor(step / 0x1_0000_0000);
  const low = step >>> 0;
  view.setUint32(0, high, false);
  view.setUint32(4, low, false);

  const hmacKey = await crypto.subtle.importKey(
    'raw',
    secretBytes,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', hmacKey, counterBytes);
  const mac = new Uint8Array(signature);
  const offset = mac[mac.length - 1] & 0x0f;
  const binary =
    ((mac[offset] & 0x7f) << 24) |
    ((mac[offset + 1] & 0xff) << 16) |
    ((mac[offset + 2] & 0xff) << 8) |
    (mac[offset + 3] & 0xff);
  const modulo = 10 ** digits;
  return (binary % modulo).toString().padStart(digits, '0');
}

export async function generateTotpCode(
  secretBase32: string,
  timestampMs: number = Date.now(),
  options?: { periodSeconds?: number; digits?: number },
): Promise<string> {
  const periodSeconds = options?.periodSeconds ?? TOTP_PERIOD_SECONDS;
  const digits = options?.digits ?? TOTP_DIGITS;
  const secretBytes = decodeBase32(secretBase32);
  const step = getTotpTimeStep(timestampMs, periodSeconds);
  return generateTotpCodeForStep(secretBytes, step, digits);
}

export interface VerifyTotpResult {
  valid: boolean;
  matchedStep?: number;
  replayed?: boolean;
}

export async function verifyTotpCode(
  secretBase32: string,
  code: string,
  options?: {
    timestampMs?: number;
    window?: number;
    periodSeconds?: number;
    digits?: number;
    lastUsedStep?: number | null;
  },
): Promise<VerifyTotpResult> {
  const digits = options?.digits ?? TOTP_DIGITS;
  const normalized = code.trim().replace(/\s+/g, '');
  if (!new RegExp(`^\\d{${digits}}$`).test(normalized)) {
    return { valid: false };
  }

  const periodSeconds = options?.periodSeconds ?? TOTP_PERIOD_SECONDS;
  const window = options?.window ?? TOTP_DEFAULT_WINDOW;
  const currentStep = getTotpTimeStep(
    options?.timestampMs ?? Date.now(),
    periodSeconds,
  );
  const secretBytes = decodeBase32(secretBase32);

  let matchedStep: number | undefined;
  for (let offset = -window; offset <= window; offset++) {
    const candidateStep = currentStep + offset;
    if (candidateStep < 0) continue;
    const expected = await generateTotpCodeForStep(
      secretBytes,
      candidateStep,
      digits,
    );
    if (constantTimeEqual(expected, normalized)) {
      matchedStep = candidateStep;
      break;
    }
  }

  if (matchedStep === undefined) {
    return { valid: false };
  }

  if (
    typeof options?.lastUsedStep === 'number' &&
    matchedStep <= options.lastUsedStep
  ) {
    return { valid: false, matchedStep, replayed: true };
  }

  return { valid: true, matchedStep };
}

export function buildTotpOtpauthUri(params: {
  issuer: string;
  accountName: string;
  secretBase32: string;
}): string {
  const issuer = params.issuer.trim() || 'dev社区';
  const accountName = params.accountName.trim();
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(accountName)}`;
  return `otpauth://totp/${label}?secret=${encodeURIComponent(params.secretBase32)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD_SECONDS}`;
}

async function importAes256GcmKey(
  rawKeyMaterial: string,
  usages: Array<'encrypt' | 'decrypt'>,
): Promise<CryptoKey> {
  const trimmed = rawKeyMaterial.trim();
  if (!trimmed) {
    throw new Error('Missing AES-256-GCM encryption key');
  }
  const keyBytes = /^[0-9a-fA-F]{64}$/.test(trimmed)
    ? hexToBytes(trimmed)
    : new Uint8Array(
        await crypto.subtle.digest('SHA-256', encoder.encode(trimmed)),
      );
  return crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'AES-GCM' },
    false,
    usages,
  );
}

export async function encryptAes256Gcm(
  plaintext: string,
  rawKeyMaterial: string,
): Promise<{ ciphertext: string; iv: string }> {
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(iv);
  const key = await importAes256GcmKey(rawKeyMaterial, ['encrypt']);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(plaintext),
  );
  return {
    ciphertext: bytesToHex(new Uint8Array(encrypted)),
    iv: bytesToHex(iv),
  };
}

export async function decryptAes256Gcm(
  ciphertextHex: string,
  ivHex: string,
  rawKeyMaterial: string,
): Promise<string> {
  const iv = hexToBytes(ivHex);
  if (iv.length !== 12) {
    throw new Error('Invalid AES-GCM IV length');
  }
  const ciphertext = hexToBytes(ciphertextHex);
  const key = await importAes256GcmKey(rawKeyMaterial, ['decrypt']);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext,
  );
  return decoder.decode(decrypted);
}

export function generateRecoveryCodes(
  count: number = RECOVERY_CODE_COUNT,
): string[] {
  const codes = new Set<string>();
  const alphabetLen = RECOVERY_CODE_ALPHABET.length; // 31 -> reject >= 248 for uniform sampling
  const maxByte = Math.floor(256 / alphabetLen) * alphabetLen;
  while (codes.size < count) {
    const chars: string[] = [];
    while (chars.length < 8) {
      const buf = new Uint8Array(16);
      crypto.getRandomValues(buf);
      for (let i = 0; i < buf.length && chars.length < 8; i++) {
        if (buf[i] < maxByte) {
          chars.push(RECOVERY_CODE_ALPHABET[buf[i] % alphabetLen]);
        }
      }
    }
    codes.add(`${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`);
  }
  return Array.from(codes);
}

export function normalizeRecoveryCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[\s-]+/g, '')
    .trim();
}

export async function hashRecoveryCode(
  code: string,
  saltHex: string,
): Promise<string> {
  const normalized = normalizeRecoveryCode(code);
  return sha256Hex(`recovery_code:${saltHex}:${normalized}`);
}
