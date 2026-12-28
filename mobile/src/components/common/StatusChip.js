import React from 'react';
import { StyleSheet } from 'react-native';
import { Chip } from 'react-native-paper';
import { STATUS_CONFIG } from '../../theme/theme';

export function StatusChip({ status, labelOverride, compact = true, style }) {
  const cfg = STATUS_CONFIG[status] || {
    label: status || '—',
    bg: '#ECEFF1',
    color: '#37474F',
    icon: 'information-outline',
  };

  return (
    <Chip
      compact={compact}
      icon={cfg.icon}
      style={[styles.chip, { backgroundColor: cfg.bg }, style]}
      textStyle={[styles.text, { color: cfg.color }]}
    >
      {labelOverride || cfg.label}
    </Chip>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    borderRadius: 6,
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
});
