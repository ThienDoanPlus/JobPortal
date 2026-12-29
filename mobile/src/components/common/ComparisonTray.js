import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Button, Surface, Text } from 'react-native-paper';
import { useCompare } from '../../context/CompareContext';
import { useResponsive } from '../../hooks/useResponsive';
import { COLORS } from '../../theme/theme';

export function ComparisonTray({ onOpenCompare }) {
  const { selectedJobs, clearCompare } = useCompare();
  const { isCompact, isTablet, horizontalPadding } = useResponsive();
  const translateY = useRef(new Animated.Value(140)).current;

  useEffect(() => {
    Animated.spring(translateY, {
      toValue: selectedJobs.length > 0 ? 0 : 140,
      useNativeDriver: true,
      friction: 8,
    }).start();
  }, [selectedJobs.length, translateY]);

  if (selectedJobs.length === 0) return null;

  return (
    <Animated.View
      style={[
        styles.wrapper,
        { left: horizontalPadding, right: horizontalPadding, transform: [{ translateY }] },
      ]}
    >
      <Surface style={[styles.tray, isTablet && styles.trayTablet]} elevation={5}>
        {!isCompact && (
          <View style={styles.iconBox}>
            <MaterialCommunityIcons name="scale-balance" size={20} color="#FFFFFF" />
          </View>
        )}
        <View style={styles.info}>
          <Text variant="labelLarge" numberOfLines={1} style={styles.title}>
            {selectedJobs.length}/3 — Ngành {selectedJobs[0]?.category_name}
          </Text>
          <Text variant="bodySmall" numberOfLines={1} style={styles.sub}>
            {selectedJobs.map((j) => j.title).join(' · ')}
          </Text>
        </View>
        <View style={styles.actions}>
          <Button compact mode="text" textColor="#BBDEFB" onPress={clearCompare}>
            Xóa
          </Button>
          <Button
            compact
            mode="contained"
            buttonColor={COLORS.featured}
            disabled={selectedJobs.length < 2}
            onPress={() => onOpenCompare(selectedJobs.map((j) => j.id))}
          >
            So sánh ngay
          </Button>
        </View>
      </Surface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'absolute', bottom: 12, alignItems: 'center' },
  tray: {
    width: '100%',
    backgroundColor: COLORS.primaryDark,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  trayTablet: { maxWidth: 680 },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  info: { flex: 1, minWidth: 0 },
  title: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  sub: { color: '#BBDEFB', marginTop: 2, fontSize: 11 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 0 },
});
