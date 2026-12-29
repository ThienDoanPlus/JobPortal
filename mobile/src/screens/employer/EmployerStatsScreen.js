import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { BarChart } from 'react-native-chart-kit';
import { Appbar, Button, Card, DataTable, Menu, SegmentedButtons, Text } from 'react-native-paper';
import { EmptyStateView } from '../../components/common/EmptyStateView';
import { SkeletonList } from '../../components/common/SkeletonList';
import { useAuth } from '../../context/AuthContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError } from '../../services/apiClient';
import { statsService } from '../../services/statsService';
import { COLORS } from '../../theme/theme';

const YEARS = [2024, 2025, 2026, 2027];

/**
 * SCR-E05: EmployerStatsScreen (Tab 3: Thống kê – Wireframe Spec 1.3C)
 * SegmentedButtons (Tháng / Quý / Năm), Menu chọn Năm, 3 Card KPI (Tổng hồ sơ, Điểm TB chất lượng,
 * Hiệu quả TB/tin), Biểu đồ cột (react-native-chart-kit), DataTable Top 5 tin hiệu quả.
 */
export function EmployerStatsScreen({ navigation }) {
  const { showSnackbar } = useAuth();
  const { width, isTablet, horizontalPadding, centeredContentStyle } = useResponsive();

  const [period, setPeriod] = useState('month');
  const [year, setYear] = useState(new Date().getFullYear());
  const [yearMenuVisible, setYearMenuVisible] = useState(false);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(
    async (p = period, y = year) => {
      setLoading(true);
      try {
        const data = await statsService.getEmployerStats(p, y);
        setStats(data);
      } catch (err) {
        showSnackbar(extractApiError(err, 'Không thể tải báo cáo thống kê NTD.'), true);
      } finally {
        setLoading(false);
      }
    },
    [period, year, showSnackbar]
  );

  useEffect(() => {
    const unsub = navigation.addListener('focus', () => loadStats(period, year));
    loadStats(period, year);
    return unsub;
  }, [navigation, period, year]);

  const series = stats?.applications_series || [];
  const chartLabels = series.map((item) => {
    const b = String(item.bucket || '');
    if (period === 'month') return `T${b.slice(-2)}`;
    if (period === 'quarter') return b.slice(-2);
    return b;
  });
  const chartValues = series.map((item) => Number(item.count || 0));

  const containerWidth = isTablet ? Math.min(width, 1080) : width;
  const chartWidth = Math.max(280, containerWidth - horizontalPadding * 2 - 32);

  const quality = stats?.candidate_quality || {};
  const effectiveness = stats?.posting_effectiveness || {};
  const topJobs = effectiveness.top_5_jobs || [];

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.Content
          title="Thống kê Tuyển dụng"
          subtitle={`Kỳ ${period === 'month' ? 'Tháng' : period === 'quarter' ? 'Quý' : 'Năm'}${period !== 'year' ? ` · ${year}` : ''}`}
          titleStyle={styles.appbarTitle}
          subtitleStyle={styles.appbarSub}
        />
        {period !== 'year' && (
          <Menu
            visible={yearMenuVisible}
            onDismiss={() => setYearMenuVisible(false)}
            anchor={
              <Button
                compact
                mode="contained-tonal"
                icon="calendar"
                onPress={() => setYearMenuVisible(true)}
                style={{ marginRight: 8 }}
              >
                {year}
              </Button>
            }
          >
            {YEARS.map((y) => (
              <Menu.Item
                key={y}
                title={`Năm ${y}`}
                leadingIcon={y === year ? 'check' : undefined}
                onPress={() => {
                  setYearMenuVisible(false);
                  setYear(y);
                }}
              />
            ))}
          </Menu>
        )}
      </Appbar.Header>

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          centeredContentStyle,
          { paddingHorizontal: horizontalPadding },
        ]}
      >
        <SegmentedButtons
          value={period}
          onValueChange={setPeriod}
          buttons={[
            { value: 'month', label: 'Tháng' },
            { value: 'quarter', label: 'Quý' },
            { value: 'year', label: 'Năm' },
          ]}
          style={styles.segment}
        />

        {loading ? (
          <SkeletonList count={3} />
        ) : !stats ? (
          <EmptyStateView
            icon="chart-bar"
            title="Chưa có dữ liệu thống kê"
            subtitle="Dữ liệu sẽ tự động cập nhật khi có ứng viên nộp hồ sơ vào các tin tuyển dụng của bạn."
          />
        ) : (
          <>
            {/* 3 KPI Cards (Wireframe Spec SCR-E05) */}
            <View style={styles.kpiRow}>
              <Card mode="elevated" style={styles.kpiCard}>
                <Card.Content style={styles.kpiContent}>
                  <Text variant="labelSmall" style={styles.kpiLabel}>
                    Tổng hồ sơ
                  </Text>
                  <Text variant="headlineSmall" style={[styles.kpiVal, { color: COLORS.primary }]}>
                    {stats.total_applications || 0}
                  </Text>
                  <Text variant="labelSmall" style={styles.kpiSub}>
                    Trúng tuyển: {quality.offered_count || 0} ({quality.offered_rate_pct || 0}%)
                  </Text>
                </Card.Content>
              </Card>

              <Card mode="elevated" style={styles.kpiCard}>
                <Card.Content style={styles.kpiContent}>
                  <Text variant="labelSmall" style={styles.kpiLabel}>
                    Điểm TB chất lượng
                  </Text>
                  <Text variant="headlineSmall" style={[styles.kpiVal, { color: COLORS.featured }]}>
                    {quality.avg_rating_score != null ? `${quality.avg_rating_score}/5` : '—'}
                  </Text>
                  <Text variant="labelSmall" style={styles.kpiSub}>
                    ≥4★: {quality.high_quality_rate_pct || 0}% ({quality.rated_count || 0} chấm)
                  </Text>
                </Card.Content>
              </Card>

              <Card mode="elevated" style={styles.kpiCard}>
                <Card.Content style={styles.kpiContent}>
                  <Text variant="labelSmall" style={styles.kpiLabel}>
                    Hiệu quả TB/tin
                  </Text>
                  <Text variant="headlineSmall" style={[styles.kpiVal, { color: COLORS.secondary }]}>
                    {effectiveness.avg_applications_per_job ?? 0}
                  </Text>
                  <Text variant="labelSmall" style={styles.kpiSub}>
                    Trên {effectiveness.total_jobs || 0} tin đăng
                  </Text>
                </Card.Content>
              </Card>
            </View>

            {/* BarChart (react-native-chart-kit) */}
            <Card mode="elevated" style={styles.chartCard}>
              <Card.Content>
                <Text variant="titleMedium" style={styles.sectionTitle}>
                  Biểu đồ số lượng hồ sơ ứng tuyển
                </Text>
                {series.length > 0 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <BarChart
                      data={{
                        labels: chartLabels,
                        datasets: [{ data: chartValues }],
                      }}
                      width={Math.max(chartWidth, chartLabels.length * 42)}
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
                        color: (opacity = 1) => `rgba(21, 101, 192, ${opacity})`,
                        labelColor: () => COLORS.inkMuted,
                        barPercentage: 0.6,
                        propsForBackgroundLines: { stroke: COLORS.border },
                      }}
                      style={styles.chart}
                    />
                  </ScrollView>
                ) : (
                  <Text variant="bodySmall" style={{ color: COLORS.inkMuted, paddingVertical: 16 }}>
                    Chưa có hồ sơ trong kỳ thống kê này.
                  </Text>
                )}
              </Card.Content>
            </Card>

            {/* DataTable Top 5 Tin hiệu quả */}
            <Card mode="elevated" style={styles.tableCard}>
              <Card.Content style={{ paddingHorizontal: 0 }}>
                <Text variant="titleMedium" style={[styles.sectionTitle, { paddingHorizontal: 16 }]}>
                  Top 5 tin tuyển dụng hiệu quả nhất
                </Text>
                {topJobs.length === 0 ? (
                  <Text variant="bodySmall" style={{ color: COLORS.inkMuted, paddingHorizontal: 16, paddingBottom: 12 }}>
                    Chưa có tin tuyển dụng nào để xếp hạng.
                  </Text>
                ) : (
                  <DataTable>
                    <DataTable.Header>
                      <DataTable.Title style={{ flex: 2.2 }}>Vị trí</DataTable.Title>
                      <DataTable.Title numeric>Hồ sơ</DataTable.Title>
                      <DataTable.Title numeric>Điểm TB</DataTable.Title>
                    </DataTable.Header>
                    {topJobs.map((j) => (
                      <DataTable.Row key={j.id}>
                        <DataTable.Cell style={{ flex: 2.2 }}>
                          <Text numberOfLines={1} variant="bodySmall" style={{ fontWeight: '600', color: COLORS.ink }}>
                            {j.title}
                          </Text>
                        </DataTable.Cell>
                        <DataTable.Cell numeric>{j.applications_count}</DataTable.Cell>
                        <DataTable.Cell numeric>
                          {j.avg_rating_score != null ? `★ ${j.avg_rating_score}` : '—'}
                        </DataTable.Cell>
                      </DataTable.Row>
                    ))}
                  </DataTable>
                )}
              </Card.Content>
            </Card>
          </>
        )}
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
  segment: { marginBottom: 14 },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  kpiCard: { flex: 1, minWidth: 106, backgroundColor: COLORS.surface, borderRadius: 12 },
  kpiContent: { paddingVertical: 12, paddingHorizontal: 10 },
  kpiLabel: { color: COLORS.inkMuted, fontWeight: '600' },
  kpiVal: { fontWeight: '800', marginTop: 4 },
  kpiSub: { color: COLORS.inkMuted, marginTop: 4, fontSize: 10.5 },
  chartCard: { backgroundColor: COLORS.surface, borderRadius: 14, marginBottom: 14 },
  sectionTitle: { fontWeight: '700', color: COLORS.ink, marginBottom: 10 },
  chart: { borderRadius: 10, marginVertical: 4 },
  tableCard: { backgroundColor: COLORS.surface, borderRadius: 14, overflow: 'hidden' },
});
