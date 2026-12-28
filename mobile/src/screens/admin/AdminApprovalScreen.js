import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import {
  Appbar,
  Avatar,
  Button,
  Card,
  Chip,
  Searchbar,
  SegmentedButtons,
  Switch,
  Text,
} from 'react-native-paper';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyStateView } from '../../components/common/EmptyStateView';
import { SkeletonList } from '../../components/common/SkeletonList';
import { StatusChip } from '../../components/common/StatusChip';
import { useAuth } from '../../context/AuthContext';
import { useResponsive } from '../../hooks/useResponsive';
import { adminService } from '../../services/adminService';
import { extractApiError } from '../../services/apiClient';
import { COLORS } from '../../theme/theme';

/**
 * SCR-A02: AdminApprovalScreen (Tab 2: Duyệt & User – Wireframe Spec 1.3D)
 * SegmentedButtons (Duyệt NTD / Quản lý User).
 * Card NTD: Logo, MST, Địa chỉ + 2 nút Duyệt (xanh) / Từ chối (đỏ -> ConfirmDialog bắt buộc nhập lý do).
 * Danh sách User có Switch Khóa/Mở khóa (không tự khóa chính mình - BR-11).
 */
export function AdminApprovalScreen({ navigation }) {
  const { user: currentUser, logout, showSnackbar } = useAuth();
  const { horizontalPadding, centeredContentStyle } = useResponsive();

  const [subTab, setSubTab] = useState('employers');
  const [empStatusFilter, setEmpStatusFilter] = useState('PENDING');
  const [employers, setEmployers] = useState([]);

  const [userSearch, setUserSearch] = useState('');
  const [users, setUsers] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [rejectTarget, setRejectTarget] = useState(null);
  const [processing, setProcessing] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (subTab === 'employers') {
        const list = await adminService.listEmployers(empStatusFilter === 'ALL' ? '' : empStatusFilter);
        setEmployers(list);
      } else {
        const list = await adminService.listUsers(userSearch.trim() ? { keyword: userSearch.trim() } : {});
        setUsers(list);
      }
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể tải dữ liệu quản trị.'), true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [subTab, empStatusFilter, userSearch, showSnackbar]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', loadData);
    loadData();
    return unsub;
  }, [navigation, loadData]);

  const handleApproveEmployer = async (emp) => {
    setProcessing(true);
    try {
      await adminService.verifyEmployer(emp.id, 'APPROVED');
      showSnackbar(`Đã phê duyệt doanh nghiệp "${emp.company_name}".`);
      loadData();
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể phê duyệt nhà tuyển dụng.'), true);
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmReject = async (reason) => {
    if (!rejectTarget) return;
    setProcessing(true);
    try {
      await adminService.verifyEmployer(rejectTarget.id, 'REJECTED', reason);
      setRejectTarget(null);
      showSnackbar(`Đã từ chối doanh nghiệp "${rejectTarget.company_name}".`);
      loadData();
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể từ chối nhà tuyển dụng.'), true);
    } finally {
      setProcessing(false);
    }
  };

  const handleToggleUser = async (targetUser) => {
    if (targetUser.id === currentUser?.id) {
      showSnackbar('Quản trị viên không thể tự khóa tài khoản của chính mình (BR-11).', true);
      return;
    }
    try {
      await adminService.toggleUserActive(targetUser.id, !targetUser.is_active);
      showSnackbar(
        targetUser.is_active
          ? `Đã khóa tài khoản @${targetUser.username}.`
          : `Đã mở khóa tài khoản @${targetUser.username}.`
      );
      loadData();
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể cập nhật trạng thái tài khoản.'), true);
    }
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.Content
          title="Duyệt NTD & Quản lý User"
          titleStyle={styles.appbarTitle}
        />
        <Appbar.Action icon="logout" color="#FFFFFF" onPress={logout} />
      </Appbar.Header>

      <View style={[styles.topControls, centeredContentStyle, { paddingHorizontal: horizontalPadding }]}>
        <SegmentedButtons
          value={subTab}
          onValueChange={setSubTab}
          buttons={[
            { value: 'employers', label: 'Duyệt NTD', icon: 'domain' },
            { value: 'users', label: 'Quản lý User', icon: 'account-group-outline' },
          ]}
        />

        {subTab === 'employers' ? (
          <View style={styles.filterRow}>
            {[
              { key: 'PENDING', label: 'Chờ duyệt' },
              { key: 'APPROVED', label: 'Đã duyệt' },
              { key: 'REJECTED', label: 'Đã từ chối' },
              { key: 'ALL', label: 'Tất cả' },
            ].map((item) => (
              <Chip
                key={item.key}
                compact
                selected={empStatusFilter === item.key}
                onPress={() => setEmpStatusFilter(item.key)}
                style={empStatusFilter === item.key ? styles.chipActive : styles.chip}
              >
                {item.label}
              </Chip>
            ))}
          </View>
        ) : (
          <Searchbar
            placeholder="Tìm username, email, họ tên..."
            value={userSearch}
            onChangeText={setUserSearch}
            onSubmitEditing={loadData}
            style={styles.searchbar}
          />
        )}
      </View>

      <View style={[styles.flex, centeredContentStyle]}>
        {loading ? (
          <SkeletonList count={4} />
        ) : subTab === 'employers' ? (
          <FlatList
            data={employers}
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
                  <View style={styles.row}>
                    {item.company_logo_url ? (
                      <Avatar.Image size={52} source={{ uri: item.company_logo_url }} />
                    ) : (
                      <Avatar.Text
                        size={52}
                        label={(item.company_name || 'DN').slice(0, 2).toUpperCase()}
                        style={{ backgroundColor: COLORS.primarySoft }}
                        color={COLORS.primary}
                      />
                    )}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.topLine}>
                        <Text variant="titleMedium" style={styles.title} numberOfLines={2}>
                          {item.company_name}
                        </Text>
                        <StatusChip status={item.approval_status} />
                      </View>
                      <Text variant="bodySmall" style={styles.meta}>
                        MST / GPKD: {item.tax_code}
                      </Text>
                      <Text variant="bodySmall" style={styles.meta} numberOfLines={2}>
                        Địa chỉ: {item.company_address}
                      </Text>
                      {item.rejection_reason ? (
                        <Text variant="bodySmall" style={{ color: COLORS.error, marginTop: 4 }}>
                          Lý do từ chối: {item.rejection_reason}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  {item.approval_status !== 'APPROVED' && (
                    <View style={styles.btnRow}>
                      <Button
                        mode="contained"
                        buttonColor={COLORS.success}
                        icon="check-circle-outline"
                        disabled={processing}
                        onPress={() => handleApproveEmployer(item)}
                        style={{ flex: 1 }}
                      >
                        Duyệt
                      </Button>
                      <Button
                        mode="contained"
                        buttonColor={COLORS.error}
                        icon="close-circle-outline"
                        disabled={processing}
                        onPress={() => setRejectTarget(item)}
                        style={{ flex: 1 }}
                      >
                        Từ chối
                      </Button>
                    </View>
                  )}
                </Card.Content>
              </Card>
            )}
            ListEmptyComponent={
              <EmptyStateView
                icon="domain-off"
                title="Không có hồ sơ Nhà tuyển dụng"
                subtitle="Không tìm thấy doanh nghiệp nào trong trạng thái lọc hiện tại."
              />
            }
          />
        ) : (
          <FlatList
            data={users}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingBottom: 24 }}
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            renderItem={({ item }) => {
              const isSelf = item.id === currentUser?.id;
              return (
                <Card mode="elevated" style={styles.card}>
                  <Card.Content style={styles.userRow}>
                    {item.avatar_url ? (
                      <Avatar.Image size={44} source={{ uri: item.avatar_url }} />
                    ) : (
                      <Avatar.Text
                        size={44}
                        label={(item.full_name || item.username || 'U').slice(0, 2).toUpperCase()}
                        style={{ backgroundColor: COLORS.primarySoft }}
                        color={COLORS.primary}
                      />
                    )}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text variant="titleSmall" style={styles.title} numberOfLines={1}>
                        {item.full_name || item.username} {isSelf ? '(Bạn)' : ''}
                      </Text>
                      <Text variant="bodySmall" style={styles.meta} numberOfLines={1}>
                        @{item.username} · {item.email}
                      </Text>
                      <View style={styles.userTags}>
                        <Chip compact style={styles.roleChip}>
                          {item.role}
                        </Chip>
                        <Text
                          variant="labelSmall"
                          style={{ color: item.is_active ? COLORS.success : COLORS.error, fontWeight: '700' }}
                        >
                          {item.is_active ? 'Đang hoạt động' : 'Đã khóa'}
                        </Text>
                      </View>
                    </View>
                    <Switch
                      value={Boolean(item.is_active)}
                      disabled={isSelf}
                      color={COLORS.primary}
                      onValueChange={() => handleToggleUser(item)}
                    />
                  </Card.Content>
                </Card>
              );
            }}
            ListEmptyComponent={
              <EmptyStateView
                icon="account-search-outline"
                title="Không tìm thấy tài khoản"
                subtitle="Thử nhập từ khóa khác để tìm kiếm người dùng."
              />
            }
          />
        )}
      </View>

      {/* Mandatory Rejection Reason Dialog (BR-10) */}
      <ConfirmDialog
        visible={Boolean(rejectTarget)}
        title="Từ chối Nhà tuyển dụng"
        message={`Nhập lý do từ chối hồ sơ doanh nghiệp "${rejectTarget?.company_name}" để NTD cập nhật lại:`}
        confirmLabel="Xác nhận từ chối"
        confirmColor={COLORS.error}
        requireReason
        reasonLabel="Lý do từ chối (Bắt buộc) *"
        reasonPlaceholder="VD: Mã số thuế không khớp, logo mờ..."
        loading={processing}
        onDismiss={() => setRejectTarget(null)}
        onConfirm={handleConfirmReject}
      />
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
  searchbar: { backgroundColor: COLORS.surface, borderRadius: 12, elevation: 1 },
  card: { marginVertical: 6, backgroundColor: COLORS.surface, borderRadius: 12 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  topLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  title: { flex: 1, fontWeight: '700', color: COLORS.ink },
  meta: { color: COLORS.inkMuted, marginTop: 2 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  userTags: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  roleChip: { backgroundColor: COLORS.primarySoft },
});
