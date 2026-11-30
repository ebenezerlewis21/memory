import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  Modal,
  Pressable,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import { useGameStore, DIFFICULTIES } from './src/store/useGameStore';
import { DARK_GAME_THEME, THEMES } from './src/constants/themes';
import { MemoryCard } from './src/components/MemoryCard';
import {
  LeaderboardModal,
  formatTime,
} from './src/components/LeaderboardModal';
import { playSound, preloadSounds, unloadSounds } from './src/utils/feedback';
import { LaunchIntro } from './src/components/LaunchIntro';
import { MainMenu } from './src/components/MainMenu';
import GoogleAdMobBanner from './src/components/GoogleAdMobBanner';
import { showSponsorInterstitial } from './src/utils/sponsorAd';
import { MemoryMultiplayerScreen } from './src/components/MemoryMultiplayerScreen';
import { WinOverlay } from './src/components/WinOverlay';
import { StreakOverlay } from './src/components/StreakOverlay';
import { ProgressBar } from './src/components/ProgressBar';
import { MatchFlyer } from './src/components/MatchFlyer';
import { TurnGlow } from './src/components/TurnGlow';
import { registerPlayerName } from './src/utils/playerNameApi';
import { updateMemoryRank } from './src/utils/memoryRankApi';

const WIN_POINTS = 10;

