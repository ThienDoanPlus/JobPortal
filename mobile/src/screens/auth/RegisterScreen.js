import * as ImagePicker from 'expo-image-picker';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  ScrollView,
  StyleSheet,
  UIManager,
  View,
} from 'react-native';
import {
  Appbar,
  Avatar,
  Button,
  HelperText,
  Icon,
  IconButton,
  ProgressBar,
  SegmentedButtons,
  Surface,
  Text,
  TextInput,
} from 'react-native-paper';
import { useAuth } from '../../context/AuthContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError } from '../../services/apiClient';
import { COLORS } from '../../theme/theme';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2MB per BR-02

/**
 * Đánh giá chuẩn bảo mật mật khẩu (OWASP + đồng bộ Backend StrongPasswordValidator):
 * - Tối thiểu 8 ký tự
 * - Có chữ hoa (A-Z), chữ thường (a-z), chữ số (0-9), ký tự đặc biệt (!@#$...)
 * - Không chứa khoảng trắng
 */
function evaluatePasswordPolicy(password) {
  const rules = [
    { key: 'minLength', label: 'Tối thiểu 8 ký tự', passed: password.length >= 8 },
    { key: 'hasUpper', label: 'Ít nhất 1 chữ cái viết hoa (A–Z)', passed: /[A-Z]/.test(password) },
    { key: 'hasLower', label: 'Ít nhất 1 chữ cái viết thường (a–z)', passed: /[a-z]/.test(password) },
    { key: 'hasDigit', label: 'Ít nhất 1 chữ số (0–9)', passed: /\d/.test(password) },
    {
      key: 'hasSpecial',
      label: 'Ít nhất 1 ký tự đặc biệt (!@#$%^&*...)',
      passed: /[^A-Za-z0-9\s]/.test(password),
    },
    {
      key: 'noSpace',
      label: 'Không chứa khoảng trắng',
      passed: password.length > 0 && !/\s/.test(password),
    },
  ];

  const passedCount = rules.filter((r) => r.passed).length;
  const allPassed = passedCount === rules.length;

  let level = 'empty';
  let label = '';
  let color = COLORS.inkMuted;
  if (password.length > 0) {
    if (allPassed) {
      level = 'strong';
      label = 'Mạnh (Đạt chuẩn bảo mật)';
      color = COLORS.success;
    } else if (passedCount >= 4) {
      level = 'medium';
      label = 'Trung bình (Cần bổ sung điều kiện còn thiếu)';
      color = COLORS.tertiary;
    } else {
      level = 'weak';
      label = 'Yếu';
      color = COLORS.error;
    }
  }

  return {
    rules,
    passedCount,
    totalCount: rules.length,
    progress: password.length === 0 ? 0 : passedCount / rules.length,
    allPassed,
    level,
    label,
    color,
  };
}

/**
 * SCR-02: RegisterScreen (Wireframe Spec 1.3A)
 * SegmentedButtons (Ứng viên / Nhà tuyển dụng), Avatar.Image + IconButton (Picker),
 * LayoutAnimation slide-open for Employer fields, Password Strength & Confirm Password,
 * HelperText inline validation.
 */
