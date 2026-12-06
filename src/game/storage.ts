import { GameMode, HighScoreEntry } from './types';

const STORAGE_KEY = 'sunset_knuckle_highscores_v1';

const SEEDED_SCORES: HighScoreEntry[] = [
  {
    id: 'seed-1',
    name: 'KENJI',
    score: 28400,
    charId: 'ryuji',
    mode: 'arcade',
    stageReached: 4,
    maxCombo: 9,
    date: 'ARCADE',
  },
  {
    id: 'seed-2',
    name: 'VOLT',
    score: 23150,
    charId: 'kira',
    mode: 'arcade',
    stageReached: 4,
    maxCombo: 11,
    date: 'ARCADE',
  },
  {
    id: 'seed-3',
    name: 'CRIMSON',
    score: 18600,
    charId: 'valen',
    mode: 'arcade',
    stageReached: 3,
    maxCombo: 7,
    date: 'ARCADE',
  },
  {
    id: 'seed-4',
    name: 'LOTUS',
    score: 14200,
    charId: 'meilin',
    mode: 'arcade',
    stageReached: 3,
    maxCombo: 8,
    date: 'ARCADE',
  },
  {
    id: 'seed-5',
    name: 'FORGE',
    score: 9850,
    charId: 'titan',
    mode: 'quick',
    stageReached: 1,
    maxCombo: 5,
    date: 'ARCADE',
  },
];

export function loadHighScores(): HighScoreEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SEEDED_SCORES));
      return [...SEEDED_SCORES];
    }
    const parsed = JSON.parse(raw) as HighScoreEntry[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...SEEDED_SCORES];
    }
    return parsed.sort((a, b) => b.score - a.score).slice(0, 10);
  } catch {
    return [...SEEDED_SCORES];
  }
}

export function saveHighScore(entry: Omit<HighScoreEntry, 'id' | 'date'>): {
  entries: HighScoreEntry[];
  savedId: string;
  rank: number;
} {
  const existing = loadHighScores();
  const cleanName = (entry.name.trim().toUpperCase().slice(0, 8) || 'PLAYER');
  const savedId = `hs-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const now = new Date();
  const dateStr = `${now.getMonth() + 1}/${now.getDate()}`;

  const newEntry: HighScoreEntry = {
    ...entry,
    name: cleanName,
    id: savedId,
    date: dateStr,
  };

  const merged = [...existing, newEntry]
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota issues cleanly
  }

  const rank = merged.findIndex((e) => e.id === savedId) + 1;
  return { entries: merged, savedId, rank };
}

export function isHighScoreQualifying(score: number): boolean {
  if (score <= 0) return false;
  const list = loadHighScores();
  if (list.length < 10) return true;
  return score > list[list.length - 1].score;
}

export function getBestScore(): number {
  const list = loadHighScores();
  return list.length > 0 ? list[0].score : 0;
}

export function formatModeLabel(mode: GameMode): string {
  if (mode === 'arcade') return 'ARCADE';
  if (mode === 'quick') return '1V1 CPU';
  return '2P VS';
}
