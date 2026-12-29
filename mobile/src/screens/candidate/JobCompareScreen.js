import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Appbar,
  Avatar,
  Button,
  Card,
  Chip,
  DataTable,
  IconButton,
  Text,
} from 'react-native-paper';
import { EmptyStateView } from '../../components/common/EmptyStateView';
import { useAuth } from '../../context/AuthContext';
import { useCompare } from '../../context/CompareContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError } from '../../services/apiClient';
import { jobService } from '../../services/jobService';
import { COLORS, formatSalaryRange, stripHtml } from '../../theme/theme';

/**
 * SCR-C04: JobCompareScreen (Tab 2: So sánh – Wireframe Spec 1.3B)
 * Horizontal ScrollView wrapping DataTable, green Chip highlighting highest salary,
 * IconButton to remove a column, 4 fixed rows: Mức lương, Kinh nghiệm, Phúc lợi, Địa điểm.
 * Shows EmptyStateView guiding user back to Tab 1 if < 2 jobs selected.
 */
export function JobCompareScreen({ navigation }) {
  const { showSnackbar } = useAuth();
  const { selectedJobs, removeJobFromCompare, clearCompare } = useCompare();
  const { compareLabelWidth, compareJobWidth, horizontalPadding, centeredContentStyle } = useResponsive();

  const [comparedJobs, setComparedJobs] = useState([]);
  const [loading, setLoading] = useState(false);

  const selectedIdsKey = selectedJobs.map((j) => j.id).join(',');

  useEffect(() => {
    if (selectedJobs.length < 2) {
      setComparedJobs([]);
      return;
    }

    let mounted = true;
    setLoading(true);
    jobService
      .compareJobs(selectedJobs.map((j) => j.id))
      .then((data) => {
        if (mounted) {
          setComparedJobs(data.jobs || data.results || selectedJobs);
        }
      })
      .catch((err) => {
        if (mounted) {
          showSnackbar(extractApiError(err, 'Không thể đối chiếu việc làm.'), true);
          setComparedJobs(selectedJobs);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [selectedIdsKey, showSnackbar]);

  const highestSalaryMax = useMemo(
    () => Math.max(...comparedJobs.map((j) => Number(j.salary_max || 0)), 0),
    [comparedJobs]
  );

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.Content
          title="So sánh việc làm"
          subtitle={
            selectedJobs.length > 0
              ? `Ngành: ${selectedJobs[0]?.category_name} (${selectedJobs.length}/3)`
              : 'Đối chiếu 2–3 công việc cùng ngành'
          }
          titleStyle={styles.appbarTitle}
          subtitleStyle={styles.appbarSub}
        />
        {selectedJobs.length > 0 && (
          <Appbar.Action icon="delete-sweep-outline" color="#FFFFFF" onPress={clearCompare} />
        )}
      </Appbar.Header>

      {selectedJobs.length < 2 ? (
        <View style={styles.emptyWrap}>
          <EmptyStateView
            icon="scale-balance"
            title={
              selectedJobs.length === 1
                ? 'Cần chọn thêm ít nhất 1 công việc cùng ngành'
                : 'Chưa đủ việc làm để so sánh'
            }
            subtitle={
              selectedJobs.length === 1
                ? `Bạn đã chọn 1 tin thuộc ngành "${selectedJobs[0]?.category_name}". Hãy quay lại tab Việc làm và tick thêm 1–2 tin cùng ngành.`
                : 'Hãy tick chọn 2 đến 3 công việc thuộc cùng một lĩnh vực tại tab Việc làm để đối chiếu Mức lương, Kinh nghiệm, Phúc lợi và Địa điểm.'
            }
            actionLabel="Quay lại chọn việc làm"
            onAction={() => navigation.navigate('JobsTab')}
          />
        </View>
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text variant="bodySmall" style={{ marginTop: 10, color: COLORS.inkMuted }}>
            Đang tổng hợp bảng so sánh...
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            centeredContentStyle,
            { paddingHorizontal: horizontalPadding },
          ]}
        >
          <Card mode="elevated" style={styles.tableCard}>
            <ScrollView horizontal showsHorizontalScrollIndicator>
              <DataTable>
                {/* Header Row: Job Title + Company + Remove Column IconButton */}
                <DataTable.Header style={styles.headerRow}>
                  <DataTable.Title style={{ width: compareLabelWidth }}>
                    <Text style={styles.headerLabel}>Tiêu chí</Text>
                  </DataTable.Title>
                  {comparedJobs.map((job) => (
                    <View key={job.id} style={[styles.jobHeaderCol, { width: compareJobWidth }]}>
                      <View style={styles.jobHeaderTop}>
                        {job.company_logo_url ? (
                          <Avatar.Image size={30} source={{ uri: job.company_logo_url }} />
                        ) : (
                          <Avatar.Text
                            size={30}
                            label={(job.company_name || 'JP').slice(0, 2).toUpperCase()}
                            style={{ backgroundColor: COLORS.primarySoft }}
                            color={COLORS.primary}
                          />
                        )}
                        <IconButton
                          icon="close-circle-outline"
                          size={18}
                          iconColor={COLORS.error}
                          onPress={() => removeJobFromCompare(job.id)}
                          style={{ margin: 0 }}
                        />
                      </View>
                      <Text numberOfLines={2} style={styles.jobHeaderTitle}>
                        {job.title}
                      </Text>
                      <Text numberOfLines={1} style={styles.jobHeaderCompany}>
                        {job.company_name}
                      </Text>
                    </View>
                  ))}
                </DataTable.Header>

                {/* Row 1: Mức lương (Green Chip highlight for highest) */}
                <DataTable.Row style={styles.dataRow}>
                  <DataTable.Cell style={[styles.labelCell, { width: compareLabelWidth }]}>
                    <Text style={styles.rowLabel}>Mức lương</Text>
                  </DataTable.Cell>
                  {comparedJobs.map((job) => {
                    const isHighest = Number(job.salary_max || 0) === highestSalaryMax && highestSalaryMax > 0;
                    return (
                      <DataTable.Cell key={job.id} style={[styles.valueCell, { width: compareJobWidth }]}>
                        <View style={styles.cellStack}>
                          <Chip
                            compact
                            icon={isHighest ? 'trophy-outline' : 'cash'}
                            style={isHighest ? styles.bestSalaryChip : styles.normalSalaryChip}
                            textStyle={isHighest ? styles.bestSalaryText : styles.normalSalaryText}
                          >
                            {formatSalaryRange(job.salary_min, job.salary_max)}
                          </Chip>
                          {isHighest && (
                            <Text variant="labelSmall" style={styles.bestTag}>
                              Lương cao nhất
                            </Text>
                          )}
                        </View>
                      </DataTable.Cell>
                    );
                  })}
                </DataTable.Row>

                {/* Row 2: Kinh nghiệm */}
                <DataTable.Row style={styles.dataRow}>
                  <DataTable.Cell style={[styles.labelCell, { width: compareLabelWidth }]}>
                    <Text style={styles.rowLabel}>Kinh nghiệm</Text>
                  </DataTable.Cell>
                  {comparedJobs.map((job) => (
                    <DataTable.Cell key={job.id} style={[styles.valueCell, { width: compareJobWidth }]}>
                      <View style={styles.cellStack}>
                        <Text variant="bodyMedium" style={styles.cellValueBold}>
                          {job.experience_years} năm
                        </Text>
                        <Text variant="bodySmall" style={styles.cellSub} numberOfLines={3}>
                          {stripHtml(job.requirements)}
                        </Text>
                      </View>
                    </DataTable.Cell>
                  ))}
                </DataTable.Row>

                {/* Row 3: Phúc lợi */}
                <DataTable.Row style={styles.dataRow}>
                  <DataTable.Cell style={[styles.labelCell, { width: compareLabelWidth }]}>
                    <Text style={styles.rowLabel}>Phúc lợi</Text>
                  </DataTable.Cell>
                  {comparedJobs.map((job) => (
                    <DataTable.Cell key={job.id} style={[styles.valueCell, { width: compareJobWidth }]}>
                      <View style={styles.cellStack}>
                        <Text variant="bodySmall" style={styles.cellBody}>
                          {stripHtml(job.benefits) || 'Theo chính sách doanh nghiệp'}
                        </Text>
                      </View>
                    </DataTable.Cell>
                  ))}
                </DataTable.Row>

                {/* Row 4: Địa điểm */}
                <DataTable.Row style={styles.dataRow}>
                  <DataTable.Cell style={[styles.labelCell, { width: compareLabelWidth }]}>
                    <Text style={styles.rowLabel}>Địa điểm</Text>
                  </DataTable.Cell>
                  {comparedJobs.map((job) => (
                    <DataTable.Cell key={job.id} style={[styles.valueCell, { width: compareJobWidth }]}>
                      <View style={styles.cellStack}>
                        <Chip compact icon="map-marker-outline" style={{ backgroundColor: '#F1F5F9', alignSelf: 'flex-start' }}>
                          {job.location_name}
                        </Chip>
                        <Button
                          compact
                          mode="text"
                          style={{ alignSelf: 'flex-start', marginTop: 6 }}
                          onPress={() => navigation.navigate('JobDetail', { jobId: job.id })}
                        >
                          Xem chi tiết →
                        </Button>
                      </View>
                    </DataTable.Cell>
                  ))}
                </DataTable.Row>
              </DataTable>
            </ScrollView>
          </Card>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  appbar: { backgroundColor: COLORS.primary },
  appbarTitle: { color: '#FFFFFF', fontWeight: '700' },
  appbarSub: { color: '#BBDEFB' },
  emptyWrap: { flex: 1, justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingVertical: 14, paddingBottom: 32 },
  tableCard: { backgroundColor: COLORS.surface, borderRadius: 14, overflow: 'hidden' },
  headerRow: { backgroundColor: COLORS.primarySoft, minHeight: 112, paddingVertical: 8 },
  headerLabel: { fontWeight: '800', color: COLORS.primaryDark, fontSize: 13 },
  jobHeaderCol: { paddingHorizontal: 10, justifyContent: 'flex-start' },
  jobHeaderTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  jobHeaderTitle: { fontWeight: '700', color: COLORS.ink, fontSize: 13.5, marginTop: 4 },
  jobHeaderCompany: { color: COLORS.inkMuted, fontSize: 11.5, marginTop: 2 },
  dataRow: { minHeight: 74, paddingVertical: 10, alignItems: 'flex-start' },
  labelCell: { paddingHorizontal: 10, justifyContent: 'flex-start' },
  rowLabel: { fontWeight: '700', color: COLORS.ink, fontSize: 13 },
  valueCell: { paddingHorizontal: 8, justifyContent: 'flex-start' },
  cellStack: { flex: 1, alignItems: 'flex-start' },
  bestSalaryChip: { backgroundColor: COLORS.successSoft, alignSelf: 'flex-start' },
  bestSalaryText: { color: COLORS.success, fontWeight: '800', fontSize: 12 },
  normalSalaryChip: { backgroundColor: COLORS.secondarySoft, alignSelf: 'flex-start' },
  normalSalaryText: { color: COLORS.secondaryDark, fontWeight: '700', fontSize: 12 },
  bestTag: { color: COLORS.success, fontWeight: '700', marginTop: 4 },
  cellValueBold: { fontWeight: '700', color: COLORS.ink },
  cellSub: { color: COLORS.inkMuted, marginTop: 4, lineHeight: 18 },
  cellBody: { color: COLORS.inkBody, lineHeight: 19 },
});
