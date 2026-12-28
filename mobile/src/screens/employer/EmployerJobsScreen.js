import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Appbar, Banner, FAB } from 'react-native-paper';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyStateView } from '../../components/common/EmptyStateView';
import { JobCard } from '../../components/common/JobCard';
import { NotificationBell } from '../../components/common/NotificationBell';
import { SkeletonList } from '../../components/common/SkeletonList';
import { useAuth } from '../../context/AuthContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError } from '../../services/apiClient';
import { jobService } from '../../services/jobService';
import { COLORS } from '../../theme/theme';

/**
 * SCR-E01: EmployerJobsScreen (Tab 1: Tin đăng – Wireframe Spec 1.3C)
 * Banner (vàng nếu PENDING, đỏ kèm lý do nếu REJECTED),
 * JobCard (roleMode='employer', thống kê số ứng viên + nút Đẩy tin nổi bật + Menu Sửa/Xóa),
 * FAB ("+ Đăng tin") disabled={!isApproved}.
 */
export function EmployerJobsScreen({ navigation }) {
  const { user, refreshProfile, showSnackbar } = useAuth();
  const { jobColumns, horizontalPadding, centeredContentStyle } = useResponsive();

  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const ep = user?.employer_profile || {};
  const approvalStatus = ep.approval_status || user?.approval_status || 'PENDING';
  const isApproved = approvalStatus === 'APPROVED';

  const loadJobs = useCallback(async () => {
    try {
      const data = await jobService.listEmployerJobs();
      setJobs(data.results || data || []);
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể tải danh sách tin tuyển dụng.'), true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showSnackbar]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', () => {
      refreshProfile().catch(() => {});
      loadJobs();
    });
    loadJobs();
    return unsub;
  }, [navigation, refreshProfile, loadJobs]);

  const handleCardAction = (action, job) => {
    if (action === 'edit') {
      navigation.navigate('JobForm', { job });
    } else if (action === 'delete') {
      setDeleteTarget(job);
    } else if (action === 'applicants') {
      navigation.navigate('ApplicantsTab', { jobId: job.id });
    } else if (action === 'boost') {
      navigation.navigate('Payment', {
        packageType: 'FEATURED_JOB',
        targetJobId: job.id,
        targetJobTitle: job.title,
        title: 'Đẩy tin tuyển dụng nổi bật',
      });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await jobService.deleteEmployerJob(deleteTarget.id);
      setDeleteTarget(null);
      showSnackbar('Đã xóa tin tuyển dụng.');
      loadJobs();
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể xóa tin tuyển dụng.'), true);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.Content
          title="Quản lý Tin đăng"
          subtitle={`${ep.company_name || 'Nhà tuyển dụng'} · ${jobs.length} tin`}
          titleStyle={styles.appbarTitle}
          subtitleStyle={styles.appbarSub}
        />
        <NotificationBell navigation={navigation} />
      </Appbar.Header>

      {approvalStatus === 'PENDING' && (
        <Banner
          visible
          icon="clock-alert-outline"
          style={styles.pendingBanner}
          actions={[{ label: 'Kiểm tra lại', onPress: () => refreshProfile() }]}
        >
          Tài khoản doanh nghiệp đang chờ Quản trị viên xác minh. Chức năng đăng tin sẽ tự mở ngay sau khi được duyệt.
        </Banner>
      )}

      {approvalStatus === 'REJECTED' && (
        <Banner
          visible
          icon="alert-circle-outline"
          style={styles.rejectedBanner}
          actions={[
            {
              label: 'Cập nhật & Gửi duyệt lại',
              onPress: () => navigation.navigate('EmployerProfileTab'),
            },
          ]}
        >
          Hồ sơ doanh nghiệp bị từ chối: "{ep.rejection_reason || 'Chưa đạt yêu cầu xác minh'}". Vui lòng cập nhật hồ sơ để gửi duyệt lại.
        </Banner>
      )}

      <View style={[styles.flex, centeredContentStyle]}>
        {loading ? (
          <SkeletonList count={4} />
        ) : (
          <FlatList
            key={`emp-jobs-${jobColumns}`}
            data={jobs}
            numColumns={jobColumns}
            keyExtractor={(item) => String(item.id)}
            columnWrapperStyle={jobColumns > 1 ? styles.columnWrap : undefined}
            contentContainerStyle={{
              paddingHorizontal: horizontalPadding,
              paddingTop: 8,
              paddingBottom: 92,
            }}
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              refreshProfile().catch(() => {});
              loadJobs();
            }}
            renderItem={({ item }) => (
              <View style={jobColumns > 1 ? styles.gridItem : undefined}>
                <JobCard
                  job={item}
                  roleMode="employer"
                  onPress={() => navigation.navigate('ApplicantsTab', { jobId: item.id })}
                  onActionPress={handleCardAction}
                />
              </View>
            )}
            ListEmptyComponent={
              <EmptyStateView
                icon="briefcase-plus-outline"
                title="Chưa có tin tuyển dụng nào"
                subtitle={
                  isApproved
                    ? 'Nhấn nút "+ Đăng tin" ở góc phải dưới để đăng tin tuyển dụng đầu tiên.'
                    : 'Tài khoản cần được Admin phê duyệt trước khi tạo tin tuyển dụng.'
                }
                actionLabel={isApproved ? 'Đăng tin ngay' : undefined}
                onAction={isApproved ? () => navigation.navigate('JobForm') : undefined}
              />
            }
          />
        )}
      </View>

      <FAB
        icon="plus"
        label="Đăng tin"
        disabled={!isApproved}
        color="#FFFFFF"
        style={[styles.fab, !isApproved && styles.fabDisabled]}
        onPress={() => navigation.navigate('JobForm')}
      />

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Xác nhận xóa tin tuyển dụng"
        message={`Bạn có chắc chắn muốn xóa tin "${deleteTarget?.title}"? Hành động này không thể hoàn tác.`}
        confirmLabel="Xóa tin"
        confirmColor={COLORS.error}
        loading={deleting}
        onDismiss={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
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
  pendingBanner: { backgroundColor: COLORS.featuredSoft },
  rejectedBanner: { backgroundColor: COLORS.errorSoft },
  columnWrap: { gap: 12 },
  gridItem: { flex: 1 },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    backgroundColor: COLORS.primary,
    borderRadius: 16,
  },
  fabDisabled: {
    backgroundColor: COLORS.borderStrong,
  },
});
