import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MemoryCard } from './MemoryCard';
import { BOARD_TYPES } from '../constants/cardImages';
import { DIFFICULTIES } from '../store/useGameStore';
import { flipMemoryCard, getMemoryMatch, joinMemoryMatch, leaveMemoryMatch, resolveMemoryMismatch } from '../utils/memoryMatchApi';
import GoogleAdMobBanner from './GoogleAdMobBanner';
import { WinOverlay } from './WinOverlay';
import { playSound } from '../utils/feedback';
import { StreakOverlay } from './StreakOverlay';
import { showSponsorInterstitial } from '../utils/sponsorAd';
import { ProgressBar } from './ProgressBar';
import { TurnGlow } from './TurnGlow';

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildDeck(boardGrid, boardCategory) {
  const pairs = DIFFICULTIES[boardGrid]?.pairs || 8;
  const boardKeys = Object.keys(BOARD_TYPES);
  const selectedCategory = boardCategory === 'random' || !BOARD_TYPES[boardCategory]
    ? boardKeys[Math.floor(Math.random() * boardKeys.length)]
    : boardCategory;
  const board = BOARD_TYPES[selectedCategory];
  const entries = board.cards
    ? shuffle(board.cards).slice(0, pairs)
    : shuffle(board.symbols).slice(0, pairs).map((symbol) => ({ id: symbol, symbol }));
  const deck = shuffle(entries.flatMap((entry, pairIndex) => [0, 1].map(() => ({
    pairId: `${selectedCategory}_${pairIndex}_${entry.id || entry.symbol}`,
    symbol: entry.symbol,
  }))));
  return { deck, boardCategory: selectedCategory };
}

