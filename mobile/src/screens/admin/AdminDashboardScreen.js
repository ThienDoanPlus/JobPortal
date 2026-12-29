import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { BarChart } from 'react-native-chart-kit';
import {
  Appbar,
  Button,
  Card,
  Chip,
  SegmentedButtons,
  Text,
} from 'react-native-paper';
import { DatePickerField } from '../../components/common/DatePickerField';
import { NotificationBell } from '../../components/common/NotificationBell';
import { SkeletonList } from '../../components/common/SkeletonList';
import { useAuth } from '../../context/AuthContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError, getAccessToken } from '../../services/apiClient';
import { jobService } from '../../services/jobService';
import { statsService } from '../../services/statsService';
import { COLORS, formatVnd } from '../../theme/theme';

const METRICS = [
  { key: 'REVENUE', label: 'Doanh thu' },
  { key: 'JOBS', label: 'Tin đăng' },
  { key: 'CANDIDATES', label: 'Ứng viên' },
];

const PAYMENT_METHODS = ['ALL', 'CASH', 'MOMO', 'STRIPE', 'PAYPAL', 'ZALOPAY'];

/**
 * SCR-A01: AdminDashboardScreen (Tab 1: Tổng quan – Wireframe Spec 1.3D)
 * Lưới 2x2 Card KPI (Tổng Tin, Ứng viên, NTD, Doanh thu),
 * Khung Tùy biến báo cáo (Từ–Đến, SegmentedButtons Tháng/Quý/Năm, Chip Chỉ số/Ngành/Phương thức TT),
 * Biểu đồ BarChart + Button "Xuất CSV" / "Xuất Excel" (expo-file-system + expo-sharing).
 */
