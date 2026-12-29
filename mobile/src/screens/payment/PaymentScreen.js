import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Appbar,
  Button,
  Card,
  Divider,
  RadioButton,
  Surface,
  Text,
} from 'react-native-paper';
import { EmptyStateView } from '../../components/common/EmptyStateView';
import { StatusChip } from '../../components/common/StatusChip';
import { useAuth } from '../../context/AuthContext';
import { useRealtime } from '../../context/RealtimeContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError } from '../../services/apiClient';
import { paymentService } from '../../services/paymentService';
import { realtimeService } from '../../services/realtimeService';
import { COLORS, formatVnd } from '../../theme/theme';

const PAYMENT_METHODS = [
  { value: 'CASH', label: 'Tiền mặt trực tiếp (Admin xác nhận)', icon: 'cash-multiple' },
  { value: 'MOMO', label: 'Ví điện tử MoMo (Sandbox)', icon: 'wallet-outline' },
  { value: 'STRIPE', label: 'Thẻ quốc tế Stripe (Sandbox)', icon: 'credit-card-outline' },
  { value: 'PAYPAL', label: 'Cổng thanh toán PayPal (Sandbox)', icon: 'alpha-p-circle-outline' },
  { value: 'ZALOPAY', label: 'Ví ZaloPay (Sandbox)', icon: 'qrcode-scan' },
];

/**
 * SCR-PAY01: PaymentScreen (Dùng chung NTD & Ứng viên – Wireframe Spec 1.3D)
 * Card chọn Gói dịch vụ, RadioButton.Group 5 phương thức (CASH, MOMO, STRIPE, PAYPAL, ZALOPAY),
 * Online -> mở expo-web-browser tới payment_url & tự kiểm tra lại trạng thái khi quay về App;
 * Cash -> hiện màn hình mã đơn hàng chờ Admin duyệt.
 */
