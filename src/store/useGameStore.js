import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BOARD_TYPES } from '../constants/cardImages';
import { playSound, triggerHaptic } from '../utils/feedback';
import { updateMemoryRank, getMemoryTopTen } from '../utils/memoryRankApi';

const STORAGE_KEYS = {
  LEADERBOARD: '@memory_game_leaderboard_v2',
  BEST_SCORES: '@memory_game_best_scores_v2',
  SETTINGS: '@memory_game_settings_v2',
};

export const DIFFICULTIES = {
  '4x4': { label: '4×4', gridSize: 4, pairs: 8 },
  '6x6': { label: '6×6', gridSize: 6, pairs: 18 },
  '8x8': { label: '8×8', gridSize: 8, pairs: 32 },
};

function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const PAIR_COLORS = [
  '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6',
  '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7',
  '#d946ef', '#ec4899', '#f43f5e', '#84cc16', '#10b981',
  '#0ea5e9', '#2563eb', '#7c3aed', '#c026d3', '#db2777',
  '#fb7185', '#fb923c', '#facc15', '#4ade80', '#2dd4bf',
  '#38bdf8', '#60a5fa', '#a78bfa', '#c084fc', '#e879f9',
  '#f472b6', '#94a3b8',
];

function buildDeck(difficultyKey, selectedBoardType = 'random') {
  const { pairs } = DIFFICULTIES[difficultyKey];
  const boardKeys = Object.keys(BOARD_TYPES).filter((boardKey) => {
    const board = BOARD_TYPES[boardKey];
    return (board.cards?.length ?? board.symbols?.length ?? 0) >= pairs;
  });

  let boardType = selectedBoardType;
  if (boardType === 'random' || !BOARD_TYPES[boardType]) {
    boardType = boardKeys[Math.floor(Math.random() * boardKeys.length)] ?? 'playingCards';
  } else if ((BOARD_TYPES[boardType].cards?.length ?? BOARD_TYPES[boardType].symbols?.length ?? 0) < pairs) {
    boardType = boardKeys[0] ?? 'playingCards';
  }

  const board = BOARD_TYPES[boardType] ?? BOARD_TYPES.playingCards;
  const entries = board.cards
    ? shuffleArray(board.cards).slice(0, pairs)
    : shuffleArray(board.symbols).slice(0, pairs).map((symbol) => ({ id: symbol, symbol }));

  const deck = entries.flatMap((entry, pairIndex) => {
    const symbol = entry.symbol;
    const pairId = `${boardType}_${pairIndex}_${symbol}`;
    const pairColor = PAIR_COLORS[pairIndex % PAIR_COLORS.length];
    return [0, 1].map((copyIndex) => ({
      uid: `${pairId}_${copyIndex}_${Math.random().toString(36).slice(2, 6)}`,
      pairId,
      symbol,
      source: entry.source,
      pairColor,
      boardType,
      copyIndex,
    }));
  });

  return { deck: shuffleArray(deck), boardType };
}

const initialBoard = buildDeck('4x4');