export function AdminDashboardScreen({ navigation }) {
  const { logout, showSnackbar } = useAuth();
  const { width, isTablet, kpiCardWidth, horizontalPadding, centeredContentStyle } = useResponsive();

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [groupBy, setGroupBy] = useState('MONTH');
  const [metric, setMetric] = useState('REVENUE');
  const [categoryId, setCategoryId] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('ALL');

  const [categories, setCategories] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const buildParams = useCallback(() => {
    const params = { group_by: groupBy, metric };
    if (fromDate.trim()) params.from = fromDate.trim();
    if (toDate.trim()) params.to = toDate.trim();
    if (metric === 'JOBS' && categoryId) params.category = String(categoryId);
    if (metric === 'REVENUE' && paymentMethod !== 'ALL') params.payment_method = paymentMethod;
    return params;
  }, [fromDate, toDate, groupBy, metric, categoryId, paymentMethod]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const data = await statsService.getAdminCustomReport(buildParams());
      setReport(data);
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể tải báo cáo quản trị.'), true);
    } finally {
      setLoading(false);
    }
  }, [buildParams, showSnackbar]);

  useEffect(() => {
    jobService.getCategories().then((cats) => setCategories(cats || [])).catch(() => {});
  }, []);

  useEffect(() => {
    const unsub = navigation.addListener('focus', loadReport);
    loadReport();
    return unsub;
  }, [navigation, loadReport]);

  const handleExport = async (format) => {
    setExporting(true);
    try {
      const token = await getAccessToken();
      const url = statsService.getAdminReportExportUrl(buildParams(), format);
      const ext = format === 'xlsx' ? 'xlsx' : 'csv';
      const fileUri = `${FileSystem.cacheDirectory}jobportal_report_${metric.toLowerCase()}_${Date.now()}.${ext}`;

      const downloadRes = await FileSystem.downloadAsync(url, fileUri, {
        headers: {
          Authorization: token ? `Bearer ${token}` : '',
          'ngrok-skip-browser-warning': 'true',
        },
      });

      if (downloadRes.status !== 200) {
        throw new Error(`HTTP ${downloadRes.status}`);
      }

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(downloadRes.uri, {
          mimeType:
            format === 'xlsx'
              ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
              : 'text/csv',
          dialogTitle: `Chia sẻ báo cáo (${ext.toUpperCase()})`,
        });
      } else {
        showSnackbar(`Đã tải file báo cáo vào bộ nhớ đệm: ${ext.toUpperCase()}`);
      }
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể xuất file báo cáo.'), true);
    } finally {
      setExporting(false);
    }
  };

  const kpis = report?.kpis || {};
  const series = report?.series || [];
  const chartLabels = series.map((s) => String(s.bucket || ''));
  const chartValues = series.map((s) =>
    metric === 'REVENUE' ? Math.round(Number(s.value || 0) / 1000) : Number(s.value || 0)
  );

  const containerWidth = isTablet ? Math.min(width, 1080) : width;
  const chartWidth = Math.max(280, containerWidth - horizontalPadding * 2 - 32);

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.Content
          title="Admin Tổng quan"
          subtitle="Báo cáo & Thống kê tùy biến"
          titleStyle={styles.appbarTitle}
          subtitleStyle={styles.appbarSub}
        />
        <NotificationBell navigation={navigation} />
        <Appbar.Action icon="refresh" color="#FFFFFF" onPress={loadReport} />
        <Appbar.Action icon="logout" color="#FFFFFF" onPress={logout} />
      </Appbar.Header>

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          centeredContentStyle,
          { paddingHorizontal: horizontalPadding },
        ]}
      >
        {/* 2x2 KPI Grid */}
        <View style={styles.kpiGrid}>
          <Card mode="elevated" style={[styles.kpiCard, { width: kpiCardWidth }]}>
            <Card.Content>
              <Text variant="labelSmall" style={styles.kpiLabel}>
                Tổng Tin tuyển dụng
              </Text>
              <Text variant="headlineSmall" style={[styles.kpiVal, { color: COLORS.primary }]}>
                {kpis.total_jobs ?? 0}
              </Text>
            </Card.Content>
          </Card>

          <Card mode="elevated" style={[styles.kpiCard, { width: kpiCardWidth }]}>
            <Card.Content>
              <Text variant="labelSmall" style={styles.kpiLabel}>
                Tổng Ứng viên
              </Text>
              <Text variant="headlineSmall" style={[styles.kpiVal, { color: COLORS.secondary }]}>
                {kpis.total_candidates ?? 0}
              </Text>
            </Card.Content>
          </Card>

          <Card mode="elevated" style={[styles.kpiCard, { width: kpiCardWidth }]}>
            <Card.Content>
              <Text variant="labelSmall" style={styles.kpiLabel}>
                NTD đã duyệt
              </Text>
              <Text variant="headlineSmall" style={[styles.kpiVal, { color: COLORS.featured }]}>
                {kpis.approved_employers ?? 0}
              </Text>
            </Card.Content>
          </Card>

          <Card mode="elevated" style={[styles.kpiCard, { width: kpiCardWidth }]}>
            <Card.Content>
              <Text variant="labelSmall" style={styles.kpiLabel}>
                Tổng Doanh thu
              </Text>
              <Text variant="titleMedium" style={[styles.kpiVal, { color: COLORS.success }]}>
                {formatVnd(kpis.total_revenue ?? 0)}
              </Text>
            </Card.Content>
          </Card>
        </View>

        {/* Custom Report Filter Card */}
        <Card mode="elevated" style={styles.card}>
          <Card.Content>
            <Text variant="titleMedium" style={styles.sectionTitle}>
              Tùy biến báo cáo (BR-43)
            </Text>

            <View style={styles.dateRow}>
              <DatePickerField
                label="Từ ngày"
                value={fromDate}
                onChange={setFromDate}
                clearable
                style={styles.half}
              />
              <DatePickerField
                label="Đến ngày"
                value={toDate}
                onChange={setToDate}
                clearable
                style={styles.half}
              />
            </View>

            <Text variant="labelMedium" style={styles.filterLabel}>
              Chu kỳ gom nhóm
            </Text>
            <SegmentedButtons
              value={groupBy}
              onValueChange={setGroupBy}
              density="small"
              buttons={[
                { value: 'MONTH', label: 'Tháng' },
                { value: 'QUARTER', label: 'Quý' },
                { value: 'YEAR', label: 'Năm' },
              ]}
              style={{ marginBottom: 12 }}
            />

            <Text variant="labelMedium" style={styles.filterLabel}>
              Chỉ số thống kê
            </Text>
            <View style={styles.chipWrap}>
              {METRICS.map((m) => (
                <Chip
                  key={m.key}
                  selected={metric === m.key}
                  showSelectedCheck
                  onPress={() => setMetric(m.key)}
                  style={metric === m.key ? styles.chipSelected : styles.chip}
                >
                  {m.label}
                </Chip>
              ))}
            </View>

            {metric === 'JOBS' && categories.length > 0 && (
              <>
                <Text variant="labelMedium" style={styles.filterLabel}>
                  Lọc theo Ngành nghề
                </Text>
                <View style={styles.chipWrap}>
                  <Chip
                    selected={!categoryId}
                    onPress={() => setCategoryId(null)}
                    style={!categoryId ? styles.chipSelected : styles.chip}
                  >
                    Tất cả
                  </Chip>
                  {categories.map((cat) => (
                    <Chip
                      key={cat.id}
                      selected={categoryId === cat.id}
                      onPress={() => setCategoryId(categoryId === cat.id ? null : cat.id)}
                      style={categoryId === cat.id ? styles.chipSelected : styles.chip}
                    >
                      {cat.name}
                    </Chip>
                  ))}
                </View>
              </>
            )}

            {metric === 'REVENUE' && (
              <>
                <Text variant="labelMedium" style={styles.filterLabel}>
                  Phương thức thanh toán
                </Text>
                <View style={styles.chipWrap}>
                  {PAYMENT_METHODS.map((pm) => (
                    <Chip
                      key={pm}
                      selected={paymentMethod === pm}
                      onPress={() => setPaymentMethod(pm)}
                      style={paymentMethod === pm ? styles.chipSelected : styles.chip}
                    >
                      {pm === 'ALL' ? 'Tất cả' : pm}
                    </Chip>
                  ))}
                </View>
              </>
            )}

            <View style={styles.actionRow}>
              <Button mode="contained" icon="chart-areaspline" onPress={loadReport} style={{ flex: 1 }}>
                Lọc báo cáo
              </Button>
            </View>
            <View style={styles.exportRow}>
              <Button
                mode="outlined"
                icon="file-delimited-outline"
                loading={exporting}
                disabled={exporting}
                onPress={() => handleExport('csv')}
                style={{ flex: 1 }}
              >
                Xuất CSV
              </Button>
              <Button
                mode="contained-tonal"
                icon="microsoft-excel"
                loading={exporting}
                disabled={exporting}
                onPress={() => handleExport('xlsx')}
                style={{ flex: 1 }}
              >
                Xuất Excel
              </Button>
            </View>
          </Card.Content>
        </Card>

        {/* Chart Card */}
        {loading ? (
          <SkeletonList count={2} />
        ) : (
          <Card mode="elevated" style={styles.card}>
            <Card.Content>
              <Text variant="titleMedium" style={styles.sectionTitle}>
                Biểu đồ {METRICS.find((m) => m.key === metric)?.label}
                {metric === 'REVENUE' ? ' (nghìn VNĐ)' : ''}
              </Text>
              <Text variant="bodySmall" style={{ color: COLORS.inkMuted, marginBottom: 10 }}>
                Tổng trong kỳ lọc:{' '}
                <Text style={{ fontWeight: '800', color: COLORS.primary }}>
                  {metric === 'REVENUE'
                    ? formatVnd(report?.series_total || 0)
                    : `${report?.series_total || 0}`}
                </Text>
              </Text>
              {series.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <BarChart
                    data={{
                      labels: chartLabels,
                      datasets: [{ data: chartValues }],
                    }}
                    width={Math.max(chartWidth, chartLabels.length * 56)}
                    height={220}
                    fromZero
                    showValuesOnTopOfBars
                    yAxisLabel=""
                    yAxisSuffix=""
                    chartConfig={{
                      backgroundColor: COLORS.surface,
                      backgroundGradientFrom: COLORS.surface,
                      backgroundGradientTo: COLORS.surface,
                      decimalPlaces: 0,
                      color: (opacity = 1) =>
                        metric === 'REVENUE'
                          ? `rgba(46, 125, 50, ${opacity})`
                          : `rgba(21, 101, 192, ${opacity})`,
                      labelColor: () => COLORS.inkMuted,
                      barPercentage: 0.6,
                      propsForBackgroundLines: { stroke: COLORS.border },
                    }}
                    style={{ borderRadius: 10 }}
                  />
                </ScrollView>
              ) : (
                <Text variant="bodySmall" style={{ color: COLORS.inkMuted, paddingVertical: 14 }}>
                  Chưa có dữ liệu phát sinh trong khoảng thời gian đã chọn.
                </Text>
              )}
            </Card.Content>
          </Card>
        )}

        <Button
          mode="outlined"
          icon="logout"
          textColor={COLORS.error}
          onPress={logout}
          style={styles.logoutBtn}
        >
          Đăng xuất tài khoản Admin
        </Button>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  appbar: { backgroundColor: COLORS.primary },
  appbarTitle: { color: '#FFFFFF', fontWeight: '700' },
  appbarSub: { color: '#BBDEFB' },
  scroll: { paddingVertical: 14, paddingBottom: 32 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, marginBottom: 14 },
  kpiCard: { backgroundColor: COLORS.surface, borderRadius: 12 },
  kpiLabel: { color: COLORS.inkMuted, fontWeight: '600' },
  kpiVal: { fontWeight: '800', marginTop: 4 },
  card: { backgroundColor: COLORS.surface, borderRadius: 14, marginBottom: 14 },
  sectionTitle: { fontWeight: '700', color: COLORS.ink, marginBottom: 10 },
  dateRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  half: { flex: 1 },
  input: { backgroundColor: COLORS.surface },
  filterLabel: { color: COLORS.primary, fontWeight: '700', marginTop: 6, marginBottom: 6 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  chip: { backgroundColor: COLORS.background },
  chipSelected: { backgroundColor: COLORS.primarySoft },
  actionRow: { flexDirection: 'row', marginTop: 10 },
  exportRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  logoutBtn: { marginTop: 4, borderRadius: 10, borderColor: COLORS.error },
});
