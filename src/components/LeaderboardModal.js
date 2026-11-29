import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
} from 'react-native';
import { DIFFICULTIES } from '../store/useGameStore';
import { getMemoryTopTen } from '../utils/memoryRankApi';

export function formatTime(sec) {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

export function LeaderboardModal({ visible, onClose, theme, gameMode, boardGrid }) {
  const [memoryRanks, setMemoryRanks] = useState([]);
  const [closeHovered, setCloseHovered] = useState(false);

  useEffect(() => {
    if (!visible) return;

    const rankingGrid = gameMode === 'online' ? 'online' : boardGrid;
    if (gameMode !== 'solo' && gameMode !== 'online') {
      setMemoryRanks([]);
      return;
    }

    getMemoryTopTen(rankingGrid)
      .then(setMemoryRanks)
      .catch(() => setMemoryRanks([]));
  }, [visible, gameMode, boardGrid]);

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={[styles.overlay, { backgroundColor: theme.modalOverlay }]}>
        <View style={[styles.sheet, { backgroundColor: theme.modalCard, borderColor: theme.modalCardBorder }]}>
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: theme.modalText }]}>
              🏆 Leaderboard
            </Text>
            <TouchableOpacity onPress={onClose} onHoverIn={() => setCloseHovered(true)} onHoverOut={() => setCloseHovered(false)} style={[styles.closeBtn, { transform: [{ scale: closeHovered ? 1.18 : 1 }] }]}>
              <Text style={[styles.closeText, { color: theme.modalText }]}>
                ✕
              </Text>
            </TouchableOpacity>
          </View>

          <FlatList
            data={memoryRanks}
            keyExtractor={(item) => `${item.boardGrid}-${item.id}`}
            style={styles.list}
            ListEmptyComponent={
              <Text style={[styles.empty, { color: theme.modalText }]}>
                {gameMode === 'solo'
                  ? 'No ranked solo players yet. Reach a level to join the top 10.'
                  : gameMode === 'online'
                    ? 'No ranked online players yet. Win a match to join the top 10.'
                    : 'Rankings are available for Solo and Online modes only.'}
              </Text>
            }
            renderItem={({ item, index }) => (
              <View
                style={[
                  styles.row,
                  {
                    backgroundColor: theme.modalButton,
                    borderColor: theme.modalCardBorder,
                  },
                ]}
              >
                <Text style={[styles.rank, { color: theme.primary }]}>
                  #{index + 1}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: theme.text }]}>
                    {item.playerName}
                  </Text>
                  <Text style={[styles.rowSub, { color: theme.textSecondary }]}>
                    {item.boardGrid === 'online' ? 'Online' : DIFFICULTIES[item.boardGrid]?.label} • Level {item.level}
                  </Text>
                </View>
              </View>
            )}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,

  },
  sheet: {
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
    maxHeight: '82%',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
  },
  closeBtn: {
    padding: 6,
  },
  closeText: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  bestRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
  },
  bestBox: {
    flex: 1,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  bestLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 2,
  },
  bestVal: {
    fontSize: 13,
    fontWeight: '600',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  pill: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  list: {
    marginBottom: 12,
  },
  empty: {
    textAlign: 'center',
    paddingVertical: 32,
    fontSize: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  rank: {
    fontSize: 16,
    fontWeight: '800',
    width: 36,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  rowSub: {
    fontSize: 12,
    marginTop: 2,
  },
  clearBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
});
