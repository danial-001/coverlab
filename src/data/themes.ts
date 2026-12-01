export type Paint =
  | string
  | { type: 'linear'; angle: number; stops: { offset: number; color: string }[] };

export type Theme = {
  id: ThemeId;
  name: string;
  background: Paint;
  /** Solid colour(s) used for contrast checks against the background. */
  backgroundSamples: string[];
  text: string;
  muted: string;
  accent: string;
  /** Code panel fill. */
  panel: string;
  mode: 'light' | 'dark';
  /** The light/dark counterpart used by the theme mode toggle. */
  partner: ThemeId;
};

export type ThemeId = 'ink' | 'paper' | 'signal' | 'sunrise' | 'forest' | 'mint' | 'carbon' | 'mono';
export const THEME_IDS: ThemeId[] = ['ink', 'paper', 'signal', 'sunrise', 'forest', 'mint', 'carbon', 'mono'];

export const THEMES: Record<ThemeId, Theme> = {
  ink: {
    id: 'ink',
    mode: 'dark',
    partner: 'paper',
    name: 'Ink',
    background: '#0F1222',
    backgroundSamples: ['#0F1222'],
    text: '#F5F3EE',
    muted: '#A9ADC1',
    accent: '#FF6A3D',
    panel: '#1A1F38',
  },
  paper: {
    id: 'paper',
    mode: 'light',
    partner: 'ink',
    name: 'Paper',
    background: '#F3EEE3',
    backgroundSamples: ['#F3EEE3'],
    text: '#1C1A17',
    muted: '#5E574C',
    accent: '#B8441E',
    panel: '#E6DFD0',
  },
  signal: {
    id: 'signal',
    mode: 'dark',
    partner: 'sunrise',
    name: 'Signal',
    background: {
      type: 'linear',
      angle: 135,
      stops: [
        { offset: 0, color: '#2B3BFF' },
        { offset: 1, color: '#7A2BD6' },
      ],
    },
    backgroundSamples: ['#2B3BFF', '#7A2BD6'],
    text: '#FFFFFF',
    muted: '#DCD9FF',
    accent: '#FFD24A',
    panel: '#1B1F7A',
  },
  forest: {
    id: 'forest',
    mode: 'dark',
    partner: 'mint',
    name: 'Forest',
    background: '#0E2A22',
    backgroundSamples: ['#0E2A22'],
    text: '#EAF4EE',
    muted: '#9FC2B3',
    accent: '#7BE3A9',
    panel: '#153B30',
  },
  mono: {
    id: 'mono',
    mode: 'light',
    partner: 'carbon',
    name: 'Mono',
    background: '#FFFFFF',
    backgroundSamples: ['#FFFFFF'],
    text: '#0A0A0A',
    muted: '#454545',
    accent: '#0A0A0A',
    panel: '#F0F0F0',
  },
  sunrise: {
    id: 'sunrise',
    mode: 'light',
    partner: 'signal',
    name: 'Sunrise',
    background: {
      type: 'linear',
      angle: 135,
      stops: [
        { offset: 0, color: '#FFE4D1' },
        { offset: 1, color: '#FFD0E4' },
      ],
    },
    backgroundSamples: ['#FFE4D1', '#FFD0E4'],
    text: '#2A1030',
    muted: '#5B3A5E',
    accent: '#A8204F',
    panel: '#FFF3EA',
  },
  mint: {
    id: 'mint',
    mode: 'light',
    partner: 'forest',
    name: 'Mint',
    background: '#E8F3EC',
    backgroundSamples: ['#E8F3EC'],
    text: '#0E2A22',
    muted: '#3B5C50',
    accent: '#0B6B40',
    panel: '#D5E8DC',
  },
  carbon: {
    id: 'carbon',
    mode: 'dark',
    partner: 'mono',
    name: 'Carbon',
    background: '#111214',
    backgroundSamples: ['#111214'],
    text: '#F2F2F0',
    muted: '#A8A8A6',
    accent: '#F2F2F0',
    panel: '#202227',
  },
};
