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
): ProfileMediaTileMeta {
  const images = extractProfileMediaImages(post);
  const coverImage = images[0] ?? null;
  const imageCount = images.length;
  const contentWarning = (post.contentWarning ?? '').trim();
  const isProtected = Boolean(post.isSensitive || contentWarning);
  const warningLabel = contentWarning || '敏感内容';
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
