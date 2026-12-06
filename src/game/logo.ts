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
    border: 'border-rose-300',
    glow: 'shadow-[0_0_20px_rgba(244,63,94,0.65)]',
    bg: 'from-rose-600/90 via-red-500/80 to-purple-800/90',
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

const LOGO_STORAGE_KEY = 'sunset_knuckle_logo_v2';

export function getDefaultLogoSettings(): LogoSettings {
  return {
    preset: 'sunset_crest',
    shape: 'rounded',
    theme: 'sunset',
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

const DEFAULT_CREST_FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%23f97316'/%3E%3Cstop offset='100%25' stop-color='%23dc2626'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='16' fill='url(%23g)'/%3E%3Cpath d='M34 10c2 8-4 13-2 20 4-3 7-7 7-12 7 6 10 13 10 21a17 17 0 1 1-34 0c0-11 8-20 19-29z' fill='%23fef08a'/%3E%3C/svg%3E";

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
    link.href = DEFAULT_CREST_FAVICON;
  }
}
