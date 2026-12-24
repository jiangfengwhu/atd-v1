import type { KnownFollowerPreview } from '@/lib/api';

export interface KnownFollowersSummaryParts {
  items: Array<{ id: string; nickname: string }>;
  showEtcCount: boolean;
  totalCount: number;
}

export function getKnownFollowersSummaryParts(
  previews: KnownFollowerPreview[] | undefined,
  totalCount: number | undefined,
): KnownFollowersSummaryParts | null {
  const count = Number(totalCount ?? 0);
  if (count <= 0) return null;

  const list = (previews ?? []).filter((item) => item.nickname.trim() !== '');
  if (list.length === 0) {
    return {
      items: [],
      showEtcCount: true,
      totalCount: count,
    };
  }

  if (count === 1) {
    return {
      items: [{ id: list[0].id, nickname: list[0].nickname }],
      showEtcCount: false,
      totalCount: 1,
    };
  }

  if (count === 2) {
    if (list.length >= 2) {
      return {
        items: [
          { id: list[0].id, nickname: list[0].nickname },
          { id: list[1].id, nickname: list[1].nickname },
        ],
        showEtcCount: false,
        totalCount: 2,
      };
    }
    return {
      items: [{ id: list[0].id, nickname: list[0].nickname }],
      showEtcCount: true,
      totalCount: 2,
    };
  }

  if (count === 3 && list.length >= 3) {
    return {
      items: [
        { id: list[0].id, nickname: list[0].nickname },
        { id: list[1].id, nickname: list[1].nickname },
        { id: list[2].id, nickname: list[2].nickname },
      ],
      showEtcCount: false,
      totalCount: 3,
    };
  }

  const displayed = list
    .slice(0, 2)
    .map((item) => ({ id: item.id, nickname: item.nickname }));
  return {
    items: displayed,
    showEtcCount: true,
    totalCount: count,
  };
}

export function formatKnownFollowersText(
  previews: KnownFollowerPreview[] | undefined,
  totalCount: number | undefined,
): string {
  const parts = getKnownFollowersSummaryParts(previews, totalCount);
  if (!parts) return '';
  if (parts.items.length === 0) {
    return `你关注的 ${parts.totalCount} 人也关注了 TA`;
  }
  const joined = parts.items.map((item) => item.nickname).join('、');
  if (parts.showEtcCount) {
    return `你关注的 ${joined} 等 ${parts.totalCount} 人也关注了 TA`;
  }
  return `你关注的 ${joined} 也关注了 TA`;
}
