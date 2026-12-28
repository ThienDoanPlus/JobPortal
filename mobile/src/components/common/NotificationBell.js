import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Appbar, Badge } from 'react-native-paper';
import { useRealtime } from '../../context/RealtimeContext';
import { COLORS } from '../../theme/theme';

export function NotificationBell({ navigation }) {
  const { unreadCount } = useRealtime();

  return (
    <View style={styles.wrap}>
      <Appbar.Action
        icon="bell-outline"
        color="#FFFFFF"
        onPress={() => navigation.navigate('Notifications')}
      />
      {unreadCount > 0 && (
        <Badge size={18} style={styles.badge}>
          {unreadCount > 99 ? '99+' : unreadCount}
        </Badge>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: COLORS.featured,
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
