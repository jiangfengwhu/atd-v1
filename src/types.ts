import type {
  D1Database,
  DurableObjectNamespace,
  Fetcher,
} from '@cloudflare/workers-types';
import type { DmPolicy } from './lib/dm-privacy';

export interface Bindings {
  DB: D1Database;
  USER_REALTIME?: DurableObjectNamespace;
  ASSETS?: Fetcher;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  ALLOW_DEV_OTP_FALLBACK?: string;
  AUTODEV_STUDIO_URL?: string;
  AUTODEV_INGEST_TOKEN?: string;
  MIN_INDEXABLE_TOPIC_POSTS?: string | number;
}

export interface AuthUser {
  id: string;
  email: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  dmPolicy?: DmPolicy;
  isOfficial?: boolean;
  officialBadge?: string;
  createdAt: string;
}

export interface AppEnv {
  Bindings: Bindings;
  Variables: {
    user: AuthUser | null;
  };
}