export function RegisterScreen({ navigation }) {
  const { register, showSnackbar } = useAuth();
  const { horizontalPadding, centeredFormStyle } = useResponsive();

  const [role, setRole] = useState('CANDIDATE');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [secure, setSecure] = useState(true);
  const [secureConfirm, setSecureConfirm] = useState(true);

  // Employer fields (BR-02)
  const [companyName, setCompanyName] = useState('');
  const [taxCode, setTaxCode] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [companyDescription, setCompanyDescription] = useState('');

  // Mandatory Avatar / Logo
  const [mediaFile, setMediaFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const passwordCheck = useMemo(() => evaluatePasswordPolicy(password), [password]);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  const handleRoleChange = (nextRole) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setRole(nextRole);
    setErrors({});
  };

  const pickImage = async (useCamera = false) => {
    const permission = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      showSnackbar('Vui lòng cấp quyền truy cập Ảnh/Camera để tải ảnh định danh.', true);
      return;
    }

    const result = useCamera
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.8,
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.8,
        });

    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];

    if (asset.fileSize && asset.fileSize > MAX_IMAGE_BYTES) {
      const msg = 'Ảnh vượt quá dung lượng tối đa 2 MB. Vui lòng chọn ảnh nhỏ hơn.';
      setErrors((prev) => ({ ...prev, media: msg }));
      showSnackbar(msg, true);
      return;
    }

    const ext = (asset.uri.split('.').pop() || 'jpg').toLowerCase();
    const validExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? ext : 'jpg';
    const mimeType = asset.mimeType || (validExt === 'png' ? 'image/png' : 'image/jpeg');

    setMediaFile({
      uri: asset.uri,
      name: asset.fileName || `${role.toLowerCase()}_${Date.now()}.${validExt}`,
      type: mimeType,
    });
    setErrors((prev) => ({ ...prev, media: '' }));
  };

  const validateForm = () => {
    const next = {};
    if (!username.trim()) next.username = 'Vui lòng nhập tên đăng nhập.';
    if (!email.trim() || !email.includes('@')) next.email = 'Vui lòng nhập email hợp lệ.';
    if (!fullName.trim()) next.fullName = 'Vui lòng nhập họ và tên.';

    if (!passwordCheck.allPassed) {
      next.password =
        'Mật khẩu chưa đạt chuẩn bảo mật (≥ 8 ký tự, gồm chữ hoa, chữ thường, số, ký tự đặc biệt, không khoảng trắng).';
    } else if (
      username.trim().length >= 3 &&
      password.toLowerCase().includes(username.trim().toLowerCase())
    ) {
      next.password = 'Mật khẩu không nên chứa tên đăng nhập.';
    }

    if (!confirmPassword) {
      next.confirmPassword = 'Vui lòng nhập lại mật khẩu để xác nhận.';
    } else if (password !== confirmPassword) {
      next.confirmPassword = 'Mật khẩu nhập lại không khớp.';
    }

    if (!mediaFile) {
      next.media =
        role === 'CANDIDATE'
          ? 'Ứng viên bắt buộc tải lên ảnh đại diện (≤ 2 MB).'
          : 'Nhà tuyển dụng bắt buộc tải lên Logo doanh nghiệp (≤ 2 MB).';
    }
    if (role === 'EMPLOYER') {
      if (!companyName.trim()) next.companyName = 'Tên công ty là bắt buộc.';
      if (!taxCode.trim()) next.taxCode = 'Mã số thuế / GPKD là bắt buộc.';
      if (!companyAddress.trim()) next.companyAddress = 'Địa chỉ công ty là bắt buộc.';
      if (!companyDescription.trim()) next.companyDescription = 'Mô tả doanh nghiệp là bắt buộc.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) {
      showSnackbar('Vui lòng kiểm tra lại các trường báo đỏ.', true);
      return;
    }

    const formData = new FormData();
    formData.append('role', role);
    formData.append('username', username.trim());
    formData.append('email', email.trim());
    formData.append('full_name', fullName.trim());
    formData.append('phone', phone.trim());
    formData.append('password', password);
    formData.append('confirm_password', confirmPassword);

    if (role === 'CANDIDATE') {
      formData.append('avatar', mediaFile);
    } else {
      formData.append('company_logo', mediaFile);
      formData.append('company_name', companyName.trim());
      formData.append('tax_code', taxCode.trim());
      formData.append('company_address', companyAddress.trim());
      formData.append('company_description', companyDescription.trim());
    }

    setLoading(true);
    try {
      await register(formData);
      showSnackbar(
        role === 'EMPLOYER'
          ? 'Đăng ký thành công! Hồ sơ Nhà tuyển dụng đang chờ Admin xác minh.'
          : 'Đăng ký tài khoản Ứng viên thành công! Vui lòng đăng nhập.'
      );
      navigation.goBack();
    } catch (err) {
      const serverData = err?.response?.data;
      if (serverData && typeof serverData === 'object') {
        const mapped = {};
        if (serverData.username) mapped.username = [].concat(serverData.username).join(' ');
        if (serverData.email) mapped.email = [].concat(serverData.email).join(' ');
        if (serverData.password) mapped.password = [].concat(serverData.password).join(' ');
        if (serverData.confirm_password) {
          mapped.confirmPassword = [].concat(serverData.confirm_password).join(' ');
        }
        if (Object.keys(mapped).length > 0) {
          setErrors((prev) => ({ ...prev, ...mapped }));
        }
      }
      showSnackbar(extractApiError(err, 'Không thể đăng ký tài khoản.'), true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction color="#FFFFFF" onPress={() => navigation.goBack()} />
        <Appbar.Content title="Đăng ký tài khoản" titleStyle={styles.appbarTitle} />
      </Appbar.Header>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingHorizontal: horizontalPadding }]}
          keyboardShouldPersistTaps="handled"
        >
          <Surface style={[styles.card, centeredFormStyle]} elevation={2}>
            <Text variant="labelLarge" style={styles.sectionLabel}>
              1. Chọn vai trò đăng ký
            </Text>
            <SegmentedButtons
              value={role}
              onValueChange={handleRoleChange}
              buttons={[
                { value: 'CANDIDATE', label: 'Ứng viên', icon: 'account-tie-outline' },
                { value: 'EMPLOYER', label: 'Nhà tuyển dụng', icon: 'domain' },
              ]}
              style={styles.segment}
            />

            {/* Mandatory Avatar / Logo Picker */}
            <View style={styles.avatarSection}>
              {mediaFile ? (
                <Avatar.Image size={84} source={{ uri: mediaFile.uri }} />
              ) : (
                <Avatar.Icon
                  size={84}
                  icon={role === 'CANDIDATE' ? 'account-outline' : 'office-building-outline'}
                  style={{ backgroundColor: COLORS.primarySoft }}
                  color={COLORS.primary}
                />
              )}
              <View style={styles.avatarActions}>
                <Text variant="titleSmall" style={styles.avatarTitle}>
                  {role === 'CANDIDATE' ? 'Ảnh đại diện (Avatar) *' : 'Logo Doanh nghiệp *'}
                </Text>
                <Text variant="bodySmall" style={styles.avatarHint}>
                  Bắt buộc · Định dạng JPG/PNG/WEBP · Tối đa 2 MB
                </Text>
                <View style={styles.pickerRow}>
                  <IconButton
                    mode="contained-tonal"
                    icon="image-outline"
                    size={20}
                    onPress={() => pickImage(false)}
                  />
                  <IconButton
                    mode="contained-tonal"
                    icon="camera-outline"
                    size={20}
                    onPress={() => pickImage(true)}
                  />
                  <Button compact mode="outlined" onPress={() => pickImage(false)}>
                    {mediaFile ? 'Đổi ảnh' : 'Chọn ảnh'}
                  </Button>
                </View>
              </View>
            </View>
            {errors.media ? <HelperText type="error" visible>{errors.media}</HelperText> : null}

            {/* Account Info */}
            <Text variant="labelLarge" style={[styles.sectionLabel, { marginTop: 12 }]}>
              2. Thông tin định danh tài khoản
            </Text>

            <TextInput
              label="Tên đăng nhập *"
              mode="outlined"
              autoCapitalize="none"
              value={username}
              onChangeText={(v) => {
                setUsername(v);
                if (errors.username) setErrors((prev) => ({ ...prev, username: '' }));
              }}
              error={Boolean(errors.username)}
              style={styles.input}
            />
            {errors.username ? <HelperText type="error" visible>{errors.username}</HelperText> : null}

            <TextInput
              label="Email *"
              mode="outlined"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={(v) => {
                setEmail(v);
                if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
              }}
              error={Boolean(errors.email)}
              style={styles.input}
            />
            {errors.email ? <HelperText type="error" visible>{errors.email}</HelperText> : null}

            <TextInput
              label={role === 'CANDIDATE' ? 'Họ và tên *' : 'Họ và tên người đại diện *'}
              mode="outlined"
              value={fullName}
              onChangeText={(v) => {
                setFullName(v);
                if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: '' }));
              }}
              error={Boolean(errors.fullName)}
              style={styles.input}
            />
            {errors.fullName ? <HelperText type="error" visible>{errors.fullName}</HelperText> : null}

            <TextInput
              label="Số điện thoại"
              mode="outlined"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
              style={styles.input}
            />

            {/* Password + Strength Meter + Checklist */}
            <TextInput
              label="Mật khẩu *"
              mode="outlined"
              secureTextEntry={secure}
              autoCapitalize="none"
              value={password}
              onChangeText={(v) => {
                setPassword(v);
                if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
              }}
              error={Boolean(errors.password)}
              right={
                <TextInput.Icon
                  icon={secure ? 'eye-outline' : 'eye-off-outline'}
                  onPress={() => setSecure((s) => !s)}
                />
              }
              style={styles.input}
            />
            {errors.password ? <HelperText type="error" visible>{errors.password}</HelperText> : null}

            <View style={styles.policyBox}>
              <View style={styles.strengthHeader}>
                <Text variant="labelMedium" style={styles.policyTitle}>
                  Chuẩn bảo mật mật khẩu
                </Text>
                {password.length > 0 ? (
                  <Text
                    variant="labelSmall"
                    style={[styles.strengthLabel, { color: passwordCheck.color }]}
                  >
                    {passwordCheck.label}
                  </Text>
                ) : null}
              </View>
              <ProgressBar
                progress={passwordCheck.progress}
                color={passwordCheck.color}
                style={styles.strengthBar}
              />
              <View style={styles.ruleList}>
                {passwordCheck.rules.map((rule) => (
                  <View key={rule.key} style={styles.ruleRow}>
                    <Icon
                      source={rule.passed ? 'check-circle' : 'circle-outline'}
                      size={15}
                      color={rule.passed ? COLORS.success : COLORS.inkMuted}
                    />
                    <Text
                      variant="bodySmall"
                      style={[
                        styles.ruleText,
                        { color: rule.passed ? COLORS.success : COLORS.inkMuted },
                      ]}
                    >
                      {rule.label}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Confirm Password */}
            <TextInput
              label="Nhập lại mật khẩu *"
              mode="outlined"
              secureTextEntry={secureConfirm}
              autoCapitalize="none"
              value={confirmPassword}
              onChangeText={(v) => {
                setConfirmPassword(v);
                if (errors.confirmPassword) {
                  setErrors((prev) => ({ ...prev, confirmPassword: '' }));
                }
              }}
              error={Boolean(
                errors.confirmPassword || (confirmPassword.length > 0 && !passwordsMatch)
              )}
              right={
                <TextInput.Icon
                  icon={secureConfirm ? 'eye-outline' : 'eye-off-outline'}
                  onPress={() => setSecureConfirm((s) => !s)}
                />
              }
              style={styles.input}
            />
            {errors.confirmPassword ? (
              <HelperText type="error" visible>{errors.confirmPassword}</HelperText>
            ) : confirmPassword.length > 0 ? (
              <HelperText
                type={passwordsMatch ? 'info' : 'error'}
                visible
                style={passwordsMatch ? { color: COLORS.success } : undefined}
              >
                {passwordsMatch
                  ? 'Mật khẩu xác nhận khớp.'
                  : 'Mật khẩu nhập lại chưa khớp với mật khẩu ở trên.'}
              </HelperText>
            ) : null}

            {/* Animated Employer Fields */}
            {role === 'EMPLOYER' && (
              <View style={styles.employerBox}>
                <Text variant="labelLarge" style={styles.employerTitle}>
                  3. Thông tin Doanh nghiệp (Chờ Admin phê duyệt)
                </Text>

                <TextInput
                  label="Tên doanh nghiệp *"
                  mode="outlined"
                  value={companyName}
                  onChangeText={setCompanyName}
                  error={Boolean(errors.companyName)}
                  style={styles.input}
                />
                {errors.companyName ? (
                  <HelperText type="error" visible>{errors.companyName}</HelperText>
                ) : null}

                <TextInput
                  label="Mã số thuế / Giấy phép KD *"
                  mode="outlined"
                  value={taxCode}
                  onChangeText={setTaxCode}
                  error={Boolean(errors.taxCode)}
                  style={styles.input}
                />
                {errors.taxCode ? <HelperText type="error" visible>{errors.taxCode}</HelperText> : null}

                <TextInput
                  label="Địa chỉ công ty *"
                  mode="outlined"
                  value={companyAddress}
                  onChangeText={setCompanyAddress}
                  error={Boolean(errors.companyAddress)}
                  style={styles.input}
                />
                {errors.companyAddress ? (
                  <HelperText type="error" visible>{errors.companyAddress}</HelperText>
                ) : null}

                <TextInput
                  label="Mô tả giới thiệu doanh nghiệp *"
                  mode="outlined"
                  multiline
                  numberOfLines={3}
                  value={companyDescription}
                  onChangeText={setCompanyDescription}
                  error={Boolean(errors.companyDescription)}
                  style={styles.input}
                />
                {errors.companyDescription ? (
                  <HelperText type="error" visible>{errors.companyDescription}</HelperText>
                ) : null}
              </View>
            )}

            <Button
              mode="contained"
              loading={loading}
              disabled={loading}
              onPress={handleSubmit}
              contentStyle={{ paddingVertical: 6 }}
              style={styles.submitBtn}
            >
              Hoàn tất đăng ký
            </Button>
          </Surface>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  appbar: { backgroundColor: COLORS.primary },
  appbarTitle: { color: '#FFFFFF', fontWeight: '700' },
  scroll: { paddingVertical: 16, paddingBottom: 36 },
  card: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 18 },
  sectionLabel: { color: COLORS.primary, fontWeight: '700', marginBottom: 10 },
  segment: { marginBottom: 16 },
  avatarSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  avatarActions: { flex: 1, minWidth: 0 },
  avatarTitle: { fontWeight: '700', color: COLORS.ink },
  avatarHint: { color: COLORS.inkMuted, marginTop: 2 },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6, flexWrap: 'wrap' },
  input: { marginTop: 8, backgroundColor: COLORS.surface },
  policyBox: {
    marginTop: 10,
    marginBottom: 4,
    padding: 12,
    borderRadius: 10,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  strengthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  policyTitle: { color: COLORS.ink, fontWeight: '700' },
  strengthLabel: { fontWeight: '700' },
  strengthBar: { height: 6, borderRadius: 4, backgroundColor: '#E2E8F0', marginBottom: 8 },
  ruleList: { gap: 4 },
  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ruleText: { flex: 1 },
  employerBox: {
    marginTop: 16,
    padding: 14,
    borderRadius: 12,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#BBDEFB',
  },
  employerTitle: { color: COLORS.primaryDark, fontWeight: '700', marginBottom: 4 },
  submitBtn: { marginTop: 18, borderRadius: 10 },
});
