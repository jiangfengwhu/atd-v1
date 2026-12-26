import {
  type MediaDisplayMode,
  normalizeMediaDisplayMode,
  shouldBlurMediaByDisplayMode,
} from '@shared/display-preferences';
import type { PostImageItem, PostItem } from '@/lib/api';

export interface ProfileMediaTileMeta {
  postId: string;
  images: PostImageItem[];
  coverImage: PostImageItem | null;
  imageCount: number;
  multiImageBadge: string | null;
  isProtected: boolean;
  warningLabel: string;
  fallbackAlt: string;
}

export interface ProfileMediaDisplayOptions {
  mediaDisplayMode?: MediaDisplayMode;
  alwaysExpandCw?: boolean;
}

export function extractProfileMediaImages(post: {
  images?: PostImageItem[];
  imageUrl?: string;
}): PostImageItem[] {
  if (Array.isArray(post.images) && post.images.length > 0) {
    return post.images
      .filter((img) => Boolean(img?.url?.trim()))
      .slice(0, 4)
      .map((img) => ({
        url: img.url.trim(),
        alt: (img.alt ?? '').trim(),
      }));
  }
  const fallback = (post.imageUrl ?? '').trim();
  if (fallback) {
    return [{ url: fallback, alt: '' }];
  }
  return [];
}

export function resolveProfileMediaTile(
  post: Pick<
    PostItem,
    'id' | 'content' | 'imageUrl' | 'images' | 'isSensitive' | 'contentWarning'
  >,
  options?: ProfileMediaDisplayOptions,
): ProfileMediaTileMeta {
  const images = extractProfileMediaImages(post);
  const coverImage = images[0] ?? null;
  const imageCount = images.length;
  const contentWarning = (post.contentWarning ?? '').trim();
  const mode = normalizeMediaDisplayMode(options?.mediaDisplayMode);
  const alwaysExpandCw = Boolean(options?.alwaysExpandCw);
  const hasCwProtection = Boolean(contentWarning) && !alwaysExpandCw;
  const hasMediaProtection = shouldBlurMediaByDisplayMode(
    Boolean(post.isSensitive),
    mode,
  );
  const isProtected = hasMediaProtection || hasCwProtection;
  const warningLabel = hasCwProtection
    ? contentWarning
    : post.isSensitive
      ? '敏感内容'
      : mode === 'hide_all'
        ? '已按偏好隐藏媒体'
        : contentWarning || '敏感内容';
  const fallbackAlt = post.content?.trim().slice(0, 60) || '动态配图';

  return {
    postId: post.id,
    images,
    coverImage,
    imageCount,
    multiImageBadge: imageCount > 1 ? `1/${imageCount}` : null,
    isProtected,
    warningLabel,
    fallbackAlt,
  };
}