export function PaymentScreen({ route, navigation }) {
  const { packageType = 'PRIORITY_PROFILE', targetJobId = null, targetJobTitle = '', title = 'Thanh toán dịch vụ' } =
    route.params || {};
  const { refreshProfile, showSnackbar } = useAuth();
  const { firebaseReady } = useRealtime();
  const { horizontalPadding, centeredFormStyle } = useResponsive();

  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPackageId, setSelectedPackageId] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [submitting, setSubmitting] = useState(false);
  const [resultTxn, setResultTxn] = useState(null);

  const loadPackages = useCallback(async () => {
    setLoading(true);
    try {
      const data = await paymentService.listPackages(packageType);
      const list = data.results || data || [];
      setPackages(list);
      if (list.length > 0) {
        setSelectedPackageId(list[0].id);
      }
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể tải danh sách gói dịch vụ.'), true);
    } finally {
      setLoading(false);
    }
  }, [packageType, showSnackbar]);

  useEffect(() => {
    loadPackages();
  }, [loadPackages]);

  // Feature 3: Realtime payment status sync via Firebase Firestore payments/{transaction_code}
  useEffect(() => {
    if (!firebaseReady || !resultTxn?.transaction_code) return undefined;
    return realtimeService.subscribePaymentStatus(resultTxn.transaction_code, (liveData) => {
      setResultTxn((prev) => {
        if (!prev) return prev;
        const prevStatus = prev.status;
        const nextStatus = liveData.status || prevStatus;
        if (prevStatus !== nextStatus) {
          if (nextStatus === 'SUCCESS') {
            refreshProfile().catch(() => {});
            showSnackbar('Giao dịch đã xác nhận thành công! Gói dịch vụ đã kích hoạt realtime.');
          } else if (nextStatus === 'FAILED' || nextStatus === 'CANCELLED') {
            showSnackbar(`Giao dịch đã cập nhật trạng thái: ${nextStatus}`, true);
          }
        }
        return { ...prev, status: nextStatus };
      });
    });
  }, [firebaseReady, resultTxn?.transaction_code, refreshProfile, showSnackbar]);

  const checkTransactionStatus = async (txnCode) => {
    try {
      const res = await paymentService.listTransactions();
      const list = res.results || res || [];
      const found = list.find((t) => t.transaction_code === txnCode);
      if (found) {
        setResultTxn(found);
        if (found.status === 'SUCCESS') {
          await refreshProfile().catch(() => {});
          showSnackbar('Thanh toán thành công! Gói dịch vụ đã được kích hoạt.');
        } else if (found.status === 'PENDING') {
          showSnackbar('Giao dịch đang chờ xử lý / xác nhận.');
        } else {
          showSnackbar(`Trạng thái giao dịch: ${found.status}`, true);
        }
      }
    } catch {
      // Ignore refresh failure
    }
  };

  const handlePay = async () => {
    if (!selectedPackageId) {
      showSnackbar('Vui lòng chọn một gói dịch vụ.', true);
      return;
    }

    const payload = {
      package_id: selectedPackageId,
      payment_method: paymentMethod,
    };
    if (targetJobId) {
      payload.target_job_id = targetJobId;
    }

    setSubmitting(true);
    try {
      const res = await paymentService.createPayment(payload);
      const txn = res.transaction || res;
      setResultTxn(txn);

      if (paymentMethod === 'CASH') {
        showSnackbar('Đã tạo đơn hàng Tiền mặt. Vui lòng chờ Admin xác nhận!');
      } else if (res.payment_url) {
        await WebBrowser.openBrowserAsync(res.payment_url);
        // Auto-recheck status upon returning to app (Wireframe Spec SCR-PAY01)
        await checkTransactionStatus(txn.transaction_code);
      } else {
        showSnackbar('Đã tạo giao dịch. Kiểm tra trạng thái trong lịch sử giao dịch.');
      }
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể khởi tạo giao dịch thanh toán.'), true);
    } finally {
      setSubmitting(false);
    }
  };

  const selectedPackage = packages.find((p) => p.id === selectedPackageId);

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction color="#FFFFFF" onPress={() => navigation.goBack()} />
        <Appbar.Content title={title} titleStyle={styles.appbarTitle} />
      </Appbar.Header>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : resultTxn ? (
        /* Order Receipt / Cash Pending Screen */
        <ScrollView contentContainerStyle={[styles.scroll, { paddingHorizontal: horizontalPadding }]}>
          <Surface style={[styles.receiptCard, centeredFormStyle]} elevation={2}>
            <View style={styles.receiptIconWrap}>
              <MaterialCommunityIcons
                name={resultTxn.status === 'SUCCESS' ? 'check-circle' : 'clock-check-outline'}
                size={52}
                color={resultTxn.status === 'SUCCESS' ? COLORS.success : COLORS.featured}
              />
            </View>
            <Text variant="titleLarge" style={styles.receiptTitle}>
              {resultTxn.status === 'SUCCESS'
                ? 'Kích hoạt gói thành công!'
                : resultTxn.payment_method === 'CASH'
                ? 'Đơn hàng Tiền mặt đã tạo'
                : 'Đã ghi nhận giao dịch'}
            </Text>
            <Text variant="bodyMedium" style={styles.receiptSub}>
              {resultTxn.payment_method === 'CASH'
                ? 'Vui lòng cung cấp mã đơn hàng dưới đây cho Quản trị viên để xác nhận đã thu tiền và kích hoạt gói dịch vụ.'
                : 'Hệ thống đã lưu Transaction Log. Bạn có thể kiểm tra lại trạng thái bất cứ lúc nào.'}
            </Text>

            <View style={styles.codeBox}>
              <Text variant="labelSmall" style={{ color: COLORS.inkMuted }}>
                MÃ ĐƠN HÀNG (TRANSACTION CODE)
              </Text>
              <Text variant="headlineSmall" style={styles.codeValue}>
                {resultTxn.transaction_code}
              </Text>
              <View style={{ marginTop: 8 }}>
                <StatusChip status={resultTxn.status} />
              </View>
            </View>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Gói dịch vụ:</Text>
              <Text style={styles.summaryValue}>{resultTxn.package_name || selectedPackage?.name}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Phương thức:</Text>
              <Text style={styles.summaryValue}>{resultTxn.payment_method}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Số tiền:</Text>
              <Text style={[styles.summaryValue, { color: COLORS.secondaryDark }]}>
                {formatVnd(resultTxn.amount || selectedPackage?.price)}
              </Text>
            </View>

            <Button
              mode="outlined"
              icon="refresh"
              onPress={() => checkTransactionStatus(resultTxn.transaction_code)}
              style={{ marginTop: 18, borderRadius: 10 }}
            >
              Kiểm tra lại trạng thái giao dịch
            </Button>
            <Button
              mode="contained"
              onPress={() => navigation.goBack()}
              style={{ marginTop: 10, borderRadius: 10 }}
            >
              Hoàn tất & Quay lại
            </Button>
          </Surface>
        </ScrollView>
      ) : packages.length === 0 ? (
        <View style={styles.center}>
          <EmptyStateView
            icon="package-variant-remove"
            title="Chưa có gói dịch vụ nào khả dụng"
            subtitle="Vui lòng liên hệ Quản trị viên để cấu hình Gói dịch vụ trong Master Data."
            actionLabel="Quay lại"
            onAction={() => navigation.goBack()}
          />
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.scroll, { paddingHorizontal: horizontalPadding }]}>
          <View style={centeredFormStyle}>
            {targetJobTitle ? (
              <Surface style={styles.targetBanner} elevation={1}>
                <MaterialCommunityIcons name="fire" size={20} color={COLORS.featured} />
                <Text variant="bodyMedium" style={{ flex: 1, color: COLORS.ink, fontWeight: '600' }}>
                  Tin áp dụng: {targetJobTitle}
                </Text>
              </Surface>
            ) : null}

            <Text variant="titleMedium" style={styles.sectionTitle}>
              1. Chọn gói dịch vụ
            </Text>
            {packages.map((pkg) => {
              const selected = pkg.id === selectedPackageId;
              return (
                <Card
                  key={pkg.id}
                  mode="elevated"
                  onPress={() => setSelectedPackageId(pkg.id)}
                  style={[styles.pkgCard, selected && styles.pkgCardSelected]}
                >
                  <Card.Content style={styles.pkgContent}>
                    <View style={{ flex: 1 }}>
                      <Text variant="titleSmall" style={styles.pkgName}>
                        {pkg.name}
                      </Text>
                      <Text variant="bodySmall" style={{ color: COLORS.inkMuted, marginTop: 3 }}>
                        Thời hạn: {pkg.duration_days} ngày · {pkg.description || 'Kích hoạt ưu tiên ngay sau khi thanh toán'}
                      </Text>
                    </View>
                    <Text variant="titleMedium" style={styles.pkgPrice}>
                      {formatVnd(pkg.price)}
                    </Text>
                  </Card.Content>
                </Card>
              );
            })}

            <Text variant="titleMedium" style={[styles.sectionTitle, { marginTop: 18 }]}>
              2. Chọn phương thức thanh toán
            </Text>
            <Card mode="elevated" style={styles.methodCard}>
              <RadioButton.Group value={paymentMethod} onValueChange={setPaymentMethod}>
                {PAYMENT_METHODS.map((m, idx) => (
                  <View key={m.value}>
                    <RadioButton.Item
                      label={m.label}
                      value={m.value}
                      color={COLORS.primary}
                      labelStyle={{ fontSize: 14, color: COLORS.ink }}
                    />
                    {idx < PAYMENT_METHODS.length - 1 && <Divider />}
                  </View>
                ))}
              </RadioButton.Group>
            </Card>

            <Button
              mode="contained"
              icon="shield-check-outline"
              loading={submitting}
              disabled={submitting}
              onPress={handlePay}
              contentStyle={{ paddingVertical: 6 }}
              style={styles.payBtn}
            >
              Thanh toán {selectedPackage ? formatVnd(selectedPackage.price) : ''}
            </Button>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  appbar: { backgroundColor: COLORS.primary },
  appbarTitle: { color: '#FFFFFF', fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingVertical: 16, paddingBottom: 36 },
  targetBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.featuredSoft,
    padding: 12,
    borderRadius: 12,
    marginBottom: 14,
  },
  sectionTitle: { fontWeight: '700', color: COLORS.primary, marginBottom: 10 },
  pkgCard: {
    marginBottom: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  pkgCardSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  pkgContent: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pkgName: { fontWeight: '700', color: COLORS.ink },
  pkgPrice: { fontWeight: '800', color: COLORS.secondaryDark },
  methodCard: { backgroundColor: COLORS.surface, borderRadius: 12, overflow: 'hidden' },
  payBtn: { marginTop: 20, borderRadius: 10 },
  receiptCard: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 20 },
  receiptIconWrap: { alignItems: 'center', marginBottom: 10 },
  receiptTitle: { fontWeight: '800', color: COLORS.ink, textAlign: 'center' },
  receiptSub: { color: COLORS.inkMuted, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  codeBox: {
    marginVertical: 18,
    padding: 16,
    borderRadius: 12,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  codeValue: { fontWeight: '800', color: COLORS.primary, marginTop: 4, letterSpacing: 1 },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  summaryLabel: { color: COLORS.inkMuted },
  summaryValue: { fontWeight: '700', color: COLORS.ink },
});
