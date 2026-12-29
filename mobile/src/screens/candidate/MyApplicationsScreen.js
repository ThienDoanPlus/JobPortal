import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import {
  Appbar,
  Banner,
  Button,
  Card,
  Dialog,
  Divider,
  Portal,
  Text,
} from 'react-native-paper';
import { EmptyStateView } from '../../components/common/EmptyStateView';
import { SkeletonList } from '../../components/common/SkeletonList';
import { StatusChip } from '../../components/common/StatusChip';
import { useAuth } from '../../context/AuthContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError } from '../../services/apiClient';
import { applicationService } from '../../services/applicationService';
import { COLORS } from '../../theme/theme';

const STEPS = [
  { key: 'PENDING', label: 'Mới nộp' },
  { key: 'REVIEWING', label: 'Đang xem' },
  { key: 'INTERVIEW', label: 'Phỏng vấn' },
  { key: 'FINAL', label: 'Kết quả' },
];

const getStepIndex = (status) => {
  if (status === 'PENDING') return 0;
  if (status === 'REVIEWING') return 1;
  if (status === 'INTERVIEW') return 2;
  if (status === 'OFFERED' || status === 'REJECTED') return 3;
  return 0;
};

/**
 * SCR-C05: MyApplicationsScreen (Tab 3: Đã nộp – Wireframe Spec 1.3B)
 * Card (Title, Company, Date, StatusChip), Banner quảng bá gói Hồ sơ ưu tiên (nếu chưa mua),
 * Tap item -> xem CV đã nộp và tiến độ (Mới nộp -> Đang xem -> Phỏng vấn -> Trúng tuyển/Từ chối).
 */