function MemoryGameApp() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [leaderboardVisible, setLeaderboardVisible] = useState(false);
  const [showLaunchIntro, setShowLaunchIntro] = useState(true);
  const [screen, setScreen] = useState('menu');
  const [gameMode, setGameMode] = useState('solo');
  const [timeRemaining, setTimeRemaining] = useState(60);
  const [timedExpired, setTimedExpired] = useState(false);
  const [isRestarting, setIsRestarting] = useState(false);
  const restartInProgress = useRef(false);
  const [cpuWon, setCpuWon] = useState(false);
  const outcomeProgress = useRef(new Animated.Value(0)).current;
  const lastPlayedOutcome = useRef(null);
  const [isCpuTurn, setIsCpuTurn] = useState(false);
  const [cpuTurnPending, setCpuTurnPending] = useState(false);
  const [cpuDifficulty, setCpuDifficulty] = useState('medium');
  const [activeCpu, setActiveCpu] = useState(1);
  const [localPlayers, setLocalPlayers] = useState([]);
  const [activeLocalPlayer, setActiveLocalPlayer] = useState(0);
  const [localScores, setLocalScores] = useState([]);
  const [cpuPoints, setCpuPoints] = useState([0, 0, 0, 0]);
  const cpuPointsRef = useRef([0, 0, 0, 0]);
  const streakRef = useRef({ owner: null, count: 0 });
  const [streak, setStreak] = useState(null);
  const [flight, setFlight] = useState(null);
  const boardLayoutRef = useRef(null);
  const statsLayoutRef = useRef(null);
  const cardLayoutsRef = useRef([]);
  const [playerName, setPlayerName] = useState('');
  const [nameDraft, setNameDraft] = useState('');
  const [nameError, setNameError] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  const [showNameModal, setShowNameModal] = useState(false);
  const [nameFailed, setNameFailed] = useState(false);
  const [multiplayerConfig, setMultiplayerConfig] = useState(null);
  const [hoveredControl, setHoveredControl] = useState(null);
  const [gameplayDarkMode, setGameplayDarkMode] = useState(false);
  const [onlineLevel, setOnlineLevel] = useState(1);
  const [powerPeekIndex, setPowerPeekIndex] = useState(null);
  const powerPeekTimeout = useRef(null);

  const {
    themeMode,
    soundEnabled,
    hapticsEnabled,
    difficulty,
    cards,
    flippedIndices,
    matchedIndices,
    moves,
    elapsedSeconds,
    gameWon,
    isNewBest,
    isChecking,
    bestScores,
    soloLevel,
    timedLevel,
    cpuLevel,
    powerUpCharges,
    powerUpUsed,
    usePowerUp,
    grantPowerUp,
    hydrateStorage,
    toggleTheme,
    toggleSound,
    toggleHaptics,
    setDifficulty,
    setSoloLevelEnabled,
    setTimedLevelEnabled,
    setCpuLevelEnabled,
    setPointsMode,
    declareWin,
    guestRankClaim,
    offerGuestRank,
    clearGuestRankClaim,
    checkCpuLevel,
    restartGame,
    tickTimer,
    flipCard,
  } = useGameStore();

  const theme = (screen === 'game' || screen === 'multiplayer') && gameplayDarkMode
    ? DARK_GAME_THEME
    : THEMES[themeMode];
  const gridSize = DIFFICULTIES[difficulty].gridSize;
  const currentBest = bestScores[difficulty];
  const timedTimeLimit = Math.max(15, 60 - (timedLevel - 1) * 5);
  const baseSoloMoveLimit = soloLevel <= 1
    ? 18
    : soloLevel === 2
      ? 17
      : soloLevel <= 4
        ? 15
        : soloLevel <= 6
          ? 12
          : 11;
  const gridMoveBonus = difficulty === '6x6' ? 6 : difficulty === '8x8' ? 12 : 0;
  const cpuCount = { '4x4': 1, '6x6': 2, '8x8': 3 }[difficulty] || 1;
  const scoreCards = gameMode === 'local' && localPlayers.length > 0
    ? localPlayers.map((name, index) => ({
        name,
        score: localScores[index] ?? 0,
        isActive: activeLocalPlayer === index,
      }))
    : gameMode === 'cpu'
      ? [
          { name: 'You', score: cpuPoints[0], isActive: !isCpuTurn },
          ...Array.from({ length: cpuCount }, (_, i) => ({
            name: cpuCount > 1 ? `CPU ${i + 1}` : 'CPU',
            score: cpuPoints[i + 1],
            isActive: isCpuTurn && activeCpu === i + 1,
          })),
        ]
      : null;
  const soloMoveLimit = baseSoloMoveLimit + gridMoveBonus;
  const displayedMoves = gameMode === 'solo'
    ? Math.max(0, soloMoveLimit - moves)
    : moves;
  const soloFailed = gameMode === 'solo' && moves >= soloMoveLimit && !gameWon;
  const timedFailed = timedExpired && !gameWon;
  const gameOutcome = gameWon
    ? gameMode === 'cpu' && cpuWon ? 'lose' : 'win'
    : soloFailed || timedFailed ? 'lose' : null;

  useEffect(() => {
    outcomeProgress.setValue(0);
    if (!gameOutcome) return undefined;

    const animation = Animated.spring(outcomeProgress, {
      toValue: 1,
      damping: 11,
      stiffness: 180,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [gameOutcome, outcomeProgress]);

  useEffect(() => {
    if (!gameOutcome) {
      lastPlayedOutcome.current = null;
      Speech.stop().catch(() => {});
      return;
    }
    if (gameOutcome !== 'lose' || lastPlayedOutcome.current === 'lose') return;

    lastPlayedOutcome.current = 'lose';
    if (!soundEnabled) return;
    playSound('lose', soundEnabled);
  }, [gameOutcome, soundEnabled]);

  const outcomeAnimatedStyle = {
    opacity: outcomeProgress,
    transform: [
      {
        translateY: outcomeProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [24, 0],
        }),
      },
      {
        translateX: gameOutcome === 'lose'
          ? outcomeProgress.interpolate({
              inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1],
              outputRange: [0, -9, 8, -6, 3, 0],
            })
          : 0,
      },
      {
        scale: outcomeProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [0.82, 1],
        }),
      },
    ],
  };

  useEffect(() => {
    hydrateStorage();
    AsyncStorage.getItem('@memory_online_level_v1').then((storedLevel) => {
      const parsedLevel = Number.parseInt(storedLevel || '1', 10);
      setOnlineLevel(Number.isInteger(parsedLevel) ? Math.max(1, parsedLevel) : 1);
    }).catch(() => {});
    AsyncStorage.getItem('@memory_player_name_v1').then((storedName) => {
      const trimmedName = storedName?.trim();
      if (trimmedName) {
        setPlayerName(trimmedName);
        setNameDraft(trimmedName);
      } else {
        setShowNameModal(true);
      }
    }).catch(() => {
      setShowNameModal(true);
    });
    preloadSounds();
    return () => {
      unloadSounds();
    };
  }, []);

  useEffect(() => {
    if (
      gameMode !== 'cpu' ||
      screen !== 'game' ||
      !cpuTurnPending ||
      isChecking ||
      flippedIndices.length !== 0
    ) return;

    setCpuTurnPending(false);
    setIsCpuTurn(true);

    const getCpuPair = () => {
      const state = useGameStore.getState();
      const available = state.cards
        .map((card, index) => ({ card, index }))
        .filter(({ index }) => !state.matchedIndices.includes(index));

      if (available.length < 2) return null;

      const matchChance =
        cpuDifficulty === 'hard' ? 0.70 :
        cpuDifficulty === 'medium' ? 0.40 : 0.10;

      if (Math.random() < matchChance) {
        const pairGroups = new Map();
        available.forEach((entry) => {
          const group = pairGroups.get(entry.card.pairId) ?? [];
          group.push(entry);
          pairGroups.set(entry.card.pairId, group);
        });

        for (const group of pairGroups.values()) {
          if (group.length >= 2) return [group[0].index, group[1].index];
        }
      }

      for (let i = available.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [available[i], available[j]] = [available[j], available[i]];
      }

      return [available[0].index, available[1].index];
    };

    const delay = cpuDifficulty === 'hard' ? 430 : cpuDifficulty === 'medium' ? 650 : 950;

    const runCpuOpponent = (opponentNumber) => {
      if (useGameStore.getState().gameWon) {
        setIsCpuTurn(false);
        setCpuTurnPending(false);
        return;
      }

      setActiveCpu(opponentNumber);
      const pair = getCpuPair();
      if (!pair) {
        setIsCpuTurn(false);
        setCpuTurnPending(false);
        return;
      }

      setTimeout(() => {
        flipCard(pair[0]);
      }, delay);

      setTimeout(() => {
        const result = flipCard(pair[1]);

        if (result === 'match' || result === 'clear') {
          bumpStreak(`cpu${opponentNumber}`);
          launchFlyer(opponentNumber);
          const points = addCpuPoint(opponentNumber);
          if (points >= WIN_POINTS) {
            setCpuWon(true);
            declareWin();
            setIsCpuTurn(false);
            setCpuTurnPending(false);
            return;
          }

          if (result === 'clear') {
            setIsCpuTurn(false);
            setCpuTurnPending(false);
            setActiveCpu(1);
            handleBoardCleared();
            return;
          }

          setTimeout(() => runCpuOpponent(opponentNumber), 700);
          return;
        }

        if (result === 'mismatch') {
          resetStreak();
          setTimeout(() => {
            if (opponentNumber < cpuCount) {
              runCpuOpponent(opponentNumber + 1);
            } else {
              setIsCpuTurn(false);
              setCpuTurnPending(false);
              setActiveCpu(1);
            }
          }, 750);
        }
      }, delay * 2);
    };

    runCpuOpponent(1);
  }, [gameMode, screen, cpuTurnPending, isChecking, flippedIndices, matchedIndices, cards, gameWon, cpuDifficulty, difficulty]);

  useEffect(() => {
    const interval = setInterval(() => {
      tickTimer();
      if (gameMode === 'timed' && screen === 'game' && !timedExpired && !gameWon) {
        setTimeRemaining((current) => {
          const next = Math.max(0, current - 1);
          if (next === 0) setTimedExpired(true);
          return next;
        });
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [gameMode, screen, timedExpired, gameWon]);

  // Responsive card sizing for 4x4, 6x6, and 8x8 grids
  const maxBoardWidth = Math.min(width - 24, 460);
  const maxBoardHeight = height * 0.56;
  const boardDimension = Math.min(maxBoardWidth, maxBoardHeight);
  const cardSize = Math.floor(boardDimension / gridSize) - 6;

  const resetCpuPoints = () => {
    cpuPointsRef.current = [0, 0, 0, 0];
    setCpuPoints([0, 0, 0, 0]);
  };

  const bumpStreak = (owner) => {
    const current = streakRef.current;
    const count = current.owner === owner ? current.count + 1 : 1;
    streakRef.current = { owner, count };
    if (count >= 2) setStreak({ id: `${Date.now()}`, count });
  };

  const resetStreak = () => {
    streakRef.current = { owner: null, count: 0 };
  };

  const launchFlyer = (playerIndex) => {
    const board = boardLayoutRef.current;
    const stats = statsLayoutRef.current;
    const card = cardLayoutsRef.current[playerIndex];
    if (!board || !stats || !card) return;
    setFlight({
      id: `${Date.now()}`,
      from: { x: board.x + board.width / 2, y: board.y + board.height / 2 },
      to: { x: stats.x + card.x + card.width / 2, y: stats.y + card.y + card.height * 0.75 },
    });
  };

  const addCpuPoint = (index) => {
    const next = [...cpuPointsRef.current];
    next[index] += 1;
    cpuPointsRef.current = next;
    setCpuPoints(next);
    return next[index];
  };

  const finishPointsGame = (playerWon) => {
    declareWin();
    if (playerWon) {
      playSound('win', soundEnabled);
      if (gameMode === 'cpu') checkCpuLevel();
    }
  };

  // Board cleared with nobody at the target: show a sponsor ad, then reshuffle and keep the points.
  const handleBoardCleared = () => {
    if (restartInProgress.current) return;
    restartInProgress.current = true;
    setIsRestarting(true);

    showSponsorInterstitial(() => {
      resetBoardKeepPoints();
      restartInProgress.current = false;
      setIsRestarting(false);
    });
  };

  const resetBoardKeepPoints = () => {
    restartGame();
    setPowerPeekIndex(null);
    setIsCpuTurn(false);
    setCpuTurnPending(false);
    setActiveCpu(1);
  };

  const selectGameMode = (mode, boardDifficulty, boardCategory, selectedCpuDifficulty = 'medium', playerNames = []) => {
    if (mode === 'online') {
      setGameMode(mode);
      setGameplayDarkMode(false);
      setMultiplayerConfig({ boardGrid: boardDifficulty, boardCategory: 'playingCards' });
      setScreen('multiplayer');
      return;
    }

    setDifficulty(boardDifficulty, boardCategory);
    setSoloLevelEnabled(mode === 'solo');
    setTimedLevelEnabled(mode === 'timed');
    setCpuLevelEnabled(mode === 'cpu');
    setGameMode(mode);
    setTimedExpired(false);
    setCpuWon(false);
    setTimeRemaining(timedTimeLimit);
    setIsCpuTurn(false);
    setCpuTurnPending(false);
    setActiveLocalPlayer(0);
    setGameplayDarkMode(false);
    setLocalPlayers(mode === 'local' ? playerNames : []);
    setLocalScores(mode === 'local' ? playerNames.map(() => 0) : []);
    resetCpuPoints();
    resetStreak();
    setPointsMode(mode === 'local' || mode === 'cpu');
    restartGame();
    setPowerPeekIndex(null);
    setScreen('game');
  };

  const openMenu = () => {
    setScreen('menu');
    setMultiplayerConfig(null);
    setTimedExpired(false);
    setCpuWon(false);
    setIsCpuTurn(false);
    setCpuTurnPending(false);
    setActiveCpu(1);
    setGameplayDarkMode(false);
  };

  const activatePowerUp = () => {
    if (powerUpUsed || powerUpCharges < 1 || powerPeekIndex !== null) return;
    const available = cards
      .map((card, index) => ({ card, index }))
      .filter(({ index }) => !matchedIndices.includes(index) && !flippedIndices.includes(index));
    if (!available.length) return;

    if (!usePowerUp()) return;
    const choice = available[Math.floor(Math.random() * available.length)].index;
    setPowerPeekIndex(choice);
    if (powerPeekTimeout.current) clearTimeout(powerPeekTimeout.current);
    powerPeekTimeout.current = setTimeout(() => setPowerPeekIndex(null), 1200);
  };

  useEffect(() => () => {
    if (powerPeekTimeout.current) clearTimeout(powerPeekTimeout.current);
  }, []);

  const handleCardPress = (index) => {
    if (timedExpired || isCpuTurn) return;

    const result = flipCard(index);

    if (result === 'win') {
      playSound('win', soundEnabled);
    }

    if (result === 'match' || result === 'clear') {
      let reachedTarget = false;
      if (gameMode === 'local') {
        bumpStreak(`local${activeLocalPlayer}`);
        launchFlyer(activeLocalPlayer);
        const nextScore = (localScores[activeLocalPlayer] ?? 0) + 1;
        reachedTarget = nextScore >= WIN_POINTS;
        setLocalScores((current) => {
          const next = [...current];
          next[activeLocalPlayer] = nextScore;
          return next;
        });
      } else if (gameMode === 'cpu') {
        bumpStreak('player');
        launchFlyer(0);
        reachedTarget = addCpuPoint(0) >= WIN_POINTS;
        setCpuTurnPending(false);
      }

      if (reachedTarget) {
        finishPointsGame(true);
      } else if (result === 'clear') {
        handleBoardCleared();
      }
    }

    if (result === 'mismatch') resetStreak();

    if (gameMode === 'local' && result === 'mismatch') {
      setTimeout(() => {
        setActiveLocalPlayer((current) => (current + 1) % localPlayers.length);
      }, 750);
    }

    if (gameMode === 'cpu' && result === 'mismatch') {
      setTimeout(() => {
        setCpuTurnPending(true);
      }, 750);
    }
  };

  const restartGameNow = () => {
    restartGame();
    setPowerPeekIndex(null);
    setTimedExpired(false);
    setCpuWon(false);
    setIsCpuTurn(false);
    setCpuTurnPending(false);
    resetCpuPoints();
    setLocalScores(localPlayers.map(() => 0));
    setActiveLocalPlayer(0);
    if (gameMode === 'timed') setTimeRemaining(timedTimeLimit);
  };

  const restartSelectedGame = () => {
    if (restartInProgress.current) return;
    restartInProgress.current = true;
    setIsRestarting(true);

    showSponsorInterstitial(() => {
      restartGameNow();
      restartInProgress.current = false;
      setIsRestarting(false);
    });
  };

  const increaseOnlineLevel = async () => {
    grantPowerUp();
    setOnlineLevel((currentLevel) => {
      const nextLevel = currentLevel + 1;
      AsyncStorage.setItem('@memory_online_level_v1', String(nextLevel)).catch(() => {});

      const name = playerName?.trim();
      if (name) {
        updateMemoryRank(name, 'online', nextLevel).catch(() => {});
      } else {
        offerGuestRank('online', nextLevel);
      }
      return nextLevel;
    });
  };

  useEffect(() => {
    if (guestRankClaim && !playerName && !showNameModal && screen !== 'multiplayer') {
      setNameError('');
      setNameFailed(false);
      setShowNameModal(true);
    }
  }, [guestRankClaim, playerName, showNameModal, screen]);

  const continueAsGuest = () => {
    clearGuestRankClaim();
    setNameFailed(false);
    setNameError('');
    setShowNameModal(false);
  };

  const submitPlayerName = async () => {
    const trimmedName = nameDraft.trim();
    if (!trimmedName || isSavingName) return;

    setIsSavingName(true);
    setNameError('');
    setNameFailed(false);
    try {
      await registerPlayerName(trimmedName);
      await AsyncStorage.setItem('@memory_player_name_v1', trimmedName).catch(() => {});
      setPlayerName(trimmedName);
      setNameDraft(trimmedName);
      setShowNameModal(false);
      if (guestRankClaim) {
        updateMemoryRank(trimmedName, guestRankClaim.boardGrid, guestRankClaim.level).catch(() => {});
        clearGuestRankClaim();
      }
    } catch (error) {
      const duplicate = error.code === 'DUPLICATE_NAME';
      setNameFailed(!duplicate);
      setNameError(duplicate
        ? 'Name already exists'
        : error.message || 'Could not save your name. Check your connection and try again.');
    } finally {
      setIsSavingName(false);
    }
  };

  const topLocalScore = Math.max(0, ...localScores);
  const localWinners = localPlayers.filter((_, index) => (localScores[index] ?? 0) === topLocalScore);
  const winOverlayTie = gameMode === 'local' && localWinners.length > 1;
  const winOverlayName = gameMode === 'local'
    ? localWinners.join(' & ')
    : playerName || 'You';

  const quickToggles = (
    <View style={[styles.iconActions, width < 390 && styles.iconActionsCompact]}>
      <TouchableOpacity
        onPress={toggleSound}
        onHoverIn={() => setHoveredControl('sound')}
        onHoverOut={() => setHoveredControl(null)}
        style={[styles.iconBtn, width < 390 && styles.iconBtnCompact, { backgroundColor: theme.surface, transform: [{ scale: hoveredControl === 'sound' ? 1.12 : 1 }] }]}
      >
        <Text style={styles.iconText}>{soundEnabled ? '🔊' : '🔇'}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={toggleHaptics}
        onHoverIn={() => setHoveredControl('haptics')}
        onHoverOut={() => setHoveredControl(null)}
        style={[styles.iconBtn, width < 390 && styles.iconBtnCompact, { backgroundColor: theme.surface, transform: [{ scale: hoveredControl === 'haptics' ? 1.12 : 1 }] }]}
      >
        <Text style={styles.iconText}>{hapticsEnabled ? '📳' : '📴'}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => setGameplayDarkMode((current) => !current)}
        onHoverIn={() => setHoveredControl('theme')}
        onHoverOut={() => setHoveredControl(null)}
        style={[styles.iconBtn, width < 390 && styles.iconBtnCompact, { backgroundColor: theme.surface, transform: [{ scale: hoveredControl === 'theme' ? 1.12 : 1 }] }]}
      >
        <Text style={styles.iconText}>
          {gameplayDarkMode ? '🌗' : '☀️'}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => setLeaderboardVisible(true)}
        onHoverIn={() => setHoveredControl('leaderboard')}
        onHoverOut={() => setHoveredControl(null)}
        style={[styles.iconBtn, width < 390 && styles.iconBtnCompact, { backgroundColor: theme.surface, transform: [{ scale: hoveredControl === 'leaderboard' ? 1.12 : 1 }] }]}
      >
        <Text style={styles.iconText}>🏆</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={[
        styles.container,
        {
          backgroundColor: theme.background,
          paddingTop: Math.max(10, insets.top + 6),
        },
      ]}
    >
      <StatusBar style={(screen === 'game' || screen === 'multiplayer') && gameplayDarkMode ? 'light' : 'dark'} />

      {screen === 'menu' && !showLaunchIntro ? (
        <MainMenu theme={theme} onSelectMode={selectGameMode} soloLevel={soloLevel} timedLevel={timedLevel} cpuLevel={cpuLevel} onlineLevel={onlineLevel} playerName={playerName} />
      ) : screen === 'multiplayer' && multiplayerConfig ? (
        <>
        <MemoryMultiplayerScreen
          headerRight={quickToggles}
          soundEnabled={soundEnabled}
          theme={theme}
          boardGrid={multiplayerConfig.boardGrid}
          boardCategory={multiplayerConfig.boardCategory}
          playerName={playerName}
          onExit={openMenu}
          onWin={increaseOnlineLevel}
          powerUpCharges={powerUpCharges}
          onUsePowerUp={() => {
            const used = usePowerUp();
            if (used) useGameStore.setState({ powerUpUsed: false });
            return used;
          }}
        />
        <LeaderboardModal
          visible={leaderboardVisible}
          onClose={() => setLeaderboardVisible(false)}
          theme={theme}
          gameMode="online"
          boardGrid={multiplayerConfig.boardGrid}
        />
        </>
      ) : screen === 'game' ? (
        <>
      {/* Top Bar: Title & Quick Toggles */}
      <View style={[styles.topBar, width < 390 && styles.topBarCompact]}>
        <TouchableOpacity
          onPress={openMenu}
          onHoverIn={() => setHoveredControl('back')}
          onHoverOut={() => setHoveredControl(null)}
          style={[styles.backButton, { backgroundColor: theme.surface, transform: [{ scale: hoveredControl === 'back' ? 1.08 : 1 }] }]}
        >
          <Text style={[styles.backIcon, { color: theme.text }]}>‹</Text>
        </TouchableOpacity>
        {quickToggles}
      </View>

      {/* Stats Strip: Moves, Timer, Best Score */}
      <View style={styles.gameContent}>
      <View style={styles.statsRow} onLayout={(event) => { statsLayoutRef.current = event.nativeEvent.layout; }}>
        {scoreCards ? scoreCards.map(({ name, score, isActive }, index) => {
          return (
            <View
              key={`${name}-${index}`}
              onLayout={(event) => { cardLayoutsRef.current[index] = event.nativeEvent.layout; }}
              style={[
                styles.statCard,
                {
                  backgroundColor: theme.background,
                  borderColor: theme.border,
                },
              ]}
            >
              {isActive && <TurnGlow />}
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.statLabel, { color: isActive ? theme.text : theme.textSecondary }]}
              >
                {name}
              </Text>
              <ProgressBar
                progress={Math.min(score / WIN_POINTS, 1)}
                color="#22c55e"
                trackColor="rgba(128,128,128,0.35)"
                startLabel={String(score)}
                endLabel={String(WIN_POINTS)}
                labelColor={isActive ? theme.text : theme.textSecondary}
                delay={600}
              />
            </View>
          );
        }) : (
        <>
        <View
          style={[
            styles.statCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
            {gameMode === 'solo' ? 'MOVES LEFT' : 'MOVES'}
          </Text>
          <Text style={[styles.statValue, { color: theme.text }]}>{displayedMoves}</Text>
          {gameMode === 'solo' && (
            <View style={styles.movesBar}>
              <ProgressBar
                progress={soloMoveLimit > 0 ? Math.min(displayedMoves / soloMoveLimit, 1) : 0}
                color={displayedMoves / soloMoveLimit <= 0.25 ? '#ef4444' : '#22c55e'}
                trackColor="rgba(128,128,128,0.35)"
                startLabel="0"
                endLabel={String(displayedMoves)}
                labelColor={theme.textSecondary}
              />
            </View>
          )}
        </View>

        {gameMode !== 'solo' && (
        <>
        <View
          style={[
            styles.statCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
            TIME
          </Text>
          <Text style={[styles.statValue, { color: theme.text }]}>
            {gameMode === 'timed'
              ? formatTime(timeRemaining)
              : formatTime(elapsedSeconds)}
          </Text>
        </View>

        <View
          style={[
            styles.statCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
            {gameMode === 'solo' || gameMode === 'timed' || gameMode === 'cpu' ? 'LEVEL' : 'BEST'}
          </Text>
          <Text style={[styles.statValue, { color: theme.accent }]}>
            {gameMode === 'solo' ? soloLevel : gameMode === 'timed' ? timedLevel : gameMode === 'cpu' ? cpuLevel : (currentBest ? `${currentBest.moves}m` : '--')}
          </Text>
        </View>
        </>
        )}
        </>
        )}
      </View>

      {/* Game Board */}
      <View
        onLayout={(event) => { boardLayoutRef.current = event.nativeEvent.layout; }}
        style={[
          styles.board,
          {
            width: (cardSize + 6) * gridSize,
          },
        ]}
      >
        {cards.map((card, index) => (
          <MemoryCard
            key={card.uid}
            symbol={card.symbol}
            source={card.source}
            size={cardSize}
            theme={theme}
            isFlipped={flippedIndices.includes(index) || powerPeekIndex === index}
            isMatched={matchedIndices.includes(index)}
            onPress={() => handleCardPress(index)}
          />
        ))}
        {gameMode !== 'online' && gameMode !== 'solo' && gameMode !== 'timed' && (
          <StreakOverlay streak={streak} soundEnabled={soundEnabled} />
        )}
      </View>
      <MatchFlyer flight={flight} />
      </View>

      {/* Win Banner */}
      <WinOverlay
        visible={gameOutcome === 'win'}
        name={winOverlayName}
        label={gameMode === 'local' ? (winOverlayTie ? 'It\'s a tie!' : 'wins the match!') : 'You win!'}
        detail={`Completed in ${moves} moves (${formatTime(elapsedSeconds)})`}
        theme={theme}
        buttons={[
          { text: isRestarting ? 'Loading sponsor ad...' : 'Play Again', onPress: restartSelectedGame },
          { text: 'Back to Menu', onPress: openMenu, secondary: true },
        ]}
        onRequestClose={openMenu}
      />

      <WinOverlay
        visible={gameOutcome === 'lose'}
        icon="😢"
        confetti={false}
        name="YOU LOSE!"
        label={cpuWon ? `The CPU reached ${WIN_POINTS} points` : timedFailed ? "Time's up" : 'Moves exhausted'}
        labelColor="#f87171"
        detail={`${moves} moves (${formatTime(elapsedSeconds)})`}
        theme={theme}
        buttons={[
          { text: isRestarting ? 'Loading sponsor ad...' : 'Try Again', onPress: restartSelectedGame },
          { text: 'Back to Menu', onPress: openMenu, secondary: true },
        ]}
        onRequestClose={openMenu}
      />

      <View style={styles.gameFooter}>
        <TouchableOpacity
          disabled={powerUpUsed || powerUpCharges < 1 || powerPeekIndex !== null}
          onPress={activatePowerUp}
          style={[styles.powerUpButton, {
            opacity: powerUpUsed || powerUpCharges < 1 ? 0.45 : 1,
            transform: [{ scale: powerPeekIndex !== null ? 1.08 : 1 }],
          }]}
        >
          <Text style={styles.powerUpIcon}>👁️</Text>
          <Text style={styles.powerUpText}>
            {powerUpUsed ? 'Used this game' : powerUpCharges > 0 ? `Peek ×${powerUpCharges}` : 'No power-up'}
          </Text>
        </TouchableOpacity>

        {gameMode !== 'local' && (
        <TouchableOpacity
          disabled={isRestarting}
          onHoverIn={() => setHoveredControl('restart')}
          onHoverOut={() => setHoveredControl(null)}
          style={[styles.restartBtn, { backgroundColor: theme.primary, opacity: isRestarting ? 0.65 : 1, transform: [{ scale: hoveredControl === 'restart' ? 1.06 : 1 }] }]}
          onPress={restartSelectedGame}
        >
          <Text style={[styles.restartText, { color: theme.primaryText }]}>
            {isRestarting ? 'Loading sponsor ad...' : 'Restart Game'}
          </Text>
        </TouchableOpacity>
        )}
        <GoogleAdMobBanner />
      </View>

      <LeaderboardModal
        visible={leaderboardVisible}
        onClose={() => setLeaderboardVisible(false)}
        theme={theme}
        gameMode={gameMode}
        boardGrid={difficulty}
      />
        </>
      ) : null}

      <Modal
        visible={showNameModal}
        transparent
        animationType="fade"
        onRequestClose={() => {}}
      >
        <View style={[styles.nameModalBackdrop, { backgroundColor: theme.modalOverlay }]}
        >
          <View style={[styles.nameModalCard, { backgroundColor: theme.modalCard, borderColor: theme.modalCardBorder }]}
          >
            <Text style={[styles.nameModalTitle, { color: theme.modalText }]}>
              {guestRankClaim ? 'You made the top 10!' : 'Welcome, Player'}
            </Text>
            <Text style={[styles.nameModalSubtitle, { color: theme.modalText }]}>
              {guestRankClaim ? 'Enter your name to claim your rank' : 'Enter your name to begin'}
            </Text>
            <TextInput
              value={nameDraft}
              onChangeText={(value) => {
                setNameDraft(value);
                setNameError('');
              }}
              maxLength={18}
              autoCapitalize="words"
              placeholder="Your name"
              placeholderTextColor={theme.textSecondary}
              style={[styles.nameModalInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
            />
            {nameError ? (
              <Text style={[styles.nameModalError, { color: theme.danger }]}>{nameError}</Text>
            ) : null}
            <TouchableOpacity
              disabled={!nameDraft.trim() || isSavingName}
              onHoverIn={() => setHoveredControl('continue')}
              onHoverOut={() => setHoveredControl(null)}
              style={[styles.nameModalButton, {
                backgroundColor: nameDraft.trim() && !isSavingName ? theme.modalButton : theme.modalCardBorder,
                borderColor: theme.modalCardBorder,
                opacity: nameDraft.trim() && !isSavingName ? 1 : 0.55,
                transform: [{ scale: hoveredControl === 'continue' ? 1.05 : 1 }],
              }]}
              onPress={submitPlayerName}
            >
              <Text style={[styles.nameModalButtonText, { color: theme.modalText }]}>
                {isSavingName ? 'Checking...' : nameFailed ? 'Try Again' : 'Continue'}
              </Text>
            </TouchableOpacity>
            {(nameFailed || guestRankClaim) && (
              <TouchableOpacity
                disabled={isSavingName}
                style={[styles.nameModalButton, { backgroundColor: 'transparent', borderColor: theme.modalCardBorder }]}
                onPress={continueAsGuest}
              >
                <Text style={[styles.nameModalButtonText, { color: theme.modalText }]}>
                  {guestRankClaim ? 'Not now' : 'Continue as Guest'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>

      {showLaunchIntro && (
        <LaunchIntro onFinish={() => setShowLaunchIntro(false)} />
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MemoryGameApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  nameModalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  nameModalCard: {
    width: '100%',
    maxWidth: 420,
    borderWidth: 4,
    borderRadius: 18,
    padding: 20,
    shadowColor: '#38241d',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 12,
  },
  nameModalTitle: {
    fontSize: 22,
    fontWeight: '900',
  },
  nameModalSubtitle: {
    marginTop: 6,
    fontSize: 13,
  },
  nameModalInput: {
    height: 48,
    borderWidth: 1,
    borderRadius: 8,
    marginTop: 16,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  nameModalButton: {
    height: 48,
    borderRadius: 12,
    borderWidth: 4,
    marginTop: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameModalButtonText: {
    fontSize: 15,
    fontWeight: '900',
  },
  nameModalError: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: '700',
  },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  gameContent: {
    width: '100%',
    maxWidth: 460,
    alignItems: 'center',
    gap: 15,
  },
  gameFooter: {
    width: '100%',
    maxWidth: 460,
    alignItems: 'stretch',
    gap: 5,
    marginTop: 'auto',
  },
  topBar: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topBarCompact: {
    alignItems: 'flex-start',
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontSize: 30,
    lineHeight: 32,
  },
  iconActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconActionsCompact: {
    gap: 4,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnCompact: {
    width: 32,
    height: 32,
    borderRadius: 8,
  },
  iconText: {
    fontSize: 16,
  },
  difficultyBar: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    width: '100%',
    maxWidth: 460,
  },
  diffBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 9,
    alignItems: 'center',
  },
  diffText: {
    fontWeight: '700',
    fontSize: 14,
  },
  statsRow: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 460,
    gap: 10,
  },
  statCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 2,
    paddingVertical: 8,
    shadowColor: '#38241d',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  movesBar: {
    alignSelf: 'stretch',
    paddingHorizontal: 8,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
  },
  cpuTurnBanner: {
    width: '100%',
    maxWidth: 460,
    minHeight: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  localPlayersRow: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    gap: 6,
  },
  localPlayerCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  localPlayerName: {
    width: '100%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '800',
  },
  localPlayerScore: {
    marginTop: 2,
    fontSize: 17,
    fontWeight: '900',
  },
  cpuTurnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  board: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
  },
  winBanner: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 14,
    alignItems: 'center',
  },
  winTitle: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 16,
  },
  outcomeIcon: {
    fontSize: 34,
    marginBottom: 4,
  },
  winSub: {
    color: '#ffffff',
    fontSize: 13,
    marginTop: 2,
  },
  powerUpButton: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginBottom: 6,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#38241d',
    backgroundColor: '#f59e0b',
  },
  powerUpIcon: {
    fontSize: 20,
  },
  powerUpText: {
    color: '#38241d',
    fontSize: 12,
    fontWeight: '900',
  },
  restartBtn: {
    alignSelf: 'center',
    paddingVertical: 13,
    paddingHorizontal: 36,
    borderRadius: 12,
    borderWidth: 4,
    borderColor: '#38241d',
    shadowColor: '#38241d',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.38,
    shadowRadius: 8,
    elevation: 8,
  },
  restartText: {
    fontWeight: '700',
    fontSize: 15,
  },
});
