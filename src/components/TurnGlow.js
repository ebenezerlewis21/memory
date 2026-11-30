import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

const PUFF = 16;
const STEP = 14;
const OUT = PUFF / 2;

// Puff centers sit just outside the card edges so nothing overlaps the card itself.
function edgePuffs(width, height) {
  const puffs = [];
  for (let x = -OUT; x <= width + OUT; x += STEP) {
    puffs.push({ x, y: -OUT }, { x, y: height + OUT });
  }
  for (let y = STEP - OUT; y < height + OUT; y += STEP) {
    puffs.push({ x: -OUT, y }, { x: width + OUT, y });
  }
  return puffs;
}

export function TurnGlow({ color = '#facc15' }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const puffs = size.width ? edgePuffs(size.width, size.height) : [];

  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(event) => setSize(event.nativeEvent.layout)}
    >
      {puffs.map((puff, index) => {
        const alternate = index % 2 === 1;
        return (
          <Animated.View
            key={index}
            style={[
              styles.puff,
              {
                backgroundColor: color,
                left: puff.x - PUFF / 2,
                top: puff.y - PUFF / 2,
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: alternate ? [0.95, 0.3] : [0.3, 0.95] }),
                transform: [{
                  scale: pulse.interpolate({ inputRange: [0, 1], outputRange: alternate ? [1.15, 0.85] : [0.85, 1.15] }),
                }],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  puff: { position: 'absolute', width: PUFF, height: PUFF, borderRadius: PUFF / 2 },
});
