export interface MuteDurationOption {
  label: string;
  shortLabel: string;
  hours: number | null;
}

export const MUTE_DURATION_OPTIONS: Array<MuteDurationOption> = [
  { label: '永久屏蔽（直到手动解除）', shortLabel: '永久', hours: null },
  { label: '24 小时', shortLabel: '24 小时', hours: 24 },
  { label: '7 天', shortLabel: '7 天', hours: 24 * 7 },
  { label: '30 天', shortLabel: '30 天', hours: 24 * 30 },
];
