import React, { useState } from 'react';
import { ArrowRight, Crown, Home, RotateCcw, Trophy } from 'lucide-react';
import { CHARACTERS } from '../game/characters';
import { formatModeLabel, isHighScoreQualifying, saveHighScore } from '../game/storage';
import { GameMode, HighScoreEntry, MatchHudSnapshot } from '../game/types';
import { FighterAvatar } from './FighterAvatar';

interface GameOverModalProps {
  hud: MatchHudSnapshot;
  mode: GameMode;
  highScores: HighScoreEntry[];
  onHighScoresUpdate: (entries: HighScoreEntry[]) => void;
  onNextStage: () => void;
  onInstantRematch: () => void;
  onReturnToTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  hud,
  mode,
  highScores,
  onHighScoresUpdate,
  onNextStage,
  onInstantRematch,
  onReturnToTitle,
}) => {
  const p1Won = hud.winnerSlot === 0;
  const hasNextArcadeStage = mode === 'arcade' && p1Won && hud.arcadeStage < hud.arcadeTotalStages;
  const isArcadeChampion = mode === 'arcade' && p1Won && hud.arcadeStage >= hud.arcadeTotalStages;
  const isRunEnded = !hasNextArcadeStage;

  const canSaveScore = isRunEnded && mode !== 'versus' && isHighScoreQualifying(hud.score);

  const [playerName, setPlayerName] = useState('ACE');
  const [savedId, setSavedId] = useState<string | null>(null);
  const [savedRank, setSavedRank] = useState<number>(0);

  const winnerChar = hud.winnerSlot === 0 ? hud.p1.charId : hud.p2.charId;
  const winnerDef = CHARACTERS[winnerChar];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (savedId) return;
    const res = saveHighScore({
      name: playerName,
      score: hud.score,
      charId: hud.p1.charId,
      mode,
      stageReached: hud.arcadeStage,
      maxCombo: hud.maxComboRun,
    });
    setSavedId(res.savedId);
    setSavedRank(res.rank);
    onHighScoresUpdate(res.entries);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-5">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-amber-400/70 bg-gradient-to-b from-[#2a1238] via-[#1c0c28] to-[#110618] shadow-[0_24px_90px_rgba(0,0,0,0.85)]">
        {/* Top Banner */}
        <div
          className={`flex items-center justify-between gap-4 border-b border-white/15 px-5 py-4 sm:px-6 ${
            p1Won
              ? 'bg-gradient-to-r from-orange-500/35 via-amber-400/20 to-transparent'
              : 'bg-gradient-to-r from-rose-600/35 via-purple-600/20 to-transparent'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <FighterAvatar
              charId={winnerChar}
              size={64}
              className="shrink-0 rounded-2xl border-2 border-amber-300 shadow-lg"
            />
            <div>
              <div className="flex items-center gap-1.5 text-xs font-extrabold tracking-[0.2em] text-amber-300 uppercase">
                {isArcadeChampion ? (
                  <>
                    <Crown className="h-4 w-4 text-yellow-300" />
                    ARCADE CHAMPION!
                  </>
                ) : hasNextArcadeStage ? (
                  `STAGE ${hud.arcadeStage} CLEARED`
                ) : mode === 'versus' ? (
                  `PLAYER ${hud.winnerSlot === 0 ? '1' : '2'} VICTORY`
                ) : p1Won ? (
                  'MATCH VICTORY'
                ) : (
                  'KNOCKED OUT'
                )}
              </div>
              <h2 className="font-arcade text-2xl tracking-wide text-white arcade-text-shadow sm:text-4xl">
                {isArcadeChampion
                  ? `${winnerDef.name} REIGNS!`
                  : p1Won
                    ? `${winnerDef.name} WINS!`
                    : `${winnerDef.name} DEFEATS YOU`}
              </h2>
              <p className="text-xs italic text-orange-100/80">“{winnerDef.quote}”</p>
            </div>
          </div>

          <div className="hidden text-right sm:block">
            <div className="text-[10px] font-bold tracking-widest text-amber-300/80">TOTAL SCORE</div>
            <div className="font-arcade text-3xl text-amber-300">{hud.score.toLocaleString()}</div>
            <div className="text-[11px] font-bold text-white/70">MAX COMBO: {hud.maxComboRun} HITS</div>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="arcade-scroll flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {/* Score Breakdown Strip */}
          {mode !== 'versus' && (
            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-black/35 p-3 text-xs sm:grid-cols-4">
              <div className="rounded-xl bg-white/5 px-3 py-2">
                <div className="text-[10px] font-bold text-white/60">SCORE</div>
                <div className="font-arcade text-lg text-amber-300">{hud.score.toLocaleString()}</div>
              </div>
              <div className="rounded-xl bg-white/5 px-3 py-2">
                <div className="text-[10px] font-bold text-white/60">MAX COMBO</div>
                <div className="font-arcade text-lg text-orange-300">{hud.maxComboRun} HITS</div>
              </div>
              <div className="rounded-xl bg-white/5 px-3 py-2">
                <div className="text-[10px] font-bold text-white/60">HP + TIME</div>
                <div className="font-arcade text-lg text-emerald-300">
                  +{hud.lastScoreBreakdown.healthTimeBonus}
                </div>
              </div>
              <div className="rounded-xl bg-white/5 px-3 py-2">
                <div className="text-[10px] font-bold text-white/60">SPECIAL BONUS</div>
                <div className="font-arcade text-lg text-yellow-300">
                  +
                  {hud.lastScoreBreakdown.firstStrikeBonus +
                    hud.lastScoreBreakdown.ultimateFinishBonus +
                    hud.lastScoreBreakdown.perfectBonus}
                </div>
              </div>
            </div>
          )}

          {/* High-Score Name Entry when run concludes & qualifies */}
          {canSaveScore && !savedId && (
            <form
              onSubmit={handleSave}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/60 bg-gradient-to-r from-amber-500/20 to-orange-500/10 p-3.5"
            >
              <div>
                <div className="flex items-center gap-1.5 font-arcade text-sm text-yellow-300">
                  <Trophy className="h-4 w-4" />
                  NEW HIGH SCORE!
                </div>
                <p className="text-xs text-amber-100/80">Enter your callsign for the Hall of Fighters:</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={8}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value.toUpperCase())}
                  placeholder="NAME"
                  className="w-28 rounded-xl border border-amber-300/60 bg-black/50 px-3 py-2 text-center font-arcade text-sm tracking-widest text-white uppercase outline-none focus:border-yellow-300"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-gradient-to-r from-yellow-400 to-orange-500 px-4 py-2 font-arcade text-xs text-black shadow-lg transition hover:brightness-110 active:scale-95"
                >
                  SAVE
                </button>
              </div>
            </form>
          )}

          {savedId && (
            <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-2.5 text-center text-xs font-bold text-emerald-200">
              RECORD SAVED! RANK #{savedRank} ON THE LOCAL LEADERBOARD
            </div>
          )}

          {/* Local High-Score Table */}
          {isRunEnded && (
            <div className="rounded-2xl border border-white/10 bg-black/35 p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-arcade text-sm tracking-wider text-amber-300">
                  <Trophy className="h-4 w-4" />
                  LOCAL HIGH SCORES
                </span>
                <span className="text-[11px] font-bold text-white/50">TOP 10 RECORDS</span>
              </div>
              <div className="max-h-44 space-y-1 overflow-y-auto pr-1 arcade-scroll">
                {highScores.slice(0, 8).map((entry, idx) => {
                  const isMine = entry.id === savedId;
                  return (
                    <div
                      key={entry.id}
                      className={`grid grid-cols-[28px_32px_1fr_auto_auto] items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs ${
                        isMine
                          ? 'border border-amber-300/70 bg-amber-500/25 font-bold text-yellow-200'
                          : idx === 0
                            ? 'bg-amber-400/10 text-amber-100'
                            : 'bg-white/[0.04] text-white/85'
                      }`}
                    >
                      <span className="font-arcade text-amber-300">#{idx + 1}</span>
                      <FighterAvatar charId={entry.charId} size={24} className="rounded-md" />
                      <div className="truncate">
                        <span className="font-arcade tracking-wide">{entry.name}</span>
                        <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-white/70">
                          {formatModeLabel(entry.mode)}
                        </span>
                      </div>
                      <span className="hidden text-[11px] text-orange-200/80 sm:inline">
                        {entry.maxCombo} HIT
                      </span>
                      <span className="font-arcade text-sm text-amber-300">
                        {entry.score.toLocaleString()}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 bg-black/45 px-5 py-4">
          {hasNextArcadeStage ? (
            <button
              onClick={onNextStage}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-300 px-5 py-3.5 font-arcade text-base text-[#180a12] shadow-lg shadow-orange-500/35 transition hover:brightness-110 active:scale-95"
            >
              NEXT STAGE ({hud.arcadeStage + 1}/{hud.arcadeTotalStages})
              <ArrowRight className="h-5 w-5" />
            </button>
          ) : (
            <button
              onClick={onInstantRematch}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 via-amber-400 to-yellow-300 px-5 py-3.5 font-arcade text-base text-[#180a12] shadow-lg shadow-orange-500/35 transition hover:brightness-110 active:scale-95"
            >
              <RotateCcw className="h-5 w-5" />
              {mode === 'arcade' ? 'NEW ARCADE RUN' : 'INSTANT REMATCH'}
            </button>
          )}

          <button
            onClick={onReturnToTitle}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-3.5 font-arcade text-sm text-white transition hover:bg-white/20 active:scale-95"
          >
            <Home className="h-4 w-4" />
            ROSTER
          </button>
        </div>
      </div>
    </div>
  );
};
