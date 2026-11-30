import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

export function AnimatedSetupIcon({ icon = '🎮' }) {
  const swing = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const swingLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(swing, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(swing, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    swingLoop.start();
    floatLoop.start();
    return () => {
      swingLoop.stop();
      floatLoop.stop();
    };
  }, [swing, float]);

  return (
    <View style={styles.wrap}>
      <Animated.Text
        style={[
          styles.icon,
          {
            transform: [
              { perspective: 400 },
              { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) },
              { rotateY: swing.interpolate({ inputRange: [0, 1], outputRange: ['-28deg', '28deg'] }) },
              { rotateZ: swing.interpolate({ inputRange: [0, 1], outputRange: ['-6deg', '6deg'] }) },
            ],
          },
        ]}
      >
        {icon}
      </Animated.Text>
      <Animated.View
        style={[
          styles.shadow,
          {
            opacity: float.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.15] }),
            transform: [{ scaleX: float.interpolate({ inputRange: [0, 1], outputRange: [1, 0.7] }) }],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', height: 76 },
  icon: {
    fontSize: 46,
    textShadowColor: 'rgba(0, 0, 0, 0.35)',
    textShadowOffset: { width: 3, height: 4 },
    textShadowRadius: 5,
  },
  shadow: { width: 44, height: 8, borderRadius: 22, backgroundColor: '#000', marginTop: 2 },
});
