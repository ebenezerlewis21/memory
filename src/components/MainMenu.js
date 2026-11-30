import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  ScrollView,
  StyleSheet,
  TextInput,
  Text,
  TouchableOpacity,
  View,
  Modal,
  Pressable,
} from 'react-native';
import GoogleAdMobBanner from './GoogleAdMobBanner';
import { AnimatedSetupIcon } from './AnimatedSetupIcon';
import { BOARD_TYPES } from '../constants/cardImages';
import { useGameStore } from '../store/useGameStore';
import { watchRewardedAd } from '../utils/watchRewardedAd';

const GAME_MODES = [
  {
    id: 'solo',
    icon: '◉',
    title: 'Solo Player',
    description: 'Match every card at your own pace',
  },
  {
    id: 'timed',
    icon: '⌛',
    title: 'Player Timed',
    description: 'Clear the board before time runs out',
  },
  {
    id: 'cpu',
    icon: '◆',
    title: 'Player vs CPU',
    description: 'Play against a computer opponent',
  },
  {
    id: 'local',
    icon: 'Ⅱ',
    title: 'Player vs Player',
    description: 'Two or three players, one device',
  },
  {
    id: 'online',
    icon: '◎',
    title: 'Online',
    description: 'Challenge players around the world',
  },
];

const LOCAL_GRID_BY_PLAYERS = { 2: '4x4', 3: '6x6' };
const CPU_GRID_BY_COUNT = { 1: '4x4', 2: '6x6', 3: '8x8' };

