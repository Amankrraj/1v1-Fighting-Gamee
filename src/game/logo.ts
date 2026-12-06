import { CharacterId } from './types';

export type LogoPreset =
  | 'sunset_crest'
  | 'custom_upload'
  | CharacterId;

export type LogoShape = 'circle' | 'rounded' | 'hex';

export type LogoTheme = 'sunset' | 'volt' | 'crimson' | 'jade' | 'royal';

export interface LogoSettings {
  preset: LogoPreset;
  shape: LogoShape;
  theme: LogoTheme;
  customDataUrl: string | null;
}

export const LOGO_THEME_STYLES: Record<
  LogoTheme,
  { label: string; border: string; glow: string; bg: string }
> = {
  sunset: {
    label: 'Sunset Gold',
    border: 'border-amber-300',
    glow: 'shadow-[0_0_20px_rgba(251,191,36,0.65)]',
    bg: 'from-orange-500/90 via-amber-400/80 to-rose-600/90',
  },
  volt: {
    label: 'Volt Cyan',
    border: 'border-cyan-300',
    glow: 'shadow-[0_0_20px_rgba(34,211,238,0.65)]',
    bg: 'from-cyan-500/90 via-sky-500/80 to-blue-700/90',
  },
  crimson: {
    label: 'Crimson Eclipse',
    border: 'border-rose-400',
    glow: 'shadow-[0_0_22px_rgba(225,29,72,0.8)]',
    bg: 'from-[#dc143c] via-[#9f1239] to-[#450a0a]',
  },
  jade: {
    label: 'Jade Lotus',
    border: 'border-emerald-300',
    glow: 'shadow-[0_0_20px_rgba(16,185,129,0.65)]',
    bg: 'from-emerald-500/90 via-teal-500/80 to-amber-500/80',
  },
  royal: {
    label: 'Neon Arcade',
    border: 'border-yellow-200',
    glow: 'shadow-[0_0_22px_rgba(250,204,21,0.75)]',
    bg: 'from-fuchsia-600/90 via-purple-600/85 to-amber-400/90',
  },
};

const LOGO_STORAGE_KEY = 'sunset_knuckle_logo_v3';

export function getDefaultLogoSettings(): LogoSettings {
  return {
    preset: 'ryuji',
    shape: 'rounded',
    theme: 'crimson',
    customDataUrl: null,
  };
}

export function loadLogoSettings(): LogoSettings {
  const defaults = getDefaultLogoSettings();
  try {
    const raw = localStorage.getItem(LOGO_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<LogoSettings>;
    const validShapes: LogoShape[] = ['circle', 'rounded', 'hex'];
    const validThemes: LogoTheme[] = ['sunset', 'volt', 'crimson', 'jade', 'royal'];
    const validPresets: LogoPreset[] = [
      'sunset_crest',
      'custom_upload',
      'ryuji',
      'kira',
      'titan',
      'meilin',
      'valen',
    ];
    return {
      preset: validPresets.includes(parsed.preset as LogoPreset)
        ? (parsed.preset as LogoPreset)
        : defaults.preset,
      shape: validShapes.includes(parsed.shape as LogoShape)
        ? (parsed.shape as LogoShape)
        : defaults.shape,
      theme: validThemes.includes(parsed.theme as LogoTheme)
        ? (parsed.theme as LogoTheme)
        : defaults.theme,
      customDataUrl: typeof parsed.customDataUrl === 'string' ? parsed.customDataUrl : null,
    };
  } catch {
    return defaults;
  }
}

export function saveLogoSettings(settings: LogoSettings): void {
  try {
    localStorage.setItem(LOGO_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

const DEFAULT_RYUJI_CRIMSON_FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cdefs%3E%3ClinearGradient id='c' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%23dc143c'/%3E%3Cstop offset='55%25' stop-color='%239f1239'/%3E%3Cstop offset='100%25' stop-color='%23450a0a'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='100' height='100' rx='18' fill='url(%23c)'/%3E%3Cpath d='M14 100 Q22 68 50 68 Q78 68 86 100 Z' fill='%23f5f2eb' stroke='%23150d1e' stroke-width='4'/%3E%3Cellipse cx='50' cy='46' rx='22' ry='23' fill='%23f2c19c' stroke='%23150d1e' stroke-width='4'/%3E%3Cpath d='M25 38 L18 22 L34 24 L42 10 L54 21 L68 12 L72 26 L82 28 L73 40 Z' fill='%231a1520' stroke='%23150d1e' stroke-width='3.5' stroke-linejoin='round'/%3E%3Crect x='26' y='29' width='48' height='9' rx='3' fill='%23ef4444' stroke='%23150d1e' stroke-width='3'/%3E%3Cpath d='M27 33 L8 42 L13 49 L28 38 Z' fill='%23ef4444' stroke='%23150d1e' stroke-width='2.5'/%3E%3Cpath d='M36 44 L46 46 L38 48 Z' fill='%23181020'/%3E%3Cpath d='M64 44 L54 46 L62 48 Z' fill='%23181020'/%3E%3C/svg%3E";

export function syncWebsiteFavicon(settings: LogoSettings): void {
  if (typeof document === 'undefined') return;
  let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  if (settings.preset === 'custom_upload' && settings.customDataUrl) {
    link.href = settings.customDataUrl;
  } else {
    link.href = DEFAULT_RYUJI_CRIMSON_FAVICON;
  }
}
