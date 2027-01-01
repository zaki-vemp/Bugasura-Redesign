export const COLORS = {
  primary: '#0C66E4',
  primaryHover: '#0055CC',
  primarySoft: '#E9F2FF',
  primaryBorder: '#CCE0FF',

  text: '#172B4D',
  textSecondary: '#44546F',
  textMuted: '#626F86',
  textSubtle: '#8590A2',

  bg: '#FFFFFF',
  bgSurface: '#F7F8F9',
  bgSubtle: '#F1F2F4',

  border: '#E2E5E9',
  borderInput: '#CFD5DC',
  borderLight: '#EBECF0',

  danger: '#DE350B',
  dangerText: '#AE2A19',
  dangerSoft: '#FFECEB',

  warning: '#974F0C',
  warningSoft: '#FFF7D6',

  success: '#1F845A',
  successSoft: '#DCFFF1',

  overlay: 'rgba(9, 30, 66, 0.45)',
} as const;

export const SEVERITY_COLORS: Record<string, { text: string; bg: string }> = {
  CRITICAL: { text: '#AE2A19', bg: '#FFECEB' },
  HIGH: { text: '#C9372C', bg: '#FFECEB' },
  MEDIUM: { text: '#974F0C', bg: '#FFF7D6' },
  LOW: { text: '#1F845A', bg: '#DCFFF1' },
};

export const AVATAR_PALETTE = [
  '#0C66E4',
  '#1F845A',
  '#6E5DC6',
  '#B65C02',
  '#AE2E24',
  '#206A83',
  '#943D73',
] as const;

export const RADII = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  full: 999,
} as const;