export function MemoryMultiplayerScreen({ theme, boardGrid, boardCategory, playerName, onExit, onWin, headerRight, powerUpCharges = 0, onUsePowerUp, soundEnabled = true }) {
  const { width, height } = useWindowDimensions();
  const [peekIndex, setPeekIndex] = useState(null);
  const [peekUsed, setPeekUsed] = useState(false);
  const peekTimer = useRef(null);
  const [match, setMatch] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(true);
  const [startingCountdown, setStartingCountdown] = useState(null);
  const mismatchTimer = useRef(null);
  const joinPayloadRef = useRef(null);
  const countdownStartedRef = useRef(false);
  const winRecordedRef = useRef(false);
  const [lobbyExitHovered, setLobbyExitHovered] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let id = await AsyncStorage.getItem('@memory_multiplayer_player_id');
        if (!id) {
          id = `memory-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          await AsyncStorage.setItem('@memory_multiplayer_player_id', id);
        }
        if (cancelled) return;
        setPlayerId(id);
        const { deck, boardCategory: selectedCategory } = buildDeck(boardGrid, boardCategory);
        const payload = {
          playerId: id,
          playerName: playerName || 'Player',
          boardGrid,
          boardCategory: selectedCategory,
          deck,
        };
        joinPayloadRef.current = payload;
        const response = await joinMemoryMatch(payload);
        if (!cancelled) setMatch(response);
      } catch (requestError) {
        if (!cancelled) setError(requestError.message);
      } finally {
        if (!cancelled) setJoining(false);
      }
    })();
    return () => { cancelled = true; };
  }, [boardGrid, boardCategory, playerName]);

  useEffect(() => {
    if (match?.gameOver && match.winnerPlayerId === playerId && !winRecordedRef.current) {
      winRecordedRef.current = true;
      onWin?.();
    }
  }, [match?.gameOver, match?.winnerPlayerId, playerId, onWin]);

  useEffect(() => {
    if (!match?.matchId) return;
    let stopped = false;
    const poll = async () => {
      try {
        const response = await getMemoryMatch(match.matchId);
        if (!stopped) setMatch(response);
      } catch (_) {
        if (stopped || !joinPayloadRef.current) return;
        try {
          const rejoined = await joinMemoryMatch(joinPayloadRef.current);
          if (!stopped) setMatch(rejoined);
        } catch (_) {}
      }
    };
    poll();
    const interval = setInterval(poll, 500);
    return () => { stopped = true; clearInterval(interval); };
  }, [match?.matchId]);

  const mismatchKey = match?.flippedIndices?.join('-') || '';

  const prevMatchRef = useRef(null);
  const streakRef = useRef({ player: null, count: 0 });
  const [streak, setStreak] = useState(null);
  useEffect(() => {
    if (!match) return;
    const prev = prevMatchRef.current;
    prevMatchRef.current = {
      matchId: match.matchId,
      flipped: match.flippedIndices.length,
      matched: match.matchedIndices.length,
      gameOver: !!match.gameOver,
      activePlayerId: match.activePlayerId,
    };
    if (!prev || prev.matchId !== match.matchId) {
      streakRef.current = { player: null, count: 0 };
      return;
    }
    const newPairs = Math.floor((match.matchedIndices.length - prev.matched) / 2);
    if (prev.matched > 0 && match.matchedIndices.length === 0 && !match.gameOver) {
      showSponsorInterstitial(() => {});
    }
    if (newPairs > 0) {
      const owner = prev.activePlayerId;
      const count = (streakRef.current.player === owner ? streakRef.current.count : 0) + newPairs;
      streakRef.current = { player: owner, count };
      if (count >= 2 && !match.gameOver) setStreak({ id: `${Date.now()}`, count });
    } else if (prev.flipped === 2 && match.flippedIndices.length === 0) {
      streakRef.current = { player: null, count: 0 };
    }
    if (match.gameOver && !prev.gameOver) {
      playSound(match.winnerPlayerId === playerId ? 'win' : 'lose', soundEnabled);
    } else if (match.matchedIndices.length > prev.matched) {
      playSound('match', soundEnabled);
    } else if (match.flippedIndices.length > prev.flipped) {
      playSound('flip', soundEnabled);
    } else if (prev.flipped === 2 && match.flippedIndices.length === 0) {
      playSound('mismatch', soundEnabled);
    }
  }, [match, playerId, soundEnabled]);

  useEffect(() => {
    if (
      match?.status === 'IN_PROGRESS'
      && match.players?.length === 2
      && startingCountdown === null
      && !countdownStartedRef.current
    ) {
      countdownStartedRef.current = true;
      setStartingCountdown(3);
    }
  }, [match?.status, match?.players?.length, startingCountdown]);

  useEffect(() => {
    if (startingCountdown === null) return;
    if (startingCountdown === 0) {
      setStartingCountdown(null);
      return;
    }

    const timer = setTimeout(() => {
      setStartingCountdown((current) => (current === null ? null : current - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [startingCountdown]);

  useEffect(() => {
    if (!match || match.flippedIndices.length !== 2 || !playerId) return;
    if (match.activePlayerId !== playerId) return;

    const first = match.deck[match.flippedIndices[0]];
    const second = match.deck[match.flippedIndices[1]];
    if (first?.pairId === second?.pairId) return;

    if (mismatchTimer.current) clearTimeout(mismatchTimer.current);
    mismatchTimer.current = setTimeout(() => {
      setError('');
      resolveMemoryMismatch(match.matchId, playerId)
        .then((response) => setMatch(response))
        .catch((requestError) => {
          if (requestError.message !== 'Not your turn') setError(requestError.message);
        });
    }, 1000);

    return () => {
      if (mismatchTimer.current) clearTimeout(mismatchTimer.current);
      mismatchTimer.current = null;
    };
  }, [mismatchKey, match?.matchId, match?.activePlayerId, playerId]);

  const exitMatch = async () => {
    winRecordedRef.current = false;
    if (match?.matchId && playerId) {
      try { await leaveMemoryMatch(match.matchId, playerId); } catch (_) {}
    }
    onExit();
  };

  useEffect(() => () => {
    if (peekTimer.current) clearTimeout(peekTimer.current);
  }, []);

  const canPeek = !!match
    && match.status === 'IN_PROGRESS'
    && !match.gameOver
    && startingCountdown === null
    && match.activePlayerId === playerId
    && match.flippedIndices.length === 0
    && !peekUsed
    && peekIndex === null
    && powerUpCharges > 0;

  const activatePeek = () => {
    if (!canPeek) return;
    const hidden = match.deck
      .map((_, index) => index)
      .filter((index) => !match.matchedIndices.includes(index));
    if (!hidden.length || !onUsePowerUp?.()) return;
    setPeekUsed(true);
    setPeekIndex(hidden[Math.floor(Math.random() * hidden.length)]);
    peekTimer.current = setTimeout(() => setPeekIndex(null), 1200);
  };

  const handleFlip = async (index) => {
    if (!match || match.status !== 'IN_PROGRESS' || match.gameOver) return;
    if (match.activePlayerId !== playerId) return;
    if (match.matchedIndices.includes(index) || match.flippedIndices.includes(index)) return;
    try { setMatch(await flipMemoryCard(match.matchId, playerId, index)); }
    catch (requestError) { setError(requestError.message); }
  };

  const activeBoardGrid = match?.boardGrid || boardGrid;
  const winnerName = match?.players?.find((player) => player.playerId === match.winnerPlayerId)?.playerName;
  const gridSize = DIFFICULTIES[activeBoardGrid]?.gridSize || 4;
  const boardDimension = Math.min(width - 24, height * 0.58, 460);
  const cardSize = Math.floor(boardDimension / gridSize) - 6;
  const activeBoardCategory = match?.boardCategory || boardCategory;
  const boardCategoryData = BOARD_TYPES[activeBoardCategory];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={exitMatch} style={[styles.backButton, { backgroundColor: theme.surface }]}>
          <Text style={[styles.backIcon, { color: theme.text }]}>‹</Text>
        </TouchableOpacity>
        {headerRight}
      </View>

      <WinOverlay
        visible={!!match?.gameOver}
        name={winnerName || 'Draw'}
        label={winnerName ? (match?.winnerPlayerId === playerId ? 'You win!' : 'wins the match!') : "It's a tie!"}
        detail={match?.winnerPlayerId === playerId ? '🎁 Free Peek power-up earned!' : undefined}
        theme={theme}
        buttons={[{ text: 'Back to Menu', onPress: exitMatch }]}
        onRequestClose={exitMatch}
      />

      {error ? <Text style={[styles.error, { color: theme.danger }]}>{error}</Text> : null}

      <Modal
        visible={joining || match?.status === 'WAITING' || match?.status === 'READY' || startingCountdown !== null}
        transparent
        animationType="fade"
        onRequestClose={exitMatch}
      >
        <View style={[styles.lobbyBackdrop, { backgroundColor: theme.modalOverlay }]}> 
          <View style={[styles.lobbyCard, { backgroundColor: theme.modalCard, borderColor: theme.modalCardBorder }]}> 
            <Text style={[styles.status, { color: theme.modalText }]}>Opponent lobby</Text>
            {joining ? (
              <>
                <ActivityIndicator size="large" color={theme.modalText} />
                <Text style={[styles.message, { color: theme.modalText }]}>Finding opponent...</Text>
              </>
            ) : startingCountdown !== null ? (
              <>
                <ActivityIndicator size="large" color={theme.modalText} />
                <Text style={[styles.message, { color: theme.modalText }]}>Starting match...</Text>
                <Text style={[styles.countdown, { color: theme.modalText }]}>{startingCountdown}</Text>
              </>
            ) : <Text style={[styles.message, { color: theme.modalText }]}>{match?.message}</Text>}
            {match?.players.map((player) => (
              <Text key={player.playerId} style={[styles.player, { color: theme.modalText }]}>• {player.playerName}{player.playerId === playerId ? ' (You)' : ''}</Text>
            ))}
            {!joining && startingCountdown === null ? <ActivityIndicator color={theme.modalText} /> : null}
            <Pressable
              onPress={exitMatch}
              onHoverIn={() => setLobbyExitHovered(true)}
              onHoverOut={() => setLobbyExitHovered(false)}
              style={({ pressed }) => [
                styles.lobbyExitButton,
                {
                  backgroundColor: lobbyExitHovered ? '#f3c29f' : theme.modalButton,
                  borderColor: theme.modalCardBorder,
                  transform: [{ scale: pressed ? 0.96 : lobbyExitHovered ? 1.06 : 1 }],
                  shadowOpacity: lobbyExitHovered ? 0.55 : 0.35,
                },
              ]}
            >
              <Text style={[styles.lobbyExitText, { color: theme.modalText }]}>Exit Lobby</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {!joining && match?.status !== 'WAITING' && match?.status !== 'READY' && startingCountdown === null ? (
        <ScrollView contentContainerStyle={styles.game}>
          <View style={styles.scoreRow}>
            {match?.players.map((player) => {
              const isActive = match.activePlayerId === player.playerId && !match.gameOver;
              const score = match.scores[player.playerId] || 0;
              const totalPairs = 10;
              return (
                <View key={player.playerId} style={[styles.scoreCard, { borderColor: theme.border, backgroundColor: theme.background }]}>
                  {isActive && <TurnGlow />}
                  <Text
                    style={[styles.scoreName, { color: isActive ? theme.text : theme.textSecondary }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {player.playerName}
                  </Text>
                  <ProgressBar
                    progress={Math.min(score / totalPairs, 1)}
                    color="#22c55e"
                    trackColor="rgba(128,128,128,0.35)"
                    startLabel={String(score)}
                    endLabel={String(totalPairs)}
                    labelColor={isActive ? theme.text : theme.textSecondary}
                  />
                </View>
              );
            })}
          </View>
          {match?.gameOver ? (
            <TouchableOpacity style={[styles.startButton, { backgroundColor: theme.primary }]} onPress={exitMatch}>
              <Text style={[styles.startText, { color: theme.primaryText }]}>Back to Menu</Text>
            </TouchableOpacity>
          ) : null}
          <View style={[styles.board, { width: gridSize * (cardSize + 6), maxWidth: width - 12 }]}>
            {match?.deck.map((card, index) => {
              const playingCard = activeBoardCategory === 'playingCards'
                ? boardCategoryData.cards.find((entry) => entry.symbol === card.symbol)
                : null;
              return (
                <MemoryCard
                  key={`${card.pairId}-${index}`}
                  symbol={card.symbol}
                  source={playingCard?.source}
                  isFlipped={match.flippedIndices.includes(index) || peekIndex === index}
                  isMatched={match.matchedIndices.includes(index)}
                  onPress={() => handleFlip(index)}
                  size={cardSize}
                  theme={theme}
                />
              );
            })}
            <StreakOverlay streak={streak} soundEnabled={soundEnabled} />
          </View>
        </ScrollView>
      ) : null}

      {!joining && match && match.status !== 'WAITING' && match.status !== 'READY' && startingCountdown === null ? (
        <TouchableOpacity
          disabled={!canPeek}
          onPress={activatePeek}
          style={[styles.powerUpButton, { opacity: canPeek || peekIndex !== null ? 1 : 0.45 }]}
        >
          <Text style={styles.powerUpIcon}>👁️</Text>
          <Text style={styles.powerUpText}>
            {peekUsed ? 'Used this match' : powerUpCharges > 0 ? `Peek ×${powerUpCharges}` : 'No power-up'}
          </Text>
        </TouchableOpacity>
      ) : null}

      <GoogleAdMobBanner />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, width: '100%', backgroundColor: 'transparent' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  header: { width: '100%', maxWidth: 460, alignSelf: 'center', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 30, lineHeight: 32 },
  error: { textAlign: 'center', fontWeight: '700', paddingHorizontal: 12 },
  lobbyBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  lobbyCard: {
    width: '100%',
    maxWidth: 420,
    minHeight: 260,
    borderWidth: 4,
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#38241d',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 12,
  },
  status: { fontSize: 22, fontWeight: '900', marginBottom: 8 },
  message: { textAlign: 'center', marginVertical: 10, fontWeight: '700' },
  countdown: { fontSize: 44, lineHeight: 52, fontWeight: '900', marginTop: 4 },
  lobbyExitButton: { marginTop: 18, minWidth: 140, borderWidth: 4, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 12, alignItems: 'center', shadowColor: '#38241d', shadowOffset: { width: 0, height: 6 }, shadowRadius: 8, elevation: 8, cursor: 'pointer' },
  lobbyExitText: { fontSize: 15, fontWeight: '900' },
  player: { fontSize: 16, marginVertical: 4, fontWeight: '700' },
  startButton: { marginTop: 18, borderRadius: 12, paddingHorizontal: 28, paddingVertical: 14 },
  startText: { fontWeight: '900', fontSize: 16 },
  game: { alignItems: 'center', paddingBottom: 12 },
  powerUpButton: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 16, marginVertical: 6, borderRadius: 20, borderWidth: 2, borderColor: '#38241d', backgroundColor: '#f59e0b' },
  powerUpIcon: { fontSize: 20 },
  powerUpText: { color: '#38241d', fontSize: 12, fontWeight: '900' },
  scoreRow: { flexDirection: 'row', gap: 10, marginBottom: 4, width: '100%', maxWidth: 460 },
  scoreCard: { flex: 1, borderWidth: 2, borderRadius: 12, paddingVertical: 8, alignItems: 'center' },
  scoreName: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  board: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 },
});
