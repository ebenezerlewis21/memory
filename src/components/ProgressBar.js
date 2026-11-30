import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

export function ProgressBar({ progress, color, trackColor, startLabel, endLabel, labelColor, delay = 0 }) {
  const value = useRef(new Animated.Value(progress)).current;

  useEffect(() => {
    Animated.timing(value, { toValue: progress, duration: 450, delay, useNativeDriver: false }).start();
  }, [progress, value]);

  return (
    <View style={styles.row}>
      {startLabel !== undefined ? <Text style={[styles.label, { color: labelColor }]}>{startLabel}</Text> : null}
      <View style={[styles.track, { backgroundColor: trackColor }]}>
        <Animated.View
          style={[
            styles.fill,
            {
              backgroundColor: color,
              width: value.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'], extrapolate: 'clamp' }),
            },
          ]}
        />
      </View>
      {endLabel !== undefined ? <Text style={[styles.label, { color: labelColor }]}>{endLabel}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 4 },
  label: { fontSize: 10, fontWeight: '800' },
  track: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
});
