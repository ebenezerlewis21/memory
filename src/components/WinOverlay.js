import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';

const CONFETTI_COLORS = ['#f59e0b', '#ef4444', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#facc15'];

function Confetti({ width, height }) {
  const pieces = useRef(
    Array.from({ length: 36 }, (_, i) => ({
      key: i,
      left: Math.random() * width,
      size: 7 + Math.random() * 7,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      delay: Math.random() * 1500,
      duration: 2600 + Math.random() * 1800,
      drift: (Math.random() - 0.5) * 120,
      spins: 2 + Math.random() * 3,
      progress: new Animated.Value(0),
    }))
  ).current;

  useEffect(() => {
    const animations = pieces.map((piece) => Animated.loop(
      Animated.timing(piece.progress, {
        toValue: 1,
        duration: piece.duration,
        delay: piece.delay,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ));
    animations.forEach((animation) => animation.start());
    return () => animations.forEach((animation) => animation.stop());
  }, [pieces]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {pieces.map((piece) => (
        <Animated.View
          key={piece.key}
          style={{
            position: 'absolute',
            top: -20,
            left: piece.left,
            width: piece.size,
            height: piece.size * 1.6,
            backgroundColor: piece.color,
            borderRadius: 2,
            transform: [
              { translateY: piece.progress.interpolate({ inputRange: [0, 1], outputRange: [0, height + 40] }) },
              { translateX: piece.progress.interpolate({ inputRange: [0, 1], outputRange: [0, piece.drift] }) },
              { rotate: piece.progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${360 * piece.spins}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

export function WinOverlay({ visible, name, label, detail, theme, buttons, onRequestClose, icon = '🏆', confetti = true, labelColor = '#facc15' }) {
  const { width, height } = useWindowDimensions();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose}>
      <View style={styles.backdrop}>
        {confetti ? <Confetti width={width} height={height} /> : null}
        <Text style={styles.trophy}>{icon}</Text>
        <Text style={styles.name} numberOfLines={2}>{name}</Text>
        {label ? <Text style={[styles.label, { color: labelColor }]}>{label}</Text> : null}
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
        {buttons.map(({ text, onPress, secondary }) => (
          <TouchableOpacity
            key={text}
            style={[styles.button, { backgroundColor: secondary ? 'rgba(255,255,255,0.16)' : theme.primary }]}
            onPress={onPress}
          >
            <Text style={[styles.buttonText, { color: secondary ? '#ffffff' : theme.primaryText }]}>{text}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.82)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  trophy: { fontSize: 96, lineHeight: 112 },
  name: { color: '#ffffff', fontSize: 34, fontWeight: '900', textAlign: 'center', marginTop: 8 },
  label: { color: '#facc15', fontSize: 20, fontWeight: '800', marginTop: 4, textAlign: 'center' },
  detail: { color: '#e5e7eb', fontSize: 14, fontWeight: '600', marginTop: 6, textAlign: 'center' },
  button: { marginTop: 16, minWidth: 190, borderRadius: 12, paddingHorizontal: 28, paddingVertical: 14, alignItems: 'center' },
  buttonText: { fontWeight: '900', fontSize: 16 },
});