export const useGameStore = create((set, get) => ({
  // Settings & Theme
  themeMode: 'dark',
  soundEnabled: true,
  hapticsEnabled: true,

  // Game State
  difficulty: '4x4',
  cards: initialBoard.deck,
  boardType: initialBoard.boardType,
  flippedIndices: [],
  matchedIndices: [],
  moves: 0,
  elapsedSeconds: 0,
  isTimerRunning: false,
  isChecking: false,
  gameWon: false,
  isNewBest: false,
  soloLevel: 1,
  soloLevelEnabled: false,
  timedLevel: 1,
  timedLevelEnabled: false,
  cpuLevel: 1,
  cpuLevelEnabled: false,
  pointsMode: false,
  powerUpProgress: 0,
  powerUpCharges: 0,
  powerUpUsed: false,

  // Persisted Records
  bestScores: {
    '4x4': null, // { moves, time, score }
    '6x6': null,
    '8x8': null,
  },
  leaderboard: [], // [{ id, player, difficulty, moves, time, score, date }]

  hydrateStorage: async () => {
    try {
      const [lbRaw, bestRaw, settingsRaw] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.LEADERBOARD),
        AsyncStorage.getItem(STORAGE_KEYS.BEST_SCORES),
        AsyncStorage.getItem(STORAGE_KEYS.SETTINGS),
      ]);

      const settings = settingsRaw ? JSON.parse(settingsRaw) : {};
      const difficulty = DIFFICULTIES[settings.difficulty]
        ? settings.difficulty
        : '4x4';
      const persistedBoardType = BOARD_TYPES[settings.boardType]
        ? settings.boardType
        : 'random';
      const hydratedBoard = buildDeck(difficulty, persistedBoardType);

      set({
        leaderboard: lbRaw ? JSON.parse(lbRaw) : [],
        bestScores: bestRaw
          ? JSON.parse(bestRaw)
          : { '4x4': null, '6x6': null, '8x8': null },
        ...settings,
        difficulty,
        cards: hydratedBoard.deck,
        boardType: hydratedBoard.boardType,
        soloLevel: Number.isInteger(settings.soloLevel)
          ? Math.max(1, settings.soloLevel)
          : 1,
        timedLevel: Number.isInteger(settings.timedLevel)
          ? Math.max(1, settings.timedLevel)
          : 1,
        cpuLevel: Number.isInteger(settings.cpuLevel)
          ? Math.max(1, settings.cpuLevel)
          : 1,
        powerUpProgress: Number.isInteger(settings.powerUpProgress)
          ? Math.max(0, Math.min(3, settings.powerUpProgress))
          : 0,
        powerUpCharges: Number.isInteger(settings.powerUpCharges)
          ? Math.max(0, settings.powerUpCharges)
          : 0,
        powerUpUsed: false,
      });
    } catch (_) {}
  },

  persistSettings: async (partial) => {
    const state = get();
    const next = {
      themeMode: partial.themeMode ?? state.themeMode,
      soundEnabled: partial.soundEnabled ?? state.soundEnabled,
      hapticsEnabled: partial.hapticsEnabled ?? state.hapticsEnabled,
      difficulty: partial.difficulty ?? state.difficulty,
      boardType: partial.boardType ?? state.boardType,
      powerUpProgress: partial.powerUpProgress ?? state.powerUpProgress,
      powerUpCharges: partial.powerUpCharges ?? state.powerUpCharges,
    };
    set(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next));
    } catch (_) {}
  },

  toggleTheme: () => {
    const nextTheme = get().themeMode === 'dark' ? 'light' : 'dark';
    get().persistSettings({ themeMode: nextTheme });
  },

  toggleSound: () => {
    get().persistSettings({ soundEnabled: !get().soundEnabled });
  },

  toggleHaptics: () => {
    get().persistSettings({ hapticsEnabled: !get().hapticsEnabled });
  },

  setSoloLevelEnabled: (enabled) => set({ soloLevelEnabled: enabled }),

  setTimedLevelEnabled: (enabled) => set({ timedLevelEnabled: enabled }),

  setCpuLevelEnabled: (enabled) => set({ cpuLevelEnabled: enabled }),

  // In points mode a cleared board does not end the game; the first to the target score wins.
  setPointsMode: (enabled) => set({ pointsMode: enabled }),

  declareWin: () => {
    set({ gameWon: true, isTimerRunning: false, flippedIndices: [], isChecking: false });
    triggerHaptic('win', get().hapticsEnabled);
  },

  setDifficulty: (difficultyKey, selectedBoardType = 'random') => {
    if (!DIFFICULTIES[difficultyKey]) return;
    const nextBoard = buildDeck(difficultyKey, selectedBoardType);
    set({
      difficulty: difficultyKey,
      cards: nextBoard.deck,
      boardType: nextBoard.boardType,
      flippedIndices: [],
      matchedIndices: [],
      moves: 0,
      elapsedSeconds: 0,
      isTimerRunning: false,
      isChecking: false,
      gameWon: false,
      isNewBest: false,
      powerUpUsed: false,
    });
    get().persistSettings({
      difficulty: difficultyKey,
      boardType: nextBoard.boardType,
    });
  },

  restartGame: () => {
    const { difficulty, boardType } = get();
    const nextBoard = buildDeck(difficulty, boardType);
    set({
      cards: nextBoard.deck,
      boardType: nextBoard.boardType,
      flippedIndices: [],
      matchedIndices: [],
      moves: 0,
      elapsedSeconds: 0,
      isTimerRunning: false,
      isChecking: false,
      gameWon: false,
      isNewBest: false,
      powerUpUsed: false,
    });
  },

  recordRewardedAd: async () => {
    const state = get();
    const nextProgress = state.powerUpProgress + 1;
    const earnedCharge = nextProgress >= 4;
    const next = {
      powerUpProgress: earnedCharge ? 0 : nextProgress,
      powerUpCharges: state.powerUpCharges + (earnedCharge ? 1 : 0),
    };
    set(next);
    try {
      const settingsRaw = await AsyncStorage.getItem(STORAGE_KEYS.SETTINGS);
      const settings = settingsRaw ? JSON.parse(settingsRaw) : {};
      await AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify({ ...settings, ...next }));
    } catch (_) {}
    return earnedCharge;
  },

  guestRankClaim: null,

  offerGuestRank: async (boardGrid, level) => {
    try {
      const top = await getMemoryTopTen(boardGrid);
      const qualifies = !Array.isArray(top)
        || top.length < 10
        || level > Math.min(...top.map((entry) => entry.level));
      if (qualifies) set({ guestRankClaim: { boardGrid, level } });
    } catch (_) {}
  },

  clearGuestRankClaim: () => set({ guestRankClaim: null }),

  grantPowerUp: () => {
    const powerUpCharges = get().powerUpCharges + 1;
    set({ powerUpCharges });
    get().persistSettings({ powerUpCharges });
  },

  usePowerUp: () => {
    const state = get();
    if (state.powerUpUsed || state.powerUpCharges < 1) return false;
    const powerUpCharges = state.powerUpCharges - 1;
    set({ powerUpCharges, powerUpUsed: true });
    get().persistSettings({ powerUpCharges });
    return true;
  },

  tickTimer: () => {
    const { isTimerRunning, gameWon } = get();
    if (isTimerRunning && !gameWon) {
      set((state) => ({ elapsedSeconds: state.elapsedSeconds + 1 }));
    }
  },

  flipCard: (index) => {
    const {
      cards,
      flippedIndices,
      matchedIndices,
      isChecking,
      gameWon,
      isTimerRunning,
      soundEnabled,
      hapticsEnabled,
    } = get();

    if (
      gameWon ||
      isChecking ||
      flippedIndices.includes(index) ||
      matchedIndices.includes(index)
    ) {
      return null;
    }

    if (!isTimerRunning) {
      set({ isTimerRunning: true });
    }

    playSound('flip', soundEnabled);
    triggerHaptic('flip', hapticsEnabled);

    const newFlipped = [...flippedIndices, index];
    set({ flippedIndices: newFlipped });

    if (newFlipped.length === 1) {
      return 'first';
    }

    if (newFlipped.length === 2) {
      const nextMoves = get().moves + 1;
      set({ moves: nextMoves, isChecking: true });

      const [firstIdx, secondIdx] = newFlipped;
      const isMatch = cards[firstIdx].pairId === cards[secondIdx].pairId;

      if (isMatch) {
        const nextMatched = [...matchedIndices, firstIdx, secondIdx];
        const cleared = nextMatched.length === cards.length;
        const won = cleared && !get().pointsMode;

        set({
          matchedIndices: nextMatched,
          flippedIndices: [],
          isChecking: false,
          gameWon: won,
          isTimerRunning: !won,
        });

        if (cleared && !won) {
          playSound('match', soundEnabled);
          triggerHaptic('match', hapticsEnabled);
          return 'clear';
        }

        if (won) {
          triggerHaptic('win', hapticsEnabled);
          get().recordWin(nextMoves, get().elapsedSeconds);
          get().checkSoloLevel(nextMoves);
          get().checkTimedLevel();
          return 'win';
        } else {
          playSound('match', soundEnabled);
          triggerHaptic('match', hapticsEnabled);
          return 'match';
        }
      } else {
        playSound('mismatch', soundEnabled);
        triggerHaptic('mismatch', hapticsEnabled);

        setTimeout(() => {
          set({
            flippedIndices: [],
            isChecking: false,
          });
        }, 700);
        return 'mismatch';
      }
    }
  },

  checkSoloLevel: async (finalMoves) => {
    const currentLevel = get().soloLevel;
    const baseMoveLimit = currentLevel <= 1
      ? 18
      : currentLevel === 2
        ? 17
        : currentLevel <= 4
          ? 15
          : currentLevel <= 6
            ? 12
            : 11;
    const { difficulty } = get();
    const gridMoveBonus = difficulty === '6x6' ? 6 : difficulty === '8x8' ? 12 : 0;
    const moveLimit = baseMoveLimit + gridMoveBonus;

    if (get().soloLevelEnabled && finalMoves <= moveLimit) {
      const nextLevel = get().soloLevel + 1;
      set({ soloLevel: nextLevel });
      try {
        const settingsRaw = await AsyncStorage.getItem(STORAGE_KEYS.SETTINGS);
        const settings = settingsRaw ? JSON.parse(settingsRaw) : {};
        await AsyncStorage.setItem(
          STORAGE_KEYS.SETTINGS,
          JSON.stringify({ ...settings, soloLevel: nextLevel })
        );

        const playerName = (await AsyncStorage.getItem('@memory_player_name_v1'))?.trim();
        if (playerName) {
          await updateMemoryRank(playerName, difficulty, nextLevel);
        } else {
          get().offerGuestRank(difficulty, nextLevel);
        }
      } catch (_) {}
    }
  },

  checkTimedLevel: async () => {
    if (!get().timedLevelEnabled) return;

    const nextLevel = get().timedLevel + 1;
    set({ timedLevel: nextLevel });
    try {
      const settingsRaw = await AsyncStorage.getItem(STORAGE_KEYS.SETTINGS);
      const settings = settingsRaw ? JSON.parse(settingsRaw) : {};
      await AsyncStorage.setItem(
        STORAGE_KEYS.SETTINGS,
        JSON.stringify({ ...settings, timedLevel: nextLevel })
      );
    } catch (_) {}
  },

  checkCpuLevel: async () => {
    if (!get().cpuLevelEnabled) return;

    const nextLevel = get().cpuLevel + 1;
    set({ cpuLevel: nextLevel });
    try {
      const settingsRaw = await AsyncStorage.getItem(STORAGE_KEYS.SETTINGS);
      const settings = settingsRaw ? JSON.parse(settingsRaw) : {};
      await AsyncStorage.setItem(
        STORAGE_KEYS.SETTINGS,
        JSON.stringify({ ...settings, cpuLevel: nextLevel })
      );
    } catch (_) {}
  },

  recordWin: async (finalMoves, finalTime) => {
    const { difficulty, bestScores, leaderboard } = get();
    const { pairs } = DIFFICULTIES[difficulty];

    // Higher score = fewer moves and faster time
    const rawScore = Math.max(
      100,
      Math.round((pairs * 1000) / Math.max(1, finalMoves * 0.7 + finalTime * 0.3))
    );

    const prevBest = bestScores[difficulty];
    const isNewBest =
      !prevBest ||
      finalMoves < prevBest.moves ||
      (finalMoves === prevBest.moves && finalTime < prevBest.time);

    const updatedBestScores = isNewBest
      ? {
          ...bestScores,
          [difficulty]: { moves: finalMoves, time: finalTime, score: rawScore },
        }
      : bestScores;

    const entry = {
      id: `${Date.now()}`,
      difficulty,
      moves: finalMoves,
      time: finalTime,
      score: rawScore,
      date: new Date().toLocaleDateString(),
    };

    const updatedLeaderboard = [entry, ...leaderboard]
      .sort((a, b) => b.score - a.score)
      .slice(0, 30);

    set({
      bestScores: updatedBestScores,
      leaderboard: updatedLeaderboard,
      isNewBest,
    });

    try {
      await Promise.all([
        AsyncStorage.setItem(
          STORAGE_KEYS.BEST_SCORES,
          JSON.stringify(updatedBestScores)
        ),
        AsyncStorage.setItem(
          STORAGE_KEYS.LEADERBOARD,
          JSON.stringify(updatedLeaderboard)
        ),
      ]);
    } catch (_) {}
  },

  clearLeaderboard: async () => {
    const emptyBest = { '4x4': null, '6x6': null, '8x8': null };
    set({ leaderboard: [], bestScores: emptyBest });
    try {
      await Promise.all([
        AsyncStorage.removeItem(STORAGE_KEYS.LEADERBOARD),
        AsyncStorage.removeItem(STORAGE_KEYS.BEST_SCORES),
      ]);
    } catch (_) {}
  },
}));
