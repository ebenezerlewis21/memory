import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { playSound } from '../utils/feedback';

const LEVELS = {
  2: { text: 'WOW', color: '#facc15', depth: '#b45309' },
  3: { text: 'AWESOME', color: '#22d3ee', depth: '#0e7490' },
  4: { text: 'PERFECT', color: '#f472b6', depth: '#9d174d' },
};

const LONGEST_WORD = Math.max(...Object.values(LEVELS).map((level) => level.text.length));
const DEPTH_STEPS = [6, 5, 4, 3, 2, 1];

// `streak` is { id, count }; a new id triggers the overlay.
export function StreakOverlay({ streak, soundEnabled }) {
  const [shown, setShown] = useState(null);
  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef(null);

  useEffect(() => {
    if (!streak || streak.count < 2) return;
    setShown(LEVELS[Math.min(streak.count, 4)]);
    playSound('money', soundEnabled);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    scale.setValue(0.4);
    opacity.setValue(1);
    Animated.spring(scale, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
    hideTimer.current = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }).start(() => setShown(null));
    }, 1100);
  }, [streak?.id]);

  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);

  const { width: screenWidth } = useWindowDimensions();
  const fontSize = Math.min(96, Math.floor((screenWidth - 16) / (LONGEST_WORD * 0.66))) - 20;

  if (!shown) return null;

  return (
    <Animated.View style={[styles.backdrop, { opacity }]} pointerEvents="none">
      <Animated.View style={{ transform: [{ translateY: -270 }, { scale }, { rotate: '-4deg' }] }}>
        <View>
          {DEPTH_STEPS.map((step) => (
            <Text
              key={step}
              style={[styles.text, styles.layer, { fontSize, color: shown.depth, top: step, left: step }]}
            >
              {shown.text}
            </Text>
          ))}
          <Text style={[styles.text, { fontSize, color: shown.color }]}>{shown.text}</Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
    elevation: 50,
  },
  text: {
    fontSize: 56,
    fontWeight: '900',
    letterSpacing: 2,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.6)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 10,
  },
  layer: { position: 'absolute' },
});
