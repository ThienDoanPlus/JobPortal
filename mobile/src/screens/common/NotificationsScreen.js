import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Appbar, Badge, Button, Card, Text } from 'react-native-paper';
import { EmptyStateView } from '../../components/common/EmptyStateView';
import { useRealtime } from '../../context/RealtimeContext';
import { useResponsive } from '../../hooks/useResponsive';
import { COLORS } from '../../theme/theme';

const ICON_BY_TYPE = {
  EMPLOYER_VERIFIED: { icon: 'shield-check-outline', color: COLORS.success },
  NEW_APPLICATION: { icon: 'file-account-outline', color: COLORS.primary },
  APPLICATION_UPDATED: { icon: 'star-circle-outline', color: COLORS.featured },
  PAYMENT_UPDATED: { icon: 'cash-check', color: COLORS.secondary },
};

export function NotificationsScreen({ navigation }) {
  const { firebaseReady, notifications, unreadCount, markAsRead, markAllAsRead } = useRealtime();
  const { horizontalPadding, centeredContentStyle } = useResponsive();

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction color="#FFFFFF" onPress={() => navigation.goBack()} />
        <Appbar.Content
          title="Thông báo Realtime"
          subtitle={unreadCount > 0 ? `${unreadCount} chưa đọc` : 'Đã cập nhật mới nhất'}
          titleStyle={styles.appbarTitle}
          subtitleStyle={styles.appbarSub}
        />
        {unreadCount > 0 && (
          <Button compact textColor="#FFFFFF" onPress={markAllAsRead}>
            Đọc tất cả
          </Button>
        )}
      </Appbar.Header>

      <View style={[styles.flex, centeredContentStyle]}>
        <FlatList
          data={notifications}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingVertical: 10, paddingBottom: 24 }}
          renderItem={({ item }) => {
            const meta = ICON_BY_TYPE[item.type] || { icon: 'bell-ring-outline', color: COLORS.primary };
            return (
              <Card
                mode="elevated"
                style={[styles.card, !item.is_read && styles.unreadCard]}
                onPress={() => markAsRead(item.id)}
              >
                <Card.Content style={styles.row}>
                  <View style={[styles.iconBox, { backgroundColor: `${meta.color}18` }]}>
                    <MaterialCommunityIcons name={meta.icon} size={22} color={meta.color} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.titleRow}>
                      <Text variant="titleSmall" style={styles.title} numberOfLines={2}>
                        {item.title}
                      </Text>
                      {!item.is_read && <Badge size={10} style={styles.dot} />}
                    </View>
                    <Text variant="bodySmall" style={styles.body}>
                      {item.body}
                    </Text>
                    {item.created_at_iso ? (
                      <Text variant="labelSmall" style={styles.time}>
                        {String(item.created_at_iso).replace('T', ' ').slice(0, 16)}
                      </Text>
                    ) : null}
                  </View>
                </Card.Content>
              </Card>
            );
          }}
          ListEmptyComponent={
            <EmptyStateView
              icon="bell-check-outline"
              title="Chưa có thông báo nào"
              subtitle={
                firebaseReady
                  ? 'Mọi cập nhật duyệt hồ sơ, ứng tuyển và thanh toán sẽ hiển thị tức thì tại đây.'
                  : 'Hãy cấu hình Firebase trong .env và mobile/.env (xem docs/FIREBASE_REALTIME_DESIGN.md) để bật thông báo realtime.'
              }
            />
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  appbar: { backgroundColor: COLORS.primary },
  appbarTitle: { color: '#FFFFFF', fontWeight: '700' },
  appbarSub: { color: '#BBDEFB' },
  card: { marginVertical: 5, backgroundColor: COLORS.surface, borderRadius: 12 },
  unreadCard: {
    backgroundColor: COLORS.primarySoft,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.primary,
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontWeight: '700', color: COLORS.ink },
  dot: { backgroundColor: COLORS.featured },
  body: { color: COLORS.inkBody, marginTop: 3, lineHeight: 19 },
  time: { color: COLORS.inkMuted, marginTop: 6 },
});
