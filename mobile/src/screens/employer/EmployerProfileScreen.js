import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Appbar,
  Avatar,
  Banner,
  Button,
  Card,
  Dialog,
  Divider,
  List,
  Portal,
  Text,
  TextInput,
} from 'react-native-paper';
import { StatusChip } from '../../components/common/StatusChip';
import { useAuth } from '../../context/AuthContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError } from '../../services/apiClient';
import { authService } from '../../services/authService';
import { paymentService } from '../../services/paymentService';
import { COLORS, formatVnd } from '../../theme/theme';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

/**
 * SCR-E06: EmployerProfileScreen (Tab 4: Công ty – Wireframe Spec 1.3C)
 * Avatar.Image (Logo), thông tin doanh nghiệp, StatusChip trạng thái xác minh,
 * List.Item (Cập nhật hồ sơ công ty / Gửi duyệt lại nếu bị từ chối, Lịch sử giao dịch, Đăng xuất).
 */
export function EmployerProfileScreen({ navigation }) {
  const { user, logout, refreshProfile, showSnackbar } = useAuth();
  const { horizontalPadding, centeredContentStyle } = useResponsive();

  const ep = user?.employer_profile || {};
  const approvalStatus = ep.approval_status || user?.approval_status || 'PENDING';

  const [editVisible, setEditVisible] = useState(false);
  const [txVisible, setTxVisible] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [saving, setSaving] = useState(false);

  const [companyName, setCompanyName] = useState(ep.company_name || '');
  const [taxCode, setTaxCode] = useState(ep.tax_code || '');
  const [companyAddress, setCompanyAddress] = useState(ep.company_address || '');
  const [companyDescription, setCompanyDescription] = useState(ep.company_description || '');
  const [logoFile, setLogoFile] = useState(null);

  const loadTransactions = useCallback(async () => {
    try {
      const data = await paymentService.listTransactions();
      setTransactions(data.results || data || []);
    } catch {
      // Ignore silent load error
    }
  }, []);

  useEffect(() => {
    const unsub = navigation.addListener('focus', () => {
      refreshProfile().catch(() => {});
      loadTransactions();
    });
    loadTransactions();
    return unsub;
  }, [navigation, refreshProfile, loadTransactions]);

  const openEditDialog = () => {
    setCompanyName(ep.company_name || '');
    setTaxCode(ep.tax_code || '');
    setCompanyAddress(ep.company_address || '');
    setCompanyDescription(ep.company_description || '');
    setLogoFile(null);
    setEditVisible(true);
  };

  const pickLogo = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showSnackbar('Vui lòng cấp quyền truy cập thư viện ảnh.', true);
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    if (asset.fileSize && asset.fileSize > MAX_LOGO_BYTES) {
      showSnackbar('Logo doanh nghiệp không được vượt quá 2 MB.', true);
      return;
    }
    setLogoFile({
      uri: asset.uri,
      name: asset.fileName || `logo_${Date.now()}.jpg`,
      type: asset.mimeType || 'image/jpeg',
    });
  };

  const handleSaveCompany = async (shouldResubmit = false) => {
    const formData = new FormData();
    formData.append('company_name', companyName.trim());
    formData.append('tax_code', taxCode.trim());
    formData.append('company_address', companyAddress.trim());
    formData.append('company_description', companyDescription.trim());
    if (logoFile) {
      formData.append('company_logo', logoFile);
    }
    if (shouldResubmit) {
      formData.append('resubmit', 'true');
    }

    setSaving(true);
    try {
      await authService.updateMe(formData);
      await refreshProfile();
      setEditVisible(false);
      showSnackbar(
        shouldResubmit
          ? 'Đã cập nhật hồ sơ và gửi duyệt lại cho Quản trị viên!'
          : 'Cập nhật thông tin doanh nghiệp thành công!'
      );
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể cập nhật hồ sơ công ty.'), true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.Content title="Hồ sơ Doanh nghiệp" titleStyle={styles.appbarTitle} />
      </Appbar.Header>

      {approvalStatus === 'REJECTED' && (
        <Banner
          visible
          icon="alert-circle-outline"
          style={styles.rejectedBanner}
          actions={[{ label: 'Sửa & Gửi duyệt lại', onPress: openEditDialog }]}
        >
          Lý do từ chối: "{ep.rejection_reason || 'Thông tin doanh nghiệp chưa hợp lệ'}". Cập nhật thông tin rồi bấm "Gửi duyệt lại".
        </Banner>
      )}

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          centeredContentStyle,
          { paddingHorizontal: horizontalPadding },
        ]}
      >
        {/* Company Header Card */}
        <Card mode="elevated" style={styles.headerCard}>
          <Card.Content style={styles.headerContent}>
            {ep.company_logo_url || user?.avatar_url ? (
              <Avatar.Image size={72} source={{ uri: ep.company_logo_url || user.avatar_url }} />
            ) : (
              <Avatar.Text
                size={72}
                label={(ep.company_name || 'DN').slice(0, 2).toUpperCase()}
                style={{ backgroundColor: COLORS.primarySoft }}
                color={COLORS.primary}
              />
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="titleMedium" style={styles.companyName} numberOfLines={2}>
                {ep.company_name || user?.full_name}
              </Text>
              <Text variant="bodySmall" style={{ color: COLORS.inkMuted, marginTop: 2 }}>
                MST/GPKD: {ep.tax_code || '—'}
              </Text>
              <Text variant="bodySmall" style={{ color: COLORS.inkMuted }} numberOfLines={2}>
                {ep.company_address || 'Chưa cập nhật địa chỉ'}
              </Text>
              <View style={{ marginTop: 8, alignSelf: 'flex-start' }}>
                <StatusChip status={approvalStatus} />
              </View>
            </View>
          </Card.Content>
        </Card>

        {/* Menu List.Section (Wireframe Spec SCR-E06) */}
        <Card mode="elevated" style={styles.menuCard}>
          <List.Section>
            <List.Subheader style={styles.subheader}>Quản lý doanh nghiệp</List.Subheader>

            <List.Item
              title={
                approvalStatus === 'REJECTED'
                  ? 'Cập nhật hồ sơ & Gửi duyệt lại'
                  : 'Cập nhật hồ sơ công ty'
              }
              description={
                approvalStatus === 'REJECTED'
                  ? 'Chỉnh sửa thông tin theo góp ý Admin và gửi xác minh lại'
                  : 'Chỉnh sửa Logo, MST, địa chỉ và giới thiệu doanh nghiệp'
              }
              left={(props) => (
                <List.Icon
                  {...props}
                  icon={approvalStatus === 'REJECTED' ? 'send-check-outline' : 'office-building-cog-outline'}
                  color={approvalStatus === 'REJECTED' ? COLORS.error : COLORS.primary}
                />
              )}
              right={(props) => <List.Icon {...props} icon="chevron-right" />}
              onPress={openEditDialog}
            />
            <Divider />

            <List.Item
              title="Lịch sử giao dịch dịch vụ"
              description={`${transactions.length} giao dịch đẩy tin nổi bật`}
              left={(props) => <List.Icon {...props} icon="receipt-text-outline" color={COLORS.secondary} />}
              right={(props) => <List.Icon {...props} icon="chevron-right" />}
              onPress={() => {
                loadTransactions();
                setTxVisible(true);
              }}
            />
            <Divider />

            <List.Item
              title="Đăng xuất"
              description="Thu hồi OAuth2 Token an toàn"
              titleStyle={{ color: COLORS.error, fontWeight: '700' }}
              left={(props) => <List.Icon {...props} icon="logout" color={COLORS.error} />}
              onPress={logout}
            />
          </List.Section>
        </Card>
      </ScrollView>

      {/* Edit Company & Resubmit Dialog */}
      <Portal>
        <Dialog visible={editVisible} onDismiss={() => setEditVisible(false)} style={styles.dialog}>
          <Dialog.Title style={{ fontWeight: '700' }}>Cập nhật hồ sơ doanh nghiệp</Dialog.Title>
          <Dialog.ScrollArea style={{ maxHeight: 420 }}>
            <ScrollView contentContainerStyle={{ paddingVertical: 8 }}>
              <TextInput
                label="Tên doanh nghiệp"
                mode="outlined"
                value={companyName}
                onChangeText={setCompanyName}
                style={styles.input}
              />
              <TextInput
                label="Mã số thuế / GPKD"
                mode="outlined"
                value={taxCode}
                onChangeText={setTaxCode}
                style={styles.input}
              />
              <TextInput
                label="Địa chỉ doanh nghiệp"
                mode="outlined"
                value={companyAddress}
                onChangeText={setCompanyAddress}
                style={styles.input}
              />
              <TextInput
                label="Mô tả doanh nghiệp"
                mode="outlined"
                multiline
                numberOfLines={3}
                value={companyDescription}
                onChangeText={setCompanyDescription}
                style={styles.input}
              />
              <Button mode="outlined" icon="image-outline" onPress={pickLogo} style={{ marginTop: 8 }}>
                {logoFile ? logoFile.name : 'Đổi Logo doanh nghiệp (≤ 2 MB)'}
              </Button>
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button textColor={COLORS.inkMuted} onPress={() => setEditVisible(false)}>
              Hủy
            </Button>
            {approvalStatus === 'REJECTED' ? (
              <Button
                mode="contained"
                buttonColor={COLORS.featured}
                loading={saving}
                disabled={saving}
                onPress={() => handleSaveCompany(true)}
              >
                Gửi duyệt lại
              </Button>
            ) : (
              <Button
                mode="contained"
                loading={saving}
                disabled={saving}
                onPress={() => handleSaveCompany(false)}
              >
                Lưu thay đổi
              </Button>
            )}
          </Dialog.Actions>
        </Dialog>
      </Portal>

      {/* Transactions Dialog */}
      <Portal>
        <Dialog visible={txVisible} onDismiss={() => setTxVisible(false)} style={styles.dialog}>
          <Dialog.Title style={{ fontWeight: '700' }}>Lịch sử giao dịch</Dialog.Title>
          <Dialog.ScrollArea style={{ maxHeight: 400 }}>
            <ScrollView contentContainerStyle={{ paddingVertical: 8 }}>
              {transactions.length === 0 ? (
                <Text variant="bodyMedium" style={{ color: COLORS.inkMuted, textAlign: 'center', padding: 20 }}>
                  Chưa có giao dịch nào.
                </Text>
              ) : (
                transactions.map((tx) => (
                  <View key={tx.id} style={styles.txItem}>
                    <View style={styles.txTop}>
                      <Text variant="labelLarge" style={{ fontWeight: '700', color: COLORS.ink }}>
                        {tx.package_name}
                      </Text>
                      <StatusChip status={tx.status} />
                    </View>
                    <Text variant="bodySmall" style={{ color: COLORS.inkMuted, marginTop: 3 }}>
                      Mã: {tx.transaction_code} · {tx.payment_method}
                    </Text>
                    <Text variant="labelMedium" style={{ color: COLORS.secondaryDark, fontWeight: '700', marginTop: 4 }}>
                      {formatVnd(tx.amount)}
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setTxVisible(false)}>Đóng</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  appbar: { backgroundColor: COLORS.primary },
  appbarTitle: { color: '#FFFFFF', fontWeight: '700' },
  rejectedBanner: { backgroundColor: COLORS.errorSoft },
  scroll: { paddingVertical: 14, paddingBottom: 30 },
  headerCard: { backgroundColor: COLORS.surface, borderRadius: 14, marginBottom: 14 },
  headerContent: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  companyName: { fontWeight: '800', color: COLORS.ink },
  menuCard: { backgroundColor: COLORS.surface, borderRadius: 14, overflow: 'hidden' },
  subheader: { color: COLORS.primary, fontWeight: '700' },
  dialog: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    maxWidth: 520,
    width: '92%',
    alignSelf: 'center',
  },
  input: { marginBottom: 10, backgroundColor: COLORS.surface },
  txItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  txTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
