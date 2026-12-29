import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Appbar, Avatar, Badge, Button, Card, Menu, Surface, Text } from 'react-native-paper';
import { EmptyStateView } from '../../components/common/EmptyStateView';
import { SkeletonList } from '../../components/common/SkeletonList';
import { StatusChip } from '../../components/common/StatusChip';
import { useAuth } from '../../context/AuthContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError } from '../../services/apiClient';
import { applicationService } from '../../services/applicationService';
import { jobService } from '../../services/jobService';
import { COLORS } from '../../theme/theme';

/**
 * SCR-E03: ApplicantListScreen (Tab 2: Ứng viên – Wireframe Spec 1.3C)
 * Menu chọn lọc theo từng Tin tuyển dụng, Card ứng viên (gắn Badge cam "Ưu tiên" cho hồ sơ trả phí nằm trên đầu,
 * hiển thị số sao đã chấm & StatusChip). Bấm vào mở SCR-E04: ApplicantEvaluateScreen.
 */
export function ApplicantListScreen({ route, navigation }) {
  const { showSnackbar } = useAuth();
  const { horizontalPadding, centeredContentStyle } = useResponsive();

  const [jobs, setJobs] = useState([]);
  const [selectedJob, setSelectedJob] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);

  const [applicants, setApplicants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadApplicantsForJob = useCallback(
    async (jobObj) => {
      if (!jobObj) {
        setApplicants([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const data = await applicationService.getJobApplicants(jobObj.id);
        setApplicants(data.results || data || []);
      } catch (err) {
        showSnackbar(extractApiError(err, 'Không thể tải danh sách ứng viên.'), true);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showSnackbar]
  );

  const loadEmployerJobs = useCallback(async () => {
    try {
      const data = await jobService.listEmployerJobs();
      const list = data.results || data || [];
      setJobs(list);

      const paramJobId = route.params?.jobId;
      let target = null;
      if (paramJobId) {
        target = list.find((j) => j.id === paramJobId) || list[0] || null;
      } else if (selectedJob) {
        target = list.find((j) => j.id === selectedJob.id) || list[0] || null;
      } else {
        target = list[0] || null;
      }
      setSelectedJob(target);
      await loadApplicantsForJob(target);
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể tải danh sách tin tuyển dụng.'), true);
      setLoading(false);
    }
  }, [route.params?.jobId, selectedJob?.id, loadApplicantsForJob, showSnackbar]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', loadEmployerJobs);
    loadEmployerJobs();
    return unsub;
  }, [navigation, route.params?.jobId]);

  const handleSelectJob = (jobObj) => {
    setMenuVisible(false);
    setSelectedJob(jobObj);
    loadApplicantsForJob(jobObj);
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.Content
          title="Hồ sơ Ứng viên"
          subtitle={`${applicants.length} hồ sơ đã nộp`}
          titleStyle={styles.appbarTitle}
          subtitleStyle={styles.appbarSub}
        />
      </Appbar.Header>

      {/* Job Picker Menu Bar */}
      <Surface style={[styles.pickerBar, centeredContentStyle]} elevation={1}>
        <View style={[styles.pickerInner, { paddingHorizontal: horizontalPadding }]}>
          <Text variant="labelMedium" style={{ color: COLORS.inkMuted, fontWeight: '600' }}>
            Lọc theo tin tuyển dụng:
          </Text>
          <Menu
            visible={menuVisible}
            onDismiss={() => setMenuVisible(false)}
            anchor={
              <Button
                mode="outlined"
                icon="chevron-down"
                contentStyle={{ flexDirection: 'row-reverse' }}
                onPress={() => setMenuVisible(true)}
                disabled={jobs.length === 0}
                style={styles.pickerBtn}
              >
                {selectedJob ? selectedJob.title : 'Chưa có tin tuyển dụng'}
              </Button>
            }
          >
            {jobs.map((j) => (
              <Menu.Item
                key={j.id}
                title={`${j.title} (${j.application_count || 0})`}
                leadingIcon={selectedJob?.id === j.id ? 'check' : undefined}
                onPress={() => handleSelectJob(j)}
              />
            ))}
          </Menu>
        </View>
      </Surface>

      <View style={[styles.flex, centeredContentStyle]}>
        {loading ? (
          <SkeletonList count={4} />
        ) : (
          <FlatList
            data={applicants}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingVertical: 10, paddingBottom: 24 }}
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadApplicantsForJob(selectedJob);
            }}
            renderItem={({ item }) => {
              const isPriority = Boolean(item.candidate_is_priority);
              return (
                <Card
                  mode="elevated"
                  style={[styles.card, isPriority && styles.priorityCard]}
                  onPress={() =>
                    navigation.navigate('ApplicantEvaluate', {
                      application: item,
                      jobTitle: selectedJob?.title || item.job_title,
                    })
                  }
                >
                  <Card.Content>
                    <View style={styles.topRow}>
                      {item.candidate_avatar_url ? (
                        <Avatar.Image size={46} source={{ uri: item.candidate_avatar_url }} />
                      ) : (
                        <Avatar.Text
                          size={46}
                          label={(item.candidate_name || 'UV').slice(0, 2).toUpperCase()}
                          style={{ backgroundColor: COLORS.primarySoft }}
                          color={COLORS.primary}
                        />
                      )}
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.nameLine}>
                          <Text variant="titleMedium" style={styles.name} numberOfLines={1}>
                            {item.candidate_name || item.candidate_username}
                          </Text>
                          {isPriority && <Badge style={styles.priorityBadge}>Ưu tiên</Badge>}
                        </View>
                        <Text variant="bodySmall" style={{ color: COLORS.inkMuted }} numberOfLines={1}>
                          {item.candidate_email}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.footerRow}>
                      <StatusChip status={item.status} />
                      <View style={styles.scoreWrap}>
                        <Text variant="labelMedium" style={styles.scoreText}>
                          {item.rating_score ? `★ ${item.rating_score}/5` : 'Chưa chấm điểm'}
                        </Text>
                        <Text variant="labelSmall" style={{ color: COLORS.primary, fontWeight: '700' }}>
                          Đánh giá →
                        </Text>
                      </View>
                    </View>
                  </Card.Content>
                </Card>
              );
            }}
            ListEmptyComponent={
              <EmptyStateView
                icon="account-search-outline"
                title={selectedJob ? 'Chưa có ứng viên nào nộp hồ sơ' : 'Bạn chưa đăng tin tuyển dụng'}
                subtitle={
                  selectedJob
                    ? 'Hãy đẩy tin nổi bật để tiếp cận nhiều ứng viên chất lượng hơn.'
                    : 'Đăng tin tuyển dụng ở tab Tin đăng để bắt đầu nhận hồ sơ ứng viên.'
                }
              />
            }
          />
        )}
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
  pickerBar: { backgroundColor: COLORS.surface, paddingVertical: 10 },
  pickerInner: { gap: 6 },
  pickerBtn: { borderRadius: 10, borderColor: COLORS.borderStrong, alignSelf: 'stretch' },
  card: { marginVertical: 6, backgroundColor: COLORS.surface, borderRadius: 12 },
  priorityCard: {
    backgroundColor: COLORS.surfaceWarm,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.featured,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nameLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  name: { flex: 1, fontWeight: '700', color: COLORS.ink },
  priorityBadge: {
    backgroundColor: COLORS.featured,
    color: '#FFFFFF',
    fontWeight: '700',
    paddingHorizontal: 7,
  },
  footerRow: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EDF2F7',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  scoreWrap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  scoreText: { color: COLORS.featured, fontWeight: '700' },
});
