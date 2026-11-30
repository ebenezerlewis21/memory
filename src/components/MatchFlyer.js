import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text } from 'react-native';

// `flight` is { id, from: {x, y}, to: {x, y} } in the parent's coordinate space.
export function MatchFlyer({ flight }) {
  const progress = useRef(new Animated.Value(0)).current;
  const [active, setActive] = useState(null);

  useEffect(() => {
    if (!flight) return;
    setActive(flight);
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 650,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setActive(null);
    });
  }, [flight?.id]);

  if (!active) return null;

  const { from, to } = active;
  return (
    <Animated.Text
      pointerEvents="none"
      style={[
        styles.token,
        {
          left: from.x - 18,
          top: from.y - 18,
          opacity: progress.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, to.x - from.x] }) },
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, to.y - from.y] }) },
            { scale: progress.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.6, 1.6, 0.8] }) },
          ],
        },
      ]}
    >
      ⭐
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  token: { position: 'absolute', width: 36, height: 36, fontSize: 30, textAlign: 'center', zIndex: 60, elevation: 60 },
});
