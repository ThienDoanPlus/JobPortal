import * as DocumentPicker from 'expo-document-picker';
import * as WebBrowser from 'expo-web-browser';
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Appbar,
  Avatar,
  Badge,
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

const MAX_CV_BYTES = 5 * 1024 * 1024;

/**
 * SCR-C06: CandidateProfileScreen (Tab 4: Hồ sơ – Wireframe Spec 1.3B)
 * Avatar.Image, List.Section (List.Item: Cập nhật hồ sơ & CV mặc định,
 * Nâng cấp Hồ sơ ưu tiên -> SCR-PAY01, Lịch sử giao dịch, Đăng xuất).
 */
export function CandidateProfileScreen({ navigation }) {
  const { user, logout, refreshProfile, showSnackbar } = useAuth();
  const { horizontalPadding, centeredContentStyle } = useResponsive();

  const [editVisible, setEditVisible] = useState(false);
  const [txVisible, setTxVisible] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [saving, setSaving] = useState(false);

  const cp = user?.candidate_profile || {};
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [bio, setBio] = useState(cp.bio || '');
  const [experienceYears, setExperienceYears] = useState(String(cp.experience_years || 0));
  const [cvFile, setCvFile] = useState(null);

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
    setFullName(user?.full_name || '');
    setPhone(user?.phone || '');
    setBio(cp.bio || '');
    setExperienceYears(String(cp.experience_years || 0));
    setCvFile(null);
    setEditVisible(true);
  };

  const pickDefaultCv = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/jpeg', 'image/png'],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    if (asset.size && asset.size > MAX_CV_BYTES) {
      showSnackbar('File CV vượt quá dung lượng tối đa 5 MB.', true);
      return;
    }
    setCvFile({
      uri: asset.uri,
      name: asset.name || `default_cv_${Date.now()}.pdf`,
      type: asset.mimeType || 'application/pdf',
    });
  };

  const handleSaveProfile = async () => {
    const formData = new FormData();
    formData.append('full_name', fullName.trim());
    formData.append('phone', phone.trim());
    formData.append('bio', bio.trim());
    formData.append('experience_years', String(Math.max(0, Number(experienceYears) || 0)));
    if (cvFile) {
      formData.append('default_cv', cvFile);
    }

    setSaving(true);
    try {
      await authService.updateMe(formData);
      await refreshProfile();
      setEditVisible(false);
      showSnackbar('Đã cập nhật hồ sơ cá nhân thành công!');
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể cập nhật hồ sơ.'), true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.Content title="Hồ sơ Ứng viên" titleStyle={styles.appbarTitle} />
      </Appbar.Header>

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          centeredContentStyle,
          { paddingHorizontal: horizontalPadding },
        ]}
      >
        {/* Profile Header Card */}
        <Card mode="elevated" style={styles.headerCard}>
          <Card.Content style={styles.headerContent}>
            {user?.avatar_url ? (
              <Avatar.Image size={72} source={{ uri: user.avatar_url }} />
            ) : (
              <Avatar.Text
                size={72}
                label={(user?.full_name || user?.username || 'UV').slice(0, 2).toUpperCase()}
                style={{ backgroundColor: COLORS.primarySoft }}
                color={COLORS.primary}
              />
            )}
            <View style={styles.headerInfo}>
              <View style={styles.nameRow}>
                <Text variant="titleMedium" style={styles.name} numberOfLines={1}>
                  {user?.full_name || user?.username}
                </Text>
                {cp.has_active_priority && <Badge style={styles.priorityBadge}>Hồ sơ Ưu tiên</Badge>}
              </View>
              <Text variant="bodySmall" style={styles.email}>
                {user?.email}
              </Text>
              <Text variant="labelSmall" style={styles.meta}>
                Kinh nghiệm: {cp.experience_years || 0} năm ·{' '}
                {cp.default_cv_url ? 'Đã có CV mặc định' : 'Chưa tải CV mặc định'}
              </Text>
            </View>
          </Card.Content>
        </Card>

        {/* Actions List.Section (Wireframe Spec SCR-C06) */}
        <Card mode="elevated" style={styles.menuCard}>
          <List.Section>
            <List.Subheader style={styles.subheader}>Quản lý cá nhân</List.Subheader>

            <List.Item
              title="Cập nhật hồ sơ & CV mặc định"
              description={cp.default_cv_url ? 'Chỉnh sửa thông tin hoặc thay đổi CV mặc định' : 'Tải lên CV mặc định để ứng tuyển 1 chạm'}
              left={(props) => <List.Icon {...props} icon="account-edit-outline" color={COLORS.primary} />}
              right={(props) => <List.Icon {...props} icon="chevron-right" />}
              onPress={openEditDialog}
            />
            <Divider />

            {cp.default_cv_url && (
              <>
                <List.Item
                  title="Xem CV mặc định hiện tại"
                  description="Mở file CV lưu trên Cloudinary"
                  left={(props) => <List.Icon {...props} icon="file-pdf-box" color={COLORS.secondary} />}
                  right={(props) => <List.Icon {...props} icon="open-in-new" />}
                  onPress={() => WebBrowser.openBrowserAsync(cp.default_cv_url)}
                />
                <Divider />
              </>
            )}

            <List.Item
              title="Nâng cấp Hồ sơ ưu tiên"
              description={
                cp.has_active_priority
                  ? `Đang kích hoạt đến ${(cp.priority_until || '').slice(0, 10)}`
                  : 'Gắn nhãn Ưu tiên & đứng đầu danh sách nhà tuyển dụng'
              }
              left={(props) => <List.Icon {...props} icon="star-circle-outline" color={COLORS.featured} />}
              right={(props) => <List.Icon {...props} icon="chevron-right" />}
              onPress={() =>
                navigation.navigate('Payment', {
                  packageType: 'PRIORITY_PROFILE',
                  title: 'Nâng cấp Hồ sơ Ưu tiên',
                })
              }
            />
            <Divider />

            <List.Item
              title="Lịch sử giao dịch"
              description={`${transactions.length} giao dịch đã ghi nhận`}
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

      {/* Edit Profile & Default CV Dialog */}
      <Portal>
        <Dialog visible={editVisible} onDismiss={() => setEditVisible(false)} style={styles.dialog}>
          <Dialog.Title style={{ fontWeight: '700' }}>Cập nhật hồ sơ & CV mặc định</Dialog.Title>
          <Dialog.ScrollArea style={{ maxHeight: 420 }}>
            <ScrollView contentContainerStyle={{ paddingVertical: 8 }}>
              <TextInput
                label="Họ và tên"
                mode="outlined"
                value={fullName}
                onChangeText={setFullName}
                style={styles.input}
              />
              <TextInput
                label="Số điện thoại"
                mode="outlined"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
                style={styles.input}
              />
              <TextInput
                label="Số năm kinh nghiệm"
                mode="outlined"
                keyboardType="numeric"
                value={experienceYears}
                onChangeText={setExperienceYears}
                style={styles.input}
              />
              <TextInput
                label="Giới thiệu bản thân"
                mode="outlined"
                multiline
                numberOfLines={3}
                value={bio}
                onChangeText={setBio}
                style={styles.input}
              />
              <Button mode="outlined" icon="file-upload-outline" onPress={pickDefaultCv} style={{ marginTop: 10 }}>
                {cvFile ? cvFile.name : 'Tải lên CV mặc định (PDF/Ảnh ≤ 5MB)'}
              </Button>
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button textColor={COLORS.inkMuted} onPress={() => setEditVisible(false)}>
              Hủy
            </Button>
            <Button mode="contained" loading={saving} disabled={saving} onPress={handleSaveProfile}>
              Lưu thay đổi
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      {/* Transaction History Dialog */}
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
  scroll: { paddingVertical: 14, paddingBottom: 30 },
  headerCard: { backgroundColor: COLORS.surface, borderRadius: 14, marginBottom: 14 },
  headerContent: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  headerInfo: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  name: { fontWeight: '800', color: COLORS.ink },
  priorityBadge: { backgroundColor: COLORS.featured, color: '#FFFFFF', fontWeight: '700', paddingHorizontal: 7 },
  email: { color: COLORS.inkMuted, marginTop: 2 },
  meta: { color: COLORS.primary, marginTop: 4, fontWeight: '600' },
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
