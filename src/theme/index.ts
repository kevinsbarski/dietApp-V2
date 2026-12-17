import { Platform, useColorScheme } from 'react-native';
import { Easing } from 'react-native-reanimated';

/**
 * Glass r2 color roles — one job per color.
 * blue = interactive only · food = burnt orange (r2 fix: coral read as "danger") ·
 * activity = teal · alert = red (alerts and heart rate only).
 */
const light = {
  bg: '#F4F5F7',
  wash: '#E7EEFB',
  card: '#FFFFFF',
  border: '#E6E8EC',
  hairline: 'rgba(14,21,37,0.10)',
  text: '#0E1525',
  text2: '#5B6577',
  text3: '#8B94A5',
  blue: '#1F6BEA',
  blueSoft: 'rgba(31,107,234,0.10)',
  onBlue: '#FFFFFF',
  food: '#C2650A',
  foodSoft: 'rgba(194,101,10,0.12)',
  activity: '#0B8A6D',
  activitySoft: 'rgba(11,138,109,0.12)',
  alert: '#DC2626',
  alertSoft: 'rgba(220,38,38,0.10)',
  track: 'rgba(14,21,37,0.08)',
  input: 'rgba(118,128,150,0.13)',
  scrim: 'rgba(14,21,37,0.35)',
  live: '#0B1020',
  statusFade: ['rgba(244,245,247,0.94)', 'rgba(244,245,247,0.75)', 'rgba(244,245,247,0)'] as readonly string[],
  aurora: ['#9DBDFF', '#8FE3CB', '#FFC59A'] as readonly string[],
};

export type Palette = typeof light;

/** Dark: deep navy, lighter surfaces instead of shadows, brighter accents. */
const dark: Palette = {
  bg: '#0B1020',
  wash: '#121A33',
  card: '#161D2F',
  border: '#232C42',
  hairline: 'rgba(255,255,255,0.10)',
  text: '#F2F5FB',
  text2: '#9AA4B6',
  text3: '#6B7589',
  blue: '#5B9BFF',
  blueSoft: 'rgba(91,155,255,0.16)',
  onBlue: '#0B1020',
  food: '#F0923B',
  foodSoft: 'rgba(240,146,59,0.16)',
  activity: '#34C9A3',
  activitySoft: 'rgba(52,201,163,0.16)',
  alert: '#F87171',
  alertSoft: 'rgba(248,113,113,0.16)',
  track: 'rgba(255,255,255,0.10)',
  input: 'rgba(255,255,255,0.08)',
  scrim: 'rgba(0,0,0,0.5)',
  live: '#0B1020',
  statusFade: ['rgba(11,16,32,0.94)', 'rgba(11,16,32,0.75)', 'rgba(11,16,32,0)'] as readonly string[],
  aurora: ['#2F4FA8', '#16775F', '#8A4A1C'] as readonly string[],
};

export function useColors(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

export function useIsDark(): boolean {
  return useColorScheme() === 'dark';
}

/** New York (Apple's serif) for titles and big numbers; SF Pro for everything else. */
export const fonts = {
  serif: Platform.select({ ios: 'ui-serif', default: 'serif' }),
  sans: Platform.select({ ios: 'system-ui', default: undefined }),
  rounded: Platform.select({ ios: 'ui-rounded', default: undefined }),
};

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 28, gutter: 20 } as const;
export const radius = { card: 20, field: 14, pill: 999, button: 16 } as const;

/** Strong curves — the built-ins are too weak. Never ease-in on UI. */
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
export const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);
export const EASE_SHEET = Easing.bezier(0.32, 0.72, 0, 1);
export const EASE_OUT_CSS = 'cubic-bezier(0.23, 1, 0.32, 1)';

/** Space the floating tab bar takes at the bottom of scrolling screens. */
export const TAB_BAR_CLEARANCE = 120;
