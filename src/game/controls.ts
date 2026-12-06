import { InputState } from './types';

export type ControlAction = keyof InputState;
export type KeyBindings = Record<ControlAction, string>;
export type TouchSize = 'compact' | 'normal' | 'large';

export interface ControlSettings {
  p1: KeyBindings;
  p2: KeyBindings;
  touchOpacity: number;
  touchSize: TouchSize;
}

export const CONTROL_ACTION_META: {
  action: ControlAction;
  label: string;
  shortLabel: string;
  accentClass: string;
}[] = [
  { action: 'left', label: 'Move Left', shortLabel: 'Left', accentClass: 'text-amber-300' },
  { action: 'right', label: 'Move Right', shortLabel: 'Right', accentClass: 'text-amber-300' },
  { action: 'up', label: 'Jump', shortLabel: 'Jump', accentClass: 'text-amber-300' },
  { action: 'down', label: 'Crouch', shortLabel: 'Crouch', accentClass: 'text-amber-300' },
  { action: 'block', label: 'Guard / Block', shortLabel: 'Guard', accentClass: 'text-sky-300' },
  { action: 'light', label: 'Light Attack', shortLabel: 'Light', accentClass: 'text-emerald-300' },
  { action: 'heavy', label: 'Heavy Strike', shortLabel: 'Heavy', accentClass: 'text-orange-300' },
  { action: 'special', label: 'Special Art', shortLabel: 'Special', accentClass: 'text-fuchsia-300' },
  { action: 'ultimate', label: 'Ultimate (100%)', shortLabel: 'Ult', accentClass: 'text-yellow-300' },
  { action: 'dash', label: 'Dash', shortLabel: 'Dash', accentClass: 'text-cyan-300' },
];

export const DEFAULT_P1_BINDINGS: KeyBindings = {
  left: 'KeyA',
  right: 'KeyD',
  up: 'KeyW',
  down: 'KeyS',
  block: 'KeyI',
  light: 'KeyJ',
  heavy: 'KeyK',
  special: 'KeyL',
  ultimate: 'KeyU',
  dash: 'ShiftLeft',
};

export const DEFAULT_P1_VERSUS_BINDINGS: KeyBindings = {
  left: 'KeyA',
  right: 'KeyD',
  up: 'KeyW',
  down: 'KeyS',
  block: 'KeyT',
  light: 'KeyF',
  heavy: 'KeyG',
  special: 'KeyH',
  ultimate: 'KeyR',
  dash: 'ShiftLeft',
};

export const DEFAULT_P2_BINDINGS: KeyBindings = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  up: 'ArrowUp',
  down: 'ArrowDown',
  block: 'Numpad0',
  light: 'Numpad1',
  heavy: 'Numpad2',
  special: 'Numpad3',
  ultimate: 'NumpadEnter',
  dash: 'ShiftRight',
};

// Ergonomic secondary 1P keys so Arrows + Z/X/C/V/Space also work unless rebound by the user
const ONE_PLAYER_ALT_KEYS: Record<ControlAction, string[]> = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  block: ['KeyB'],
  light: ['KeyZ', 'KeyF'],
  heavy: ['KeyX', 'KeyG'],
  special: ['KeyC', 'KeyH'],
  ultimate: ['KeyV', 'Space'],
  dash: ['ShiftRight'],
};

const VERSUS_P2_ALT_KEYS: Partial<Record<ControlAction, string[]>> = {
  block: ['KeyI'],
  light: ['KeyJ'],
  heavy: ['KeyK'],
  special: ['KeyL'],
  ultimate: ['KeyU'],
};

const SETTINGS_STORAGE_KEY = 'sunset_knuckle_controls_v1';

export function getDefaultControlSettings(): ControlSettings {
  return {
    p1: { ...DEFAULT_P1_BINDINGS },
    p2: { ...DEFAULT_P2_BINDINGS },
    touchOpacity: 0.85,
    touchSize: 'normal',
  };
}

function sanitizeBindings(raw: unknown, fallback: KeyBindings): KeyBindings {
  const out: KeyBindings = { ...fallback };
  if (!raw || typeof raw !== 'object') return out;
  const obj = raw as Record<string, unknown>;
  for (const { action } of CONTROL_ACTION_META) {
    const val = obj[action];
    if (typeof val === 'string' && val.length > 0) {
      out[action] = val;
    }
  }
  return out;
}

export function loadControlSettings(): ControlSettings {
  const defaults = getDefaultControlSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ControlSettings>;
    const touchOpacity =
      typeof parsed.touchOpacity === 'number'
        ? Math.max(0.35, Math.min(1, parsed.touchOpacity))
        : defaults.touchOpacity;
    const touchSize: TouchSize =
      parsed.touchSize === 'compact' || parsed.touchSize === 'normal' || parsed.touchSize === 'large'
        ? parsed.touchSize
        : defaults.touchSize;
    return {
      p1: sanitizeBindings(parsed.p1, defaults.p1),
      p2: sanitizeBindings(parsed.p2, defaults.p2),
      touchOpacity,
      touchSize,
    };
  } catch {
    return defaults;
  }
}

export function saveControlSettings(settings: ControlSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export function formatKeyCode(code: string): string {
  if (!code) return '---';
  if (code.startsWith('Key')) return code.slice(3).toUpperCase();
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) {
    const sub = code.slice(6);
    if (sub === 'Enter') return 'NUM ENT';
    return `NUM ${sub}`;
  }
  const map: Record<string, string> = {
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
    Space: 'SPACE',
    ShiftLeft: 'L-SHIFT',
    ShiftRight: 'R-SHIFT',
    ControlLeft: 'L-CTRL',
    ControlRight: 'R-CTRL',
    AltLeft: 'L-ALT',
    AltRight: 'R-ALT',
    Enter: 'ENTER',
    Backspace: 'BKSP',
    Tab: 'TAB',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Semicolon: ';',
    Quote: "'",
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Minus: '-',
    Equal: '=',
    Backquote: '`',
  };
  return map[code] ?? code.toUpperCase();
}

export function readBoundInput(
  keysDown: Set<string>,
  primaryBindings: KeyBindings,
  usedElsewhere: Set<string>,
  altMap?: Partial<Record<ControlAction, string[]>>
): InputState {
  const boundSet = new Set(Object.values(primaryBindings));

  const isPressed = (action: ControlAction): boolean => {
    if (keysDown.has(primaryBindings[action])) return true;
    const alts = altMap?.[action];
    if (!alts) return false;
    for (const alt of alts) {
      // Only allow secondary fallback key if it wasn't explicitly bound to another action
      if (!boundSet.has(alt) && !usedElsewhere.has(alt) && keysDown.has(alt)) {
        return true;
      }
    }
    return false;
  };

  return {
    left: isPressed('left'),
    right: isPressed('right'),
    up: isPressed('up'),
    down: isPressed('down'),
    block: isPressed('block'),
    light: isPressed('light'),
    heavy: isPressed('heavy'),
    special: isPressed('special'),
    ultimate: isPressed('ultimate'),
    dash: isPressed('dash'),
  };
}

export function get1PAltMap(): Record<ControlAction, string[]> {
  return ONE_PLAYER_ALT_KEYS;
}

export function get2PP2AltMap(): Partial<Record<ControlAction, string[]>> {
  return VERSUS_P2_ALT_KEYS;
}
