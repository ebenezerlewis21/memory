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
import { registerPlayerName } from './src/utils/playerNameApi';
import { updateMemoryRank } from './src/utils/memoryRankApi';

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
  const [playerName, setPlayerName] = useState('');
  const [nameDraft, setNameDraft] = useState('');
  const [nameError, setNameError] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  const [showNameModal, setShowNameModal] = useState(false);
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
    hydrateStorage,
    toggleTheme,
    toggleSound,
    toggleHaptics,
    setDifficulty,
    setSoloLevelEnabled,
    setTimedLevelEnabled,
    setCpuLevelEnabled,
    checkCpuLevel,
    restartGame,
    tickTimer,
    flipCard,
  } = useGameStore();

  const theme = screen === 'game' && gameplayDarkMode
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
    try {
      Speech.speak('You lose', {
        language: 'en-US',
        pitch: 0.9,
        rate: 0.9,
      });
    } catch (_) {}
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
        if (result === 'win') setCpuWon(true);

        if (result === 'match' || result === 'win') {
          setTimeout(() => runCpuOpponent(opponentNumber), 700);
          return;
        }

        if (result === 'mismatch') {
          setTimeout(() => {
            if (difficulty === '8x8' && opponentNumber === 1) {
              runCpuOpponent(2);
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

    if (gameMode === 'cpu' && result === 'win') {
      checkCpuLevel();
    }

    if (gameMode === 'local' && result === 'match') {
      setLocalScores((current) => {
        const next = [...current];
        next[activeLocalPlayer] = (next[activeLocalPlayer] ?? 0) + 1;
        return next;
      });
    }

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

    if (gameMode === 'cpu' && result === 'match') {
      setCpuTurnPending(false);
    }
  };

  const restartGameNow = () => {
    restartGame();
    setPowerPeekIndex(null);
    setTimedExpired(false);
    setCpuWon(false);
    setIsCpuTurn(false);
    setCpuTurnPending(false);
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
    setOnlineLevel((currentLevel) => {
      const nextLevel = currentLevel + 1;
      AsyncStorage.setItem('@memory_online_level_v1', String(nextLevel)).catch(() => {});

      const name = playerName?.trim() || 'Player';
      updateMemoryRank(name, 'online', nextLevel).catch(() => {});
      return nextLevel;
    });
  };

  const submitPlayerName = async () => {
    const trimmedName = nameDraft.trim();
    if (!trimmedName || isSavingName) return;

    setIsSavingName(true);
    setNameError('');
    try {
      await registerPlayerName(trimmedName);
      await AsyncStorage.setItem('@memory_player_name_v1', trimmedName).catch(() => {});
      setPlayerName(trimmedName);
      setNameDraft(trimmedName);
      setShowNameModal(false);
    } catch (error) {
      setNameError(error.code === 'DUPLICATE_NAME'
        ? 'Name already exists'
        : error.message || 'Could not save your name. Check your connection and try again.');
    } finally {
      setIsSavingName(false);
    }
  };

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
      <StatusBar style={screen === 'game' && gameplayDarkMode ? 'light' : 'dark'} />

      {screen === 'menu' && !showLaunchIntro ? (
        <MainMenu theme={theme} onSelectMode={selectGameMode} soloLevel={soloLevel} timedLevel={timedLevel} cpuLevel={cpuLevel} onlineLevel={onlineLevel} playerName={playerName} />
      ) : screen === 'multiplayer' && multiplayerConfig ? (
        <MemoryMultiplayerScreen
          theme={theme}
          boardGrid={multiplayerConfig.boardGrid}
          boardCategory={multiplayerConfig.boardCategory}
          playerName={playerName}
          onExit={openMenu}
          onWin={increaseOnlineLevel}
        />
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
      </View>

      {/* Stats Strip: Moves, Timer, Best Score */}
      <View style={styles.gameContent}>
      <View style={styles.statsRow}>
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
        </View>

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
      </View>

      {gameMode === 'local' && localPlayers.length > 0 && (
        <View style={styles.localPlayersRow}>
          {localPlayers.map((name, index) => (
            <View
              key={`${name}-${index}`}
              style={[
                styles.localPlayerCard,
                {
                  backgroundColor: activeLocalPlayer === index ? theme.primary : theme.surface,
                  borderColor: activeLocalPlayer === index ? theme.primary : theme.border,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.localPlayerName, { color: activeLocalPlayer === index ? theme.primaryText : theme.text }]}
              >
                {name}
              </Text>
              <Text style={[styles.localPlayerScore, { color: activeLocalPlayer === index ? theme.primaryText : theme.accent }]}
              >
                {localScores[index] ?? 0}
              </Text>
            </View>
          ))}
        </View>
      )}

      {gameMode === 'cpu' && (
        <View style={[styles.cpuTurnBanner, { backgroundColor: isCpuTurn ? theme.primary : theme.surface }] }>
          <Text style={[styles.cpuTurnText, { color: isCpuTurn ? theme.primaryText : theme.textSecondary }]}>
            {isCpuTurn
              ? `${difficulty === '8x8' ? `CPU ${activeCpu}` : 'CPU'} (${cpuDifficulty}) is choosing...`
              : 'Your turn'}
          </Text>
        </View>
      )}

      {/* Game Board */}
      <View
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
      </View>
      </View>

      {/* Win Banner */}
      {gameOutcome === 'win' && (
        <Animated.View style={[styles.winBanner, { backgroundColor: theme.accent }, outcomeAnimatedStyle]}>
          <Text style={styles.outcomeIcon}>🏆</Text>
          <Text style={styles.winTitle}>
            {gameMode === 'local' ? 'MATCH COMPLETE!' : 'YOU WIN!'}
          </Text>
          <Text style={styles.winSub}>
            Completed in {moves} moves ({formatTime(elapsedSeconds)})
          </Text>
        </Animated.View>
      )}

      {gameOutcome === 'lose' && (
        <Animated.View style={[styles.winBanner, { backgroundColor: theme.danger }, outcomeAnimatedStyle]}>
          <Text style={styles.outcomeIcon}>😢</Text>
          <Text style={styles.winTitle}>YOU LOSE!</Text>
          <Text style={styles.winSub}>
            {cpuWon ? 'Game over: the CPU cleared the board' : timedFailed ? "Game over: time's up" : 'Game over: moves exhausted'}
          </Text>
        </Animated.View>
      )}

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
            <Text style={[styles.nameModalTitle, { color: theme.modalText }]}>Welcome, Player</Text>
            <Text style={[styles.nameModalSubtitle, { color: theme.modalText }]}>Enter your name to begin</Text>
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
                {isSavingName ? 'Checking...' : 'Continue'}
              </Text>
            </TouchableOpacity>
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
