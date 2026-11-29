import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MemoryCard } from './MemoryCard';
import { BOARD_TYPES } from '../constants/cardImages';
import { DIFFICULTIES } from '../store/useGameStore';
import { flipMemoryCard, getMemoryMatch, joinMemoryMatch, leaveMemoryMatch, resolveMemoryMismatch } from '../utils/memoryMatchApi';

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

export function MemoryMultiplayerScreen({ theme, boardGrid, boardCategory, playerName, onExit, onWin }) {
  const { width, height } = useWindowDimensions();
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

  const handleFlip = async (index) => {
    if (!match || match.status !== 'IN_PROGRESS' || match.gameOver) return;
    if (match.activePlayerId !== playerId) return;
    if (match.matchedIndices.includes(index) || match.flippedIndices.includes(index)) return;
    try { setMatch(await flipMemoryCard(match.matchId, playerId, index)); }
    catch (requestError) { setError(requestError.message); }
  };

  const activeBoardGrid = match?.boardGrid || boardGrid;
  const gridSize = DIFFICULTIES[activeBoardGrid]?.gridSize || 4;
  const boardDimension = Math.min(width - 24, height * 0.58, 460);
  const cardSize = Math.floor(boardDimension / gridSize) - 6;
  const activeBoardCategory = match?.boardCategory || boardCategory;
  const boardCategoryData = BOARD_TYPES[activeBoardCategory];

  return (
    <View style={styles.container}>
      {!joining && match?.status === 'IN_PROGRESS' && startingCountdown === null ? (
        <View style={styles.header}>
          <TouchableOpacity onPress={exitMatch}><Text style={[styles.exit, { color: theme.danger }]}>Exit</Text></TouchableOpacity>
          <Text style={[styles.title, { color: theme.text }]}>Online Match</Text>
          <Text style={[styles.grid, { color: theme.primary }]}>{DIFFICULTIES[activeBoardGrid]?.label}</Text>
        </View>
      ) : null}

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
            {match?.players.map((player) => (
              <View key={player.playerId} style={[styles.scoreCard, { borderColor: theme.border, backgroundColor: theme.surface }]}>
                <Text style={[styles.scoreName, { color: theme.text }]} numberOfLines={1}>{player.playerName}</Text>
                <Text style={[styles.scoreValue, { color: theme.primary }]}>{match.scores[player.playerId] || 0}</Text>
              </View>
            ))}
          </View>
          <Text style={[styles.message, { color: theme.textSecondary }]}>{match?.message}</Text>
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
                  isFlipped={match.flippedIndices.includes(index)}
                  isMatched={match.matchedIndices.includes(index)}
                  onPress={() => handleFlip(index)}
                  size={cardSize}
                  theme={theme}
                />
              );
            })}
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, width: '100%', backgroundColor: 'transparent' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  header: { height: 54, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  exit: { fontWeight: '800', fontSize: 14 },
  title: { fontSize: 18, fontWeight: '900' },
  grid: { fontWeight: '900' },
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
  game: { alignItems: 'center', paddingBottom: 24 },
  scoreRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  scoreCard: { minWidth: 110, borderWidth: 1, borderRadius: 10, padding: 8, alignItems: 'center' },
  scoreName: { maxWidth: 100, fontWeight: '800' },
  scoreValue: { fontSize: 20, fontWeight: '900' },
  board: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 },
});