export function MainMenu({ theme, onSelectMode, soloLevel = 1, timedLevel = 1, cpuLevel = 1, onlineLevel = 1, playerName = '' }) {
  const isLevelCategoryUnlocked = (categoryId) => {
    if (pendingMode === 'cpu' || pendingMode === 'local') {
      const cpuRequiredLevel = {
        random: 1,
        letters: 1,
        numbers: 5,
        playingCards: 6,
        animals: 8,
        flags: 10,
        periodicTable: 10,
      };
      return cpuLevel >= (cpuRequiredLevel[categoryId] ?? 14);
    }

    const requiredLevel = {
      random: 1,
      letters: 1,
      numbers: 2,
      playingCards: 3,
      animals: 4,
      flags: 5,
      periodicTable: 6,
    };

    const currentLevel = pendingMode === 'timed'
      ? timedLevel
      : pendingMode === 'cpu'
        ? cpuLevel
        : pendingMode === 'solo'
          ? soloLevel
          : 999;

    if (!['solo', 'timed', 'cpu'].includes(pendingMode)) return true;

    if (categoryId in requiredLevel) {
      return currentLevel >= requiredLevel[categoryId];
    }

    return currentLevel >= 7;
  };

  const isLevelGridUnlocked = (gridId) => {
    if (!['solo', 'timed', 'cpu', 'local'].includes(pendingMode)) return true;
    if (pendingMode === 'cpu' || pendingMode === 'local') {
      if (gridId === '4x4') return cpuLevel >= 1;
      if (gridId === '6x6') return cpuLevel >= 20;
      if (gridId === '8x8') return cpuLevel >= 25;
      return false;
    }
    const currentLevel = pendingMode === 'timed'
      ? timedLevel
      : pendingMode === 'cpu'
        ? cpuLevel
        : soloLevel;
    if (gridId === '4x4') return currentLevel >= 1;
    if (gridId === '6x6') return currentLevel >= 10;
    if (gridId === '8x8') return currentLevel >= 15;
    return false;
  };

  const [pendingMode, setPendingMode] = useState(null);
  const [hoveredKey, setHoveredKey] = useState(null);
  const hoverProps = (key) => ({
    onHoverIn: () => setHoveredKey(key),
    onHoverOut: () => setHoveredKey((current) => current === key ? null : current),
  });
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [isWatchingReward, setIsWatchingReward] = useState(false);
  const { powerUpProgress, powerUpCharges, recordRewardedAd } = useGameStore();
  const [cpuDifficulty, setCpuDifficulty] = useState('medium');
  const [playerCount, setPlayerCount] = useState(2);
  const [cpuCount, setCpuCount] = useState(1);
  const [playerNames, setPlayerNames] = useState(['Player 1', 'Player 2', 'Player 3', 'Player 4']);
  const [pendingSetup, setPendingSetup] = useState(null);
  const [selectedGrid, setSelectedGrid] = useState(null);
  const modalOpacity = useRef(new Animated.Value(0)).current;
  const modalScale = useRef(new Animated.Value(0.86)).current;

  useEffect(() => {
    if (pendingMode !== null || pendingSetup !== null) {
      modalOpacity.setValue(0);
      modalScale.setValue(0.86);
      Animated.parallel([
        Animated.timing(modalOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.spring(modalScale, {
          toValue: 1,
          friction: 7,
          tension: 90,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [pendingMode, pendingSetup, modalOpacity, modalScale]);

  const chooseMode = (modeId) => {
    if (modeId === 'online') {
      onSelectMode('online', '4x4', 'random', 'medium', []);
      return;
    }

    setSelectedCategory(null);
    setCpuDifficulty('medium');
    setPlayerCount(2);
    setSelectedGrid(modeId === 'local' ? LOCAL_GRID_BY_PLAYERS[2] : modeId === 'cpu' ? CPU_GRID_BY_COUNT[1] : null);
    setCpuCount(1);
    setPendingMode(modeId);
  };

  const startSelectedGame = (categoryOverride) => {
    if (pendingMode === 'online') {
      onSelectMode('online', '4x4', 'random', 'medium', []);
      setPendingMode(null);
      return;
    }

    let categoryId = categoryOverride ?? selectedCategory;
    if (categoryId === 'random') {
      const enabledCategories = Object.keys(BOARD_TYPES)
        .filter((id) => isLevelCategoryUnlocked(id));
      categoryId = enabledCategories[Math.floor(Math.random() * enabledCategories.length)];
    }
    if (pendingMode === 'local') {
      setPendingSetup({ boardId: selectedGrid, categoryId });
      setPendingMode(null);
      return;
    }
    onSelectMode(pendingMode, selectedGrid, categoryId, cpuDifficulty, []);
    setPendingMode(null);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View pointerEvents="none" style={styles.backdrop}>
        <View style={[styles.glow, styles.glowTop]} />
        <View style={[styles.glow, styles.glowBottom]} />
      </View>

      <View style={styles.header}>
        {playerName ? (
          <Text style={[styles.playerName, { color: '#38241d' }]}>Hi, {playerName}</Text>
        ) : null}
        <Text style={styles.brand}>MEMORY MATCH PRO</Text>
      </View>

      <ScrollView
        style={styles.modeScroll}
        contentContainerStyle={styles.modeList}
        showsVerticalScrollIndicator={false}
      >
        {GAME_MODES.map((mode) => (
          <TouchableOpacity
            key={mode.id}
            activeOpacity={0.8}
            disabled={mode.comingSoon}
            onPress={() => chooseMode(mode.id)}
            {...hoverProps(`mode-${mode.id}`)}
            style={[
              styles.modeCard,
              {
                backgroundColor: theme.surface,
                borderColor: mode.comingSoon ? theme.border : theme.primary,
              },
              mode.comingSoon && styles.comingSoon,
              hoveredKey === `mode-${mode.id}` && styles.hoverPop,
            ]}
          >
            <View style={[styles.modeIcon, { backgroundColor: theme.primary }]}>
              <Text style={[styles.modeIconText, { color: theme.primaryText }]}>
                {mode.icon}
              </Text>
            </View>

            <View style={styles.modeCopy}>
              <View style={styles.modeTitleRow}>
                <Text style={[styles.modeTitle, { color: theme.text }]}>
                  {mode.title}
                </Text>
                {mode.id === 'solo' && (
                  <Text style={[styles.levelInline, { color: '#22c55e' }]}>Level {soloLevel}</Text>
                )}
                {mode.id === 'timed' && (
                  <Text style={[styles.levelInline, { color: '#22c55e' }]}>Level {timedLevel}</Text>
                )}
                {mode.id === 'cpu' && (
                  <Text style={[styles.levelInline, { color: '#22c55e' }]}>Level {cpuLevel}</Text>
                )}
                {mode.id === 'online' && (
                  <Text style={[styles.levelInline, { color: '#22c55e' }]}>Level {onlineLevel}</Text>
                )}
                {mode.comingSoon && (
                  <View style={[styles.badge, { borderColor: theme.border }]}>
                    <Text style={[styles.badgeText, { color: theme.textSecondary }]}>SOON</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.modeDescription, { color: theme.textSecondary }]}>
                {mode.description}
              </Text>
            </View>

            {!mode.comingSoon && (
              <Text style={[styles.arrow, { color: theme.primary }]}>›</Text>
            )}
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.rewardArea}>
        <View style={styles.rewardHeader}>
          <Text style={[styles.rewardTitle, { color: theme.modalText }]}>Power-up</Text>
          <View style={styles.rewardCountGroup}>
            <Text style={styles.lightningIcon}>⚡</Text>
            {powerUpCharges > 0 ? (
              <Text style={[styles.rewardCount, { color: theme.modalText }]}>
                {powerUpCharges} ready
              </Text>
            ) : null}
          </View>
        </View>
        <View style={[styles.progressTrack, { borderColor: theme.modalCardBorder }]}> 
          {powerUpProgress > 0 ? (
            <View style={[styles.progressFill, { width: `${(powerUpProgress / 4) * 100}%` }]} />
          ) : null}
        </View>
        <TouchableOpacity
          disabled={isWatchingReward}
          style={[styles.rewardButton, {
            backgroundColor: theme.modalButton,
            borderColor: theme.modalCardBorder,
            opacity: isWatchingReward ? 0.65 : 1,
          }]}
          onPress={() => {
            setIsWatchingReward(true);
            watchRewardedAd(
              () => recordRewardedAd(),
              () => setIsWatchingReward(false)
            );
          }}
        >
          <Text style={[styles.rewardButtonText, { color: theme.modalText }]}> 
            {isWatchingReward ? 'Loading reward ad...' : 'Watch Reward Ad'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.adSlot}>
        <GoogleAdMobBanner />
      </View>

      <Modal
        visible={pendingMode !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingMode(null)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: theme.modalOverlay }]}
          onPress={() => setPendingMode(null)}
        >
          <Animated.View
            style={[styles.boardModal, {
              backgroundColor: theme.modalCard,
              borderColor: theme.modalCardBorder,
              opacity: modalOpacity,
              transform: [{ scale: modalScale }],
            }]}
          >
            <Pressable onPress={() => {}}>
            <View style={styles.modalIconHeader}>
              <AnimatedSetupIcon />
            </View>

            {pendingMode === 'local' && (
              <>
                <Text style={[styles.modalSubtitle, styles.sizeSubtitle, { color: theme.modalText }]}>Players</Text>
                <View style={styles.difficultyOptions}>
                  {[2, 3].map((count) => {
                    const countLocked = !isLevelGridUnlocked(LOCAL_GRID_BY_PLAYERS[count]);
                    return (
                      <TouchableOpacity
                        key={count}
                        activeOpacity={0.8}
                        disabled={countLocked}
                        style={[styles.difficultyOption, {
                          borderColor: playerCount === count ? '#38241d' : theme.modalCardBorder,
                          borderWidth: playerCount === count ? 4 : 2,
                          backgroundColor: playerCount === count ? '#f3c29f' : theme.modalButton,
                          opacity: countLocked ? 0.42 : 1,
                          transform: [{ scale: playerCount === count ? 1.04 : hoveredKey === `players-${count}` ? 1.06 : 1 }],
                        }]}
                        onPress={() => {
                          setPlayerCount(count);
                          setSelectedGrid(LOCAL_GRID_BY_PLAYERS[count]);
                        }}
                        {...hoverProps(`players-${count}`)}
                      >
                        <Text style={[styles.difficultyLabel, { color: theme.modalText }]}>
                          {countLocked ? `${count} 🔒` : `${count} Players`}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            {pendingMode === 'cpu' && (
              <>
                <Text style={[styles.modalSubtitle, styles.sizeSubtitle, { color: theme.modalText }]}>Number of CPUs</Text>
                <View style={styles.difficultyOptions}>
                  {[1, 2, 3].map((count) => {
                    const countLocked = !isLevelGridUnlocked(CPU_GRID_BY_COUNT[count]);
                    return (
                      <TouchableOpacity
                        key={count}
                        activeOpacity={0.8}
                        disabled={countLocked}
                        style={[styles.difficultyOption, {
                          borderColor: cpuCount === count ? '#38241d' : theme.modalCardBorder,
                          borderWidth: cpuCount === count ? 4 : 2,
                          backgroundColor: cpuCount === count ? '#f3c29f' : theme.modalButton,
                          opacity: countLocked ? 0.42 : 1,
                          transform: [{ scale: cpuCount === count ? 1.04 : hoveredKey === `cpus-${count}` ? 1.06 : 1 }],
                        }]}
                        onPress={() => {
                          setCpuCount(count);
                          setSelectedGrid(CPU_GRID_BY_COUNT[count]);
                        }}
                        {...hoverProps(`cpus-${count}`)}
                      >
                        <Text style={[styles.difficultyLabel, { color: theme.modalText }]}>
                          {countLocked ? `${count} 🔒` : `${count} CPU${count > 1 ? 's' : ''}`}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={[styles.modalSubtitle, styles.sizeSubtitle, { color: theme.modalText }]}>CPU difficulty</Text>
                <View style={styles.difficultyOptions}>
                  {['easy', 'medium', 'hard'].map((level) => (
                    <TouchableOpacity
                      key={level}
                      activeOpacity={0.8}
                      style={[styles.difficultyOption, {
                        borderColor: cpuDifficulty === level ? '#38241d' : theme.modalCardBorder,
                        borderWidth: cpuDifficulty === level ? 4 : 2,
                        backgroundColor: cpuDifficulty === level ? '#f3c29f' : theme.modalButton,
                        transform: [{ scale: cpuDifficulty === level ? 1.04 : hoveredKey === `difficulty-${level}` ? 1.06 : 1 }],
                      }]}
                      onPress={() => setCpuDifficulty(level)}
                      {...hoverProps(`difficulty-${level}`)}
                    >
                      <Text style={[styles.difficultyLabel, { color: theme.modalText }]}>
                        {level === 'medium' ? 'Normal' : level[0].toUpperCase() + level.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            {pendingMode !== 'local' && pendingMode !== 'cpu' && (
            <View style={styles.boardOptions}>
              {[
                { id: '4x4', label: '4×4', icon: '▦', detail: '8 pairs' },
                { id: '6x6', label: '6×6', icon: '▦', detail: '18 pairs' },
                { id: '8x8', label: '8×8', icon: '▦', detail: '32 pairs' },
              ].filter((board) => {
                if (pendingMode === 'cpu') return isLevelGridUnlocked(board.id);
                if (pendingMode === 'solo') return true;
                if (pendingMode !== 'local') return true;
                if (playerCount === 2) return board.id === '4x4' || board.id === '6x6';
                if (playerCount === 3) return board.id === '6x6' || board.id === '8x8';
                return board.id === '8x8';
              }).map((board) => {
                const levelLocked = !isLevelGridUnlocked(board.id);

                return (
                <TouchableOpacity
                  key={board.id}
                  activeOpacity={0.8}
                  disabled={levelLocked}
                  style={[styles.boardOption, {
                    borderColor: selectedGrid === board.id ? '#38241d' : theme.modalCardBorder,
                    borderWidth: selectedGrid === board.id ? 4 : 2,
                    backgroundColor: selectedGrid === board.id ? '#f3c29f' : theme.modalButton,
                    opacity: levelLocked ? 0.42 : 1,
                    transform: [{ scale: selectedGrid === board.id ? 1.03 : hoveredKey === `grid-${board.id}` ? 1.06 : 1 }],
                  }]}
                  onPress={() => setSelectedGrid(board.id)}
                  {...hoverProps(`grid-${board.id}`)}
                >
                  <Text style={[styles.boardIcon, { color: theme.modalText }]}>{board.icon}</Text>
                  <Text style={[styles.boardLabel, { color: theme.modalText }]}>{board.label}</Text>
                  <Text style={[styles.boardDetail, { color: theme.modalText }]}>{levelLocked ? 'Locked' : board.detail}</Text>
                </TouchableOpacity>
                );
              })}
            </View>
            )}

            {selectedGrid && (
              <>
            <Text style={[styles.modalSubtitle, styles.sizeSubtitle, { color: theme.modalText }]}>Choose board type</Text>

            <View style={styles.categoryOptions}>
              {[
                { id: 'random', label: 'Random', icon: '🔀' },
                ...['letters', 'numbers', 'playingCards', 'animals', 'flags', 'periodicTable']
                  .filter((id) => BOARD_TYPES[id])
                  .map((id) => ({
                    id,
                    label: BOARD_TYPES[id].label,
                    icon: BOARD_TYPES[id].label === 'Flags' ? '⚑' : BOARD_TYPES[id].label === 'Playing Cards' ? '♠' : BOARD_TYPES[id].label === 'Animals' ? '🐾' : BOARD_TYPES[id].label === 'Letters' ? 'A' : BOARD_TYPES[id].label === 'Periodic Table' ? '⚗' : '1',
                  }))
                  .concat(
                    Object.entries(BOARD_TYPES)
                      .filter(([id]) => !['letters', 'numbers', 'playingCards', 'animals', 'flags', 'periodicTable'].includes(id))
                      .map(([id, board]) => ({
                        id,
                        label: board.label,
                        icon: '◆',
                      }))
                  ),
              ].filter((category) => pendingMode !== 'cpu' || isLevelCategoryUnlocked(category.id))
                .map((category) => {
                const categoryLocked = !isLevelCategoryUnlocked(category.id);

                return (
                <TouchableOpacity
                  key={category.id}
                  activeOpacity={0.8}
                  disabled={categoryLocked}
                  style={[styles.categoryOption, {
                    borderColor: selectedCategory === category.id ? '#38241d' : theme.modalCardBorder,
                    borderWidth: selectedCategory === category.id ? 4 : 2,
                    backgroundColor: selectedCategory === category.id ? '#f3c29f' : theme.modalButton,
                    opacity: categoryLocked ? 0.42 : 1,
                    transform: [{ scale: selectedCategory === category.id ? 1.04 : hoveredKey === `category-${category.id}` ? 1.06 : 1 }],
                  }]}
                  onPress={() => {
                    setSelectedCategory(category.id);
                    if (['cpu', 'solo', 'timed', 'local'].includes(pendingMode)) startSelectedGame(category.id);
                  }}
                  {...hoverProps(`category-${category.id}`)}
                >
                  <Text style={[styles.categoryIcon, { color: theme.modalText }]}>{category.icon}</Text>
                  {category.id !== 'random' && category.id !== 'letters' ? (
                    <Text style={[styles.categoryLabel, { color: theme.modalText }]}>{categoryLocked ? 'Locked' : category.label}</Text>
                  ) : null}
                </TouchableOpacity>
                );
              })}
            </View>

            {selectedCategory !== null && !['cpu', 'solo', 'timed', 'local'].includes(pendingMode) && (
              <TouchableOpacity
                style={[styles.startButton, { backgroundColor: theme.modalButton, borderColor: theme.modalCardBorder, alignSelf: 'center', marginTop: 16, transform: [{ scale: hoveredKey === 'start-game' ? 1.06 : 1 }] }]}
                onPress={() => startSelectedGame()}
                {...hoverProps('start-game')}
              >
                <Text style={[styles.startButtonText, { color: theme.modalText }]}>Start Game</Text>
              </TouchableOpacity>
            )}
              </>
            )}

            <TouchableOpacity
              style={[styles.cancelButton, { transform: [{ scale: hoveredKey === 'cancel-mode' ? 1.08 : 1 }] }]}
              onPress={() => setPendingMode(null)}
              {...hoverProps('cancel-mode')}
            >
              <Text style={[styles.cancelText, { color: theme.textSecondary }]}>Cancel</Text>
            </TouchableOpacity>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>

      <Modal
        visible={pendingSetup !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingSetup(null)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: theme.modalOverlay }]}
          onPress={() => setPendingSetup(null)}
        >
          <Animated.View
            style={[styles.boardModal, {
              backgroundColor: theme.modalCard,
              borderColor: theme.modalCardBorder,
              opacity: modalOpacity,
              transform: [{ scale: modalScale }],
            }]}
          >
            <Pressable onPress={() => {}}>
            <Text style={[styles.modalTitle, { color: theme.modalText }]}>Enter Player Names</Text>

            <View style={styles.nameInputs}>
              {Array.from({ length: playerCount }).map((_, index) => (
                <TextInput
                  key={index}
                  value={playerNames[index]}
                  maxLength={18}
                  placeholder={`Player ${index + 1} name`}
                  placeholderTextColor={theme.textSecondary}
                  style={[styles.nameInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
                  onChangeText={(value) => {
                    setPlayerNames((current) => {
                      const next = [...current];
                      next[index] = value;
                      return next;
                    });
                  }}
                />
              ))}
            </View>

            <View style={styles.startRow}>
              <TouchableOpacity
                style={[styles.cancelButton, { transform: [{ scale: hoveredKey === 'back-names' ? 1.08 : 1 }] }]}
                onPress={() => setPendingSetup(null)}
                {...hoverProps('back-names')}
              >
                <Text style={[styles.cancelText, { color: theme.textSecondary }]}>Back</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.startButton, { backgroundColor: theme.modalButton, borderColor: theme.modalCardBorder, transform: [{ scale: hoveredKey === 'start-names' ? 1.06 : 1 }] }]}
                onPress={() => {
                  const names = playerNames.slice(0, playerCount).map((name, index) => name.trim() || `Player ${index + 1}`);
                  onSelectMode('local', pendingSetup.boardId, pendingSetup.categoryId, 'medium', names);
                  setPendingSetup(null);
                }}
                {...hoverProps('start-names')}
              >
                <Text style={[styles.startButtonText, { color: theme.modalText }]}>Start Game</Text>
              </TouchableOpacity>
            </View>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  glow: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 150,
  },
  glowTop: {
    top: -130,
    right: -90,
    backgroundColor: 'rgba(244, 198, 91, 0.10)',
  },
  glowBottom: {
    bottom: -130,
    left: -110,
    backgroundColor: 'rgba(82, 211, 207, 0.10)',
  },
  header: {
    width: '100%',
    maxWidth: 460,
    paddingHorizontal: 20,
    paddingTop: 34,
    paddingBottom: 20,
  },
  playerName: {
    marginBottom: 8,
    fontSize: 16,
    fontWeight: '900',
    textShadowColor: '#38241d',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 1,
  },
  brand: {
    color: '#fff4e8',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 4,
    textShadowColor: '#38241d',
    textShadowOffset: { width: 2, height: 3 },
    textShadowRadius: 1,
  },
  title: {
    marginTop: 8,
    fontSize: 28,
    fontWeight: '900',
    color: '#fff4e8',
    textShadowColor: '#38241d',
    textShadowOffset: { width: 3, height: 4 },
    textShadowRadius: 1,
  },
  modeScroll: {
    flex: 1,
    width: '100%',
  },
  modeList: {
    width: '100%',
    maxWidth: 460,
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  rewardArea: {
    width: '100%',
    maxWidth: 460,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  rewardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  rewardTitle: {
    fontSize: 14,
    fontWeight: '900',
  },
  rewardCountGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  lightningIcon: {
    fontSize: 16,
  },
  rewardCount: {
    fontSize: 12,
    fontWeight: '800',
  },
  progressTrack: {
    width: '100%',
    height: 10,
    borderRadius: 6,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#f59e0b',
  },
  rewardButton: {
    alignSelf: 'stretch',
    marginTop: 8,
    borderWidth: 2,
    borderRadius: 12,
    alignItems: 'center',
    paddingVertical: 10,
  },
  rewardButtonText: {
    fontSize: 13,
    fontWeight: '900',
  },
  adSlot: {
    width: '100%',
    minHeight: 50,
    maxWidth: 460,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingBottom: 6,
  },
  hoverPop: {
    transform: [{ scale: 1.04 }],
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.42,
  },
  modeCard: {
    width: '100%',
    minHeight: 82,
    borderWidth: 2,
    borderRadius: 12,
    marginBottom: 10,
    shadowColor: '#38241d',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 5,
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  comingSoon: {
    opacity: 0.58,
  },
  modeIcon: {
    width: 52,
    height: 52,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeIconText: {
    fontSize: 24,
    fontWeight: '900',
    textShadowColor: '#38241d',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 1,
  },
  modeCopy: {
    flex: 1,
    marginLeft: 12,
  },
  modeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  levelInline: {
    marginLeft: 8,
    fontSize: 12,
    fontWeight: '900',
    textShadowColor: '#14532d',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 1,
  },
  modeTitle: {
    fontSize: 17,
    fontWeight: '800',
    textShadowColor: '#38241d',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 1,
  },
  badge: {
    borderWidth: 1,
    borderRadius: 6,
    marginLeft: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '900',
  },
  modeDescription: {
    marginTop: 4,
    fontSize: 13,
    textShadowColor: 'rgba(56, 36, 29, 0.55)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 1,
  },
  arrow: {
    fontSize: 32,
    marginLeft: 8,
  },
  modalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  boardModal: {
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
  modalIconHeader: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  modalHeaderIcon: {
    fontSize: 34,
    fontWeight: '900',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '900',
  },
  modalSubtitle: {
    marginTop: 4,
    fontSize: 13,
  },
  categoryOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  categoryOption: {
    width: '31.3%',
    minHeight: 68,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryIcon: {
    fontSize: 18,
    fontWeight: '900',
  },
  categoryLabel: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  difficultyOptions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  difficultyOption: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameInputs: {
    gap: 8,
    marginTop: 12,
  },
  nameInput: {
    width: '100%',
    height: 44,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  difficultyLabel: {
    fontSize: 13,
    fontWeight: '900',
  },
  sizeSubtitle: {
    marginTop: 16,
  },
  boardOptions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 18,
  },
  boardOption: {
    flex: 1,
    minHeight: 92,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boardIcon: {
    fontSize: 30,
    lineHeight: 34,
    marginBottom: 4,
  },
  boardLabel: {
    fontSize: 20,
    fontWeight: '900',
  },
  boardDetail: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: '700',
  },
  cancelButton: {
    alignSelf: 'center',
    marginTop: 14,
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '800',
  },
  startRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  startButton: {
    height: 44,
    borderRadius: 12,
    borderWidth: 4,
    borderColor: '#38241d',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    shadowColor: '#38241d',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.38,
    shadowRadius: 7,
    elevation: 7,
  },
  startButtonText: {
    fontSize: 14,
    fontWeight: '900',
  },
});
