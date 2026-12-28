import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { COLORS } from '../../theme/theme';

export function SkeletonList({ count = 5 }) {
  const opacity = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.88, duration: 650, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.35, duration: 650, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <View style={styles.container}>
      {Array.from({ length: count }).map((_, idx) => (
        <Animated.View key={idx} style={[styles.card, { opacity }]}>
          <View style={styles.row}>
            <View style={styles.avatar} />
            <View style={styles.lines}>
              <View style={styles.titleLine} />
              <View style={styles.subLine} />
            </View>
          </View>
          <View style={styles.chipsRow}>
            <View style={[styles.chip, { backgroundColor: COLORS.secondarySoft }]} />
            <View style={styles.chip} />
            <View style={styles.chip} />
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 14, paddingTop: 10 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#E2E8F0' },
  lines: { flex: 1, gap: 8 },
  titleLine: { height: 16, width: '80%', borderRadius: 6, backgroundColor: '#E2E8F0' },
  subLine: { height: 12, width: '48%', borderRadius: 6, backgroundColor: '#EDF2F7' },
  chipsRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  chip: { height: 26, width: 86, borderRadius: 6, backgroundColor: '#EDF2F7' },
});