export function MyApplicationsScreen({ navigation }) {
  const { user, showSnackbar } = useAuth();
  const { horizontalPadding, centeredContentStyle } = useResponsive();

  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [selectedApp, setSelectedApp] = useState(null);

  const hasPriority = Boolean(user?.candidate_profile?.has_active_priority);

  const loadApplications = useCallback(async () => {
    try {
      const data = await applicationService.getMyApplications();
      setApplications(data.results || data || []);
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể tải danh sách hồ sơ đã nộp.'), true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showSnackbar]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', loadApplications);
    loadApplications();
    return unsubscribe;
  }, [navigation, loadApplications]);

  const openCv = async (url) => {
    if (!url) {
      showSnackbar('Hồ sơ chưa có liên kết CV.', true);
      return;
    }
    await WebBrowser.openBrowserAsync(url);
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.Content
          title="Hồ sơ đã nộp"
          subtitle={`${applications.length} vị trí đã ứng tuyển`}
          titleStyle={styles.appbarTitle}
          subtitleStyle={styles.appbarSub}
        />
      </Appbar.Header>

      {!hasPriority && !bannerDismissed && (
        <Banner
          visible
          icon="star-shooting"
          style={styles.banner}
          actions={[
            { label: 'Để sau', onPress: () => setBannerDismissed(true) },
            {
              label: 'Nâng cấp ngay',
              onPress: () =>
                navigation.navigate('Payment', {
                  packageType: 'PRIORITY_PROFILE',
                  title: 'Nâng cấp Hồ sơ Ưu tiên',
                }),
            },
          ]}
        >
          Nâng cấp Gói Hồ sơ Ưu tiên để hồ sơ của bạn luôn hiển thị trên đầu danh sách của Nhà tuyển dụng!
        </Banner>
      )}

      <View style={[styles.flex, centeredContentStyle]}>
        {loading ? (
          <SkeletonList count={4} />
        ) : (
          <FlatList
            data={applications}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingVertical: 10, paddingBottom: 24 }}
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadApplications();
            }}
            renderItem={({ item }) => (
              <Card mode="elevated" style={styles.card} onPress={() => setSelectedApp(item)}>
                <Card.Content>
                  <View style={styles.cardTop}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text variant="titleMedium" style={styles.jobTitle} numberOfLines={2}>
                        {item.job_title}
                      </Text>
                      <Text variant="bodySmall" style={styles.companyName}>
                        {item.company_name}
                      </Text>
                    </View>
                    <StatusChip status={item.status} />
                  </View>

                  <View style={styles.metaRow}>
                    <Text variant="labelSmall" style={styles.dateText}>
                      Ngày nộp: {(item.applied_at || '').slice(0, 10)}
                    </Text>
                    {item.rating_score ? (
                      <Text variant="labelSmall" style={styles.ratingText}>
                        ★ {item.rating_score}/5
                      </Text>
                    ) : null}
                  </View>
                </Card.Content>
              </Card>
            )}
            ListEmptyComponent={
              <EmptyStateView
                icon="file-document-outline"
                title="Bạn chưa ứng tuyển vị trí nào"
                subtitle="Khám phá hàng loạt cơ hội việc làm hấp dẫn và nộp CV ngay hôm nay."
                actionLabel="Tìm việc ngay"
                onAction={() => navigation.navigate('JobsTab')}
              />
            }
          />
        )}
      </View>

      {/* Application Progress & CV Dialog */}
      <Portal>
        <Dialog visible={Boolean(selectedApp)} onDismiss={() => setSelectedApp(null)} style={styles.dialog}>
          <Dialog.Title style={{ fontWeight: '700', color: COLORS.ink }}>
            Tiến độ xét tuyển
          </Dialog.Title>
          <Dialog.Content>
            {selectedApp && (
              <>
                <Text variant="titleSmall" style={{ fontWeight: '700', color: COLORS.primary }}>
                  {selectedApp.job_title}
                </Text>
                <Text variant="bodySmall" style={{ color: COLORS.inkMuted, marginBottom: 14 }}>
                  {selectedApp.company_name} · Nộp ngày {(selectedApp.applied_at || '').slice(0, 10)}
                </Text>

                {/* 4-Step Progress Tracker */}
                <View style={styles.progressRow}>
                  {STEPS.map((st, idx) => {
                    const currentIdx = getStepIndex(selectedApp.status);
                    const reached = idx <= currentIdx;
                    const isRejected = idx === 3 && selectedApp.status === 'REJECTED';
                    const isOffered = idx === 3 && selectedApp.status === 'OFFERED';
                    const label =
                      idx === 3
                        ? isOffered
                          ? 'Trúng tuyển'
                          : isRejected
                          ? 'Từ chối'
                          : 'Kết quả'
                        : st.label;

                    const dotColor = isRejected
                      ? COLORS.error
                      : isOffered
                      ? COLORS.success
                      : reached
                      ? COLORS.primary
                      : COLORS.borderStrong;

                    return (
                      <View key={st.key} style={styles.stepItem}>
                        <View style={[styles.stepDot, { backgroundColor: dotColor }]}>
                          <MaterialCommunityIcons
                            name={isRejected ? 'close' : reached ? 'check' : 'circle-small'}
                            size={14}
                            color="#FFFFFF"
                          />
                        </View>
                        <Text
                          variant="labelSmall"
                          style={[styles.stepLabel, reached && { color: dotColor, fontWeight: '700' }]}
                        >
                          {label}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                <Divider style={{ marginVertical: 14 }} />

                {selectedApp.cover_letter ? (
                  <View style={{ marginBottom: 10 }}>
                    <Text variant="labelMedium" style={{ fontWeight: '700', color: COLORS.ink }}>
                      Thư giới thiệu đã gửi:
                    </Text>
                    <Text variant="bodySmall" style={{ color: COLORS.inkBody, marginTop: 4 }}>
                      {selectedApp.cover_letter}
                    </Text>
                  </View>
                ) : null}

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button
                    mode="outlined"
                    icon="file-pdf-box"
                    onPress={() => openCv(selectedApp.cv_url)}
                    style={{ flex: 1 }}
                  >
                    Xem CV
                  </Button>
                  <Button
                    mode="contained"
                    icon="chat-outline"
                    onPress={() => {
                      const target = selectedApp;
                      setSelectedApp(null);
                      navigation.navigate('Chat', {
                        applicationId: target.id,
                        peerName: target.company_name,
                        jobTitle: target.job_title,
                      });
                    }}
                    style={{ flex: 1 }}
                  >
                    Nhắn tin
                  </Button>
                </View>
              </>
            )}
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setSelectedApp(null)}>Đóng</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  appbar: { backgroundColor: COLORS.primary },
  appbarTitle: { color: '#FFFFFF', fontWeight: '700' },
  appbarSub: { color: '#BBDEFB' },
  banner: { backgroundColor: COLORS.featuredSoft },
  card: { marginVertical: 6, backgroundColor: COLORS.surface, borderRadius: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  jobTitle: { fontWeight: '700', color: COLORS.ink },
  companyName: { color: COLORS.inkMuted, marginTop: 3 },
  metaRow: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#EDF2F7',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dateText: { color: COLORS.inkMuted },
  ratingText: { color: COLORS.featured, fontWeight: '700' },
  dialog: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    maxWidth: 520,
    width: '92%',
    alignSelf: 'center',
  },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  stepItem: { flex: 1, alignItems: 'center' },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  stepLabel: { textAlign: 'center', color: COLORS.inkMuted, fontSize: 11 },
});
