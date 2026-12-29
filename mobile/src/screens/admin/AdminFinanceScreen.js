import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { Appbar, Button, Card, Chip, Text } from 'react-native-paper';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyStateView } from '../../components/common/EmptyStateView';
import { SkeletonList } from '../../components/common/SkeletonList';
import { StatusChip } from '../../components/common/StatusChip';
import { useAuth } from '../../context/AuthContext';
import { useResponsive } from '../../hooks/useResponsive';
import { adminService } from '../../services/adminService';
import { extractApiError } from '../../services/apiClient';
import { paymentService } from '../../services/paymentService';
import { COLORS, formatVnd } from '../../theme/theme';

const FILTERS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'CASH_PENDING', label: 'Chờ duyệt tiền mặt' },
  { key: 'SUCCESS', label: 'Thành công' },
  { key: 'FAILED', label: 'Thất bại' },
];

/**
 * SCR-A04: AdminFinanceScreen (Tab 4: Tài chính – Wireframe Spec 1.3D)
 * Chip lọc (Tất cả / Chờ duyệt tiền mặt / Thành công / Thất bại),
 * Card giao dịch: transaction_code, phương thức, số tiền, nút "Xác nhận đã thu tiền"
 * (chỉ hiện với CASH + PENDING) -> ConfirmDialog đối soát số tiền -> Kích hoạt ngay gói dịch vụ.
 */
export function AdminFinanceScreen({ navigation }) {
  const { logout, showSnackbar } = useAuth();
  const { horizontalPadding, centeredContentStyle } = useResponsive();

  const [filter, setFilter] = useState('ALL');
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirming, setConfirming] = useState(false);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (filter === 'CASH_PENDING') {
        params.payment_method = 'CASH';
        params.status = 'PENDING';
      } else if (filter === 'SUCCESS') {
        params.status = 'SUCCESS';
      } else if (filter === 'FAILED') {
        params.status = 'FAILED';
      }
      const res = await paymentService.listTransactions(params);
      setTransactions(res.results || res || []);
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể tải lịch sử giao dịch.'), true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter, showSnackbar]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', loadTransactions);
    loadTransactions();
    return unsub;
  }, [navigation, loadTransactions]);

  const handleConfirmCash = async () => {
    if (!confirmTarget) return;
    setConfirming(true);
    try {
      await adminService.confirmCashTransaction(
        confirmTarget.id,
        `Admin đối soát và xác nhận thu đủ ${formatVnd(confirmTarget.amount)}`
      );
      setConfirmTarget(null);
      showSnackbar('Đã xác nhận thu tiền mặt và kích hoạt gói dịch vụ thành công!');
      loadTransactions();
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể xác nhận thanh toán tiền mặt.'), true);
    } finally {
      setConfirming(false);
    }
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.Content
          title="Tài chính & Giao dịch"
          subtitle={`${transactions.length} bản ghi Transaction Log`}
          titleStyle={styles.appbarTitle}
          subtitleStyle={styles.appbarSub}
        />
        <Appbar.Action icon="logout" color="#FFFFFF" onPress={logout} />
      </Appbar.Header>

      <View style={[styles.filterBar, centeredContentStyle]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: horizontalPadding, gap: 8 }}
        >
          {FILTERS.map((f) => (
            <Chip
              key={f.key}
              selected={filter === f.key}
              showSelectedCheck
              onPress={() => setFilter(f.key)}
              style={filter === f.key ? styles.chipActive : styles.chip}
              textStyle={filter === f.key ? styles.chipActiveText : undefined}
            >
              {f.label}
            </Chip>
          ))}
        </ScrollView>
      </View>

      <View style={[styles.flex, centeredContentStyle]}>
        {loading ? (
          <SkeletonList count={4} />
        ) : (
          <FlatList
            data={transactions}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingBottom: 24 }}
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadTransactions();
            }}
            renderItem={({ item }) => {
              const canConfirmCash = item.payment_method === 'CASH' && item.status === 'PENDING';
              return (
                <Card mode="elevated" style={[styles.card, canConfirmCash && styles.cashPendingCard]}>
                  <Card.Content>
                    <View style={styles.topRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text variant="titleSmall" style={styles.code}>
                          {item.transaction_code}
                        </Text>
                        <Text variant="bodySmall" style={styles.meta}>
                          {item.package_name} · Người mua: {item.username || `User #${item.user}`}
                        </Text>
                      </View>
                      <StatusChip status={item.status} />
                    </View>

                    <View style={styles.amountRow}>
                      <Chip compact icon="credit-card-outline" style={styles.methodChip}>
                        {item.payment_method}
                      </Chip>
                      <Text variant="titleMedium" style={styles.amount}>
                        {formatVnd(item.amount)}
                      </Text>
                    </View>

                    <Text variant="labelSmall" style={styles.date}>
                      Thời gian: {(item.created_at || '').replace('T', ' ').slice(0, 16)}
                    </Text>

                    {canConfirmCash && (
                      <Button
                        mode="contained"
                        buttonColor={COLORS.success}
                        icon="cash-check"
                        onPress={() => setConfirmTarget(item)}
                        style={{ marginTop: 12, borderRadius: 10 }}
                      >
                        Xác nhận đã thu tiền
                      </Button>
                    )}
                  </Card.Content>
                </Card>
              );
            }}
            ListEmptyComponent={
              <EmptyStateView
                icon="receipt-text-outline"
                title="Không có giao dịch nào"
                subtitle="Mọi giao dịch thanh toán (Tiền mặt, MoMo, Stripe, PayPal, ZaloPay) sẽ hiển thị minh bạch tại đây."
              />
            }
          />
        )}
      </View>

      {/* Cash Verification Dialog (BR-17) */}
      <ConfirmDialog
        visible={Boolean(confirmTarget)}
        title="Đối soát thanh toán Tiền mặt"
        message={`Xác nhận đã thu đủ số tiền ${formatVnd(confirmTarget?.amount)} cho mã đơn hàng ${confirmTarget?.transaction_code}?\n\nHệ thống sẽ lập tức kích hoạt gói "${confirmTarget?.package_name}" cho người dùng.`}
        confirmLabel="Xác nhận & Kích hoạt"
        confirmColor={COLORS.success}
        loading={confirming}
        onDismiss={() => setConfirmTarget(null)}
        onConfirm={handleConfirmCash}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  appbar: { backgroundColor: COLORS.primary },
  appbarTitle: { color: '#FFFFFF', fontWeight: '700' },
  appbarSub: { color: '#BBDEFB' },
  filterBar: { paddingVertical: 10 },
  chip: { backgroundColor: COLORS.surface },
  chipActive: { backgroundColor: COLORS.primarySoft },
  chipActiveText: { color: COLORS.primaryDark, fontWeight: '700' },
  card: { marginVertical: 6, backgroundColor: COLORS.surface, borderRadius: 12 },
  cashPendingCard: {
    borderLeftWidth: 4,
    borderLeftColor: COLORS.featured,
    backgroundColor: COLORS.surfaceWarm,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  code: { fontWeight: '800', color: COLORS.primary },
  meta: { color: COLORS.inkMuted, marginTop: 3 },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  methodChip: { backgroundColor: '#F1F5F9' },
  amount: { fontWeight: '800', color: COLORS.secondaryDark },
  date: { color: COLORS.inkMuted, marginTop: 6 },
});
