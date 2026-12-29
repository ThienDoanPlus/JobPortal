import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import {
  Appbar,
  Button,
  Card,
  Chip,
  Dialog,
  FAB,
  IconButton,
  Portal,
  SegmentedButtons,
  Text,
  TextInput,
} from 'react-native-paper';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyStateView } from '../../components/common/EmptyStateView';
import { JobCard } from '../../components/common/JobCard';
import { SkeletonList } from '../../components/common/SkeletonList';
import { StatusChip } from '../../components/common/StatusChip';
import { useAuth } from '../../context/AuthContext';
import { useResponsive } from '../../hooks/useResponsive';
import { adminService } from '../../services/adminService';
import { extractApiError } from '../../services/apiClient';
import { COLORS, formatVnd } from '../../theme/theme';

/**
 * SCR-A03: AdminModerationScreen (Tab 3: Kiểm duyệt – Wireframe Spec 1.3D)
 * SegmentedButtons (Tin tuyển dụng / Danh mục nền / Hồ sơ ứng tuyển).
 * Nút ẩn/hiện tin vi phạm, toggle tin nổi bật, FAB thêm Ngành nghề / Địa điểm / Gói dịch vụ.
 */
export function AdminModerationScreen({ navigation }) {
  const { logout, showSnackbar } = useAuth();
  const { horizontalPadding, centeredContentStyle } = useResponsive();

  const [subTab, setSubTab] = useState('jobs');
  const [masterType, setMasterType] = useState('categories'); // categories | locations | packages

  const [jobs, setJobs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [locations, setLocations] = useState([]);
  const [packages, setPackages] = useState([]);
  const [applications, setApplications] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Hide job reason dialog
  const [hideTarget, setHideTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  // Create / Edit Master Data Dialog (Full CRUD on Mobile)
  const [formVisible, setFormVisible] = useState(false);
  const [editingMaster, setEditingMaster] = useState(null);
  const [itemName, setItemName] = useState('');
  const [pkgType, setPkgType] = useState('FEATURED_JOB');
  const [pkgPrice, setPkgPrice] = useState('');
  const [pkgDays, setPkgDays] = useState('7');
  const [pkgDesc, setPkgDesc] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (subTab === 'jobs') {
        const res = await adminService.listAdminJobs();
        setJobs(res.results || res || []);
      } else if (subTab === 'master') {
        const [cats, locs, pkgs] = await Promise.all([
          adminService.listAdminCategories(),
          adminService.listAdminLocations(),
          adminService.listAdminPackages(),
        ]);
        setCategories(cats.results || cats || []);
        setLocations(locs.results || locs || []);
        setPackages(pkgs.results || pkgs || []);
      } else {
        const res = await adminService.listAdminApplications();
        setApplications(res.results || res || []);
      }
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể tải dữ liệu kiểm duyệt.'), true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [subTab, showSnackbar]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', loadData);
    loadData();
    return unsub;
  }, [navigation, loadData]);

  const handleJobAction = async (action, job) => {
    if (action === 'toggle_hide') {
      if (job.status === 'HIDDEN') {
        try {
          await adminService.moderateJob(job.id, { status: 'ACTIVE', hidden_reason: '' });
          showSnackbar('Đã hiển thị lại tin tuyển dụng.');
          loadData();
        } catch (err) {
          showSnackbar(extractApiError(err, 'Không thể cập nhật tin.'), true);
        }
      } else {
        setHideTarget(job);
      }
    } else if (action === 'toggle_featured') {
      try {
        await adminService.moderateJob(job.id, { is_featured: !job.is_featured });
        showSnackbar(job.is_featured ? 'Đã tắt tin nổi bật.' : 'Đã bật tin nổi bật.');
        loadData();
      } catch (err) {
        showSnackbar(extractApiError(err, 'Không thể đổi trạng thái nổi bật.'), true);
      }
    }
  };

  const confirmHideJob = async (reason) => {
    if (!hideTarget) return;
    setSaving(true);
    try {
      await adminService.moderateJob(hideTarget.id, { status: 'HIDDEN', hidden_reason: reason });
      setHideTarget(null);
      showSnackbar('Đã ẩn tin tuyển dụng vi phạm.');
      loadData();
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể ẩn tin tuyển dụng.'), true);
    } finally {
      setSaving(false);
    }
  };

  const openCreateMaster = () => {
    setEditingMaster(null);
    setItemName('');
    setPkgType('FEATURED_JOB');
    setPkgPrice('');
    setPkgDays('7');
    setPkgDesc('');
    setFormVisible(true);
  };

  const openEditMaster = (item) => {
    setEditingMaster(item);
    setItemName(item.name || '');
    if (masterType === 'packages') {
      setPkgType(item.package_type || 'FEATURED_JOB');
      setPkgPrice(String(Math.round(Number(item.price || 0))));
      setPkgDays(String(item.duration_days || 7));
      setPkgDesc(item.description || '');
    }
    setFormVisible(true);
  };

  const handleSaveMaster = async () => {
    if (!itemName.trim()) {
      showSnackbar('Vui lòng nhập tên danh mục.', true);
      return;
    }
    setSaving(true);
    try {
      if (masterType === 'categories') {
        if (editingMaster) {
          await adminService.updateCategory(editingMaster.id, { name: itemName.trim() });
        } else {
          await adminService.createCategory(itemName.trim());
        }
      } else if (masterType === 'locations') {
        if (editingMaster) {
          await adminService.updateLocation(editingMaster.id, { name: itemName.trim() });
        } else {
          await adminService.createLocation(itemName.trim());
        }
      } else {
        const pkgPayload = {
          name: itemName.trim(),
          package_type: pkgType,
          price: Number(pkgPrice) || 100000,
          duration_days: Number(pkgDays) || 7,
          description: pkgDesc.trim(),
        };
        if (editingMaster) {
          await adminService.updatePackage(editingMaster.id, pkgPayload);
        } else {
          await adminService.createPackage(pkgPayload);
        }
      }
      setFormVisible(false);
      setEditingMaster(null);
      showSnackbar(editingMaster ? 'Cập nhật danh mục thành công!' : 'Thêm danh mục mới thành công!');
      loadData();
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể lưu danh mục.'), true);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMaster = async (id) => {
    try {
      let res;
      if (masterType === 'categories') {
        res = await adminService.deleteCategory(id);
      } else if (masterType === 'locations') {
        res = await adminService.deleteLocation(id);
      } else {
        res = await adminService.deletePackage(id);
      }
      if (res?.soft_deleted) {
        showSnackbar(res.detail || 'Đã chuyển sang trạng thái ngừng hoạt động (Soft Delete BR-13).');
      } else {
        showSnackbar('Đã xóa thành công.');
      }
      loadData();
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể xóa danh mục.'), true);
    }
  };

  const masterList =
    masterType === 'categories' ? categories : masterType === 'locations' ? locations : packages;

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.Content title="Kiểm duyệt & Danh mục" titleStyle={styles.appbarTitle} />
        <Appbar.Action icon="logout" color="#FFFFFF" onPress={logout} />
      </Appbar.Header>

      <View style={[styles.topControls, centeredContentStyle, { paddingHorizontal: horizontalPadding }]}>
        <SegmentedButtons
          value={subTab}
          onValueChange={setSubTab}
          density="small"
          buttons={[
            { value: 'jobs', label: 'Tin tuyển dụng' },
            { value: 'master', label: 'Danh mục nền' },
            { value: 'applications', label: 'Hồ sơ' },
          ]}
        />

        {subTab === 'master' && (
          <View style={styles.filterRow}>
            {[
              { key: 'categories', label: `Ngành nghề (${categories.length})` },
              { key: 'locations', label: `Địa điểm (${locations.length})` },
              { key: 'packages', label: `Gói dịch vụ (${packages.length})` },
            ].map((m) => (
              <Chip
                key={m.key}
                compact
                selected={masterType === m.key}
                onPress={() => setMasterType(m.key)}
                style={masterType === m.key ? styles.chipActive : styles.chip}
              >
                {m.label}
              </Chip>
            ))}
          </View>
        )}
      </View>

      <View style={[styles.flex, centeredContentStyle]}>
        {loading ? (
          <SkeletonList count={4} />
        ) : subTab === 'jobs' ? (
          <FlatList
            data={jobs}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingBottom: 24 }}
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            renderItem={({ item }) => (
              <JobCard
                job={item}
                roleMode="admin"
                onPress={() => navigation.navigate('JobDetail', { jobId: item.id })}
                onActionPress={handleJobAction}
              />
            )}
            ListEmptyComponent={
              <EmptyStateView
                icon="briefcase-off-outline"
                title="Chưa có tin tuyển dụng nào"
                subtitle="Danh sách tin tuyển dụng toàn hệ thống sẽ hiển thị tại đây."
              />
            }
          />
        ) : subTab === 'master' ? (
          <FlatList
            data={masterList}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingBottom: 92 }}
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            renderItem={({ item }) => (
              <Card mode="elevated" style={styles.card}>
                <Card.Content style={styles.masterRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text variant="titleSmall" style={styles.title}>
                      {item.name}
                    </Text>
                    {masterType === 'packages' ? (
                      <Text variant="bodySmall" style={styles.meta}>
                        {item.package_type} · {formatVnd(item.price)} · {item.duration_days} ngày
                      </Text>
                    ) : (
                      <Text variant="bodySmall" style={styles.meta}>
                        {item.job_count != null ? `${item.job_count} tin gắn liền · ` : ''}
                        {item.is_active ? 'Đang hoạt động' : 'Ngừng hoạt động (Soft-deleted)'}
                      </Text>
                    )}
                  </View>
                  <View style={{ flexDirection: 'row' }}>
                    <IconButton
                      icon="pencil-outline"
                      iconColor={COLORS.primary}
                      onPress={() => openEditMaster(item)}
                    />
                    <IconButton
                      icon="delete-outline"
                      iconColor={COLORS.error}
                      onPress={() => handleDeleteMaster(item.id)}
                    />
                  </View>
                </Card.Content>
              </Card>
            )}
            ListEmptyComponent={
              <EmptyStateView
                icon="database-outline"
                title="Chưa có dữ liệu danh mục"
                subtitle='Bấm nút "+ Thêm" để tạo mới Ngành nghề, Địa điểm hoặc Gói dịch vụ.'
              />
            }
          />
        ) : (
          <FlatList
            data={applications}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingBottom: 24 }}
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            renderItem={({ item }) => (
              <Card mode="elevated" style={styles.card}>
                <Card.Content>
                  <View style={styles.topLine}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text variant="titleSmall" style={styles.title} numberOfLines={1}>
                        {item.candidate_name || item.candidate_username}
                      </Text>
                      <Text variant="bodySmall" style={styles.meta} numberOfLines={1}>
                        Ứng tuyển: {item.job_title} ({item.company_name})
                      </Text>
                    </View>
                    <StatusChip status={item.status} />
                  </View>
                  <Text variant="labelSmall" style={[styles.meta, { marginTop: 6 }]}>
                    Ngày nộp: {(item.applied_at || '').slice(0, 10)} · Đánh giá:{' '}
                    {item.rating_score ? `★ ${item.rating_score}/5` : 'Chưa chấm'}
                  </Text>
                </Card.Content>
              </Card>
            )}
            ListEmptyComponent={
              <EmptyStateView
                icon="file-document-outline"
                title="Chưa có hồ sơ ứng tuyển"
                subtitle="Hồ sơ ứng tuyển trên toàn hệ thống sẽ hiển thị (chỉ đọc) tại đây."
              />
            }
          />
        )}
      </View>

      {subTab === 'master' && (
        <FAB
          icon="plus"
          label="Thêm"
          color="#FFFFFF"
          style={styles.fab}
          onPress={openCreateMaster}
        />
      )}

      {/* Hide violation job dialog */}
      <ConfirmDialog
        visible={Boolean(hideTarget)}
        title="Ẩn tin tuyển dụng vi phạm"
        message={`Nhập lý do ẩn tin "${hideTarget?.title}" (BR-14):`}
        confirmLabel="Ẩn tin"
        confirmColor={COLORS.error}
        requireReason
        reasonLabel="Lý do vi phạm *"
        reasonPlaceholder="VD: Tin sai sự thật, chứa nội dung không phù hợp..."
        loading={saving}
        onDismiss={() => setHideTarget(null)}
        onConfirm={confirmHideJob}
      />

      {/* Create / Edit Master Data Dialog */}
      <Portal>
        <Dialog visible={formVisible} onDismiss={() => setFormVisible(false)} style={styles.dialog}>
          <Dialog.Title style={{ fontWeight: '700' }}>
            {editingMaster ? 'Chỉnh sửa ' : 'Thêm '}
            {masterType === 'categories' ? 'Ngành nghề' : masterType === 'locations' ? 'Địa điểm' : 'Gói dịch vụ'}
          </Dialog.Title>
          <Dialog.Content>
            <TextInput
              label="Tên *"
              mode="outlined"
              value={itemName}
              onChangeText={setItemName}
              style={styles.input}
            />
            {masterType === 'packages' && (
              <>
                <SegmentedButtons
                  value={pkgType}
                  onValueChange={setPkgType}
                  density="small"
                  buttons={[
                    { value: 'FEATURED_JOB', label: 'Tin nổi bật' },
                    { value: 'PRIORITY_PROFILE', label: 'Hồ sơ ưu tiên' },
                  ]}
                  style={{ marginBottom: 10 }}
                />
                <TextInput
                  label="Giá gói (VNĐ) *"
                  mode="outlined"
                  keyboardType="numeric"
                  placeholder="200000"
                  value={pkgPrice}
                  onChangeText={setPkgPrice}
                  style={styles.input}
                />
                <TextInput
                  label="Số ngày hiệu lực *"
                  mode="outlined"
                  keyboardType="numeric"
                  value={pkgDays}
                  onChangeText={setPkgDays}
                  style={styles.input}
                />
                <TextInput
                  label="Mô tả ngắn"
                  mode="outlined"
                  value={pkgDesc}
                  onChangeText={setPkgDesc}
                  style={styles.input}
                />
              </>
            )}
          </Dialog.Content>
          <Dialog.Actions>
            <Button textColor={COLORS.inkMuted} onPress={() => setFormVisible(false)}>
              Hủy
            </Button>
            <Button mode="contained" loading={saving} disabled={saving} onPress={handleSaveMaster}>
              {editingMaster ? 'Lưu thay đổi' : 'Tạo mới'}
            </Button>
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
  topControls: { paddingVertical: 10, gap: 10 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { backgroundColor: COLORS.surface },
  chipActive: { backgroundColor: COLORS.primarySoft },
  card: { marginVertical: 5, backgroundColor: COLORS.surface, borderRadius: 12 },
  masterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  title: { fontWeight: '700', color: COLORS.ink },
  meta: { color: COLORS.inkMuted, marginTop: 2 },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    backgroundColor: COLORS.primary,
    borderRadius: 16,
  },
  dialog: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    maxWidth: 500,
    width: '92%',
    alignSelf: 'center',
  },
  input: { marginBottom: 10, backgroundColor: COLORS.surface },
});
