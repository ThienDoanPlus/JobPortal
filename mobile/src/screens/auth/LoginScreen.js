import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, Surface, Text, TextInput } from 'react-native-paper';
import { useAuth } from '../../context/AuthContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError } from '../../services/apiClient';
import { COLORS } from '../../theme/theme';

/**
 * SCR-01: LoginScreen (Wireframe Spec 1.3A)
 * Surface, TextInput (mode=outlined, eye icon toggle), Button (loading spinner), Snackbar on error.
 */
export function LoginScreen({ navigation }) {
  const { login, showSnackbar } = useAuth();
  const { isCompact, horizontalPadding, centeredFormStyle, scaleFont } = useResponsive();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [secure, setSecure] = useState(true);
  const [loading, setLoading] = useState(false);
  const [fieldError, setFieldError] = useState('');

  const handleLogin = async () => {
    setFieldError('');
    if (!username.trim() || !password) {
      const msg = 'Vui lòng nhập đầy đủ Tên đăng nhập/Email và Mật khẩu.';
      setFieldError(msg);
      showSnackbar(msg, true);
      return;
    }

    setLoading(true);
    try {
      await login(username.trim(), password);
    } catch (err) {
      const msg = extractApiError(err, 'Sai tài khoản hoặc mật khẩu. Vui lòng kiểm tra lại.');
      setFieldError(msg);
      showSnackbar(msg, true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingHorizontal: horizontalPadding }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.headerBanner, centeredFormStyle]}>
          <View style={styles.logoCircle}>
            <MaterialCommunityIcons name="briefcase-check" size={isCompact ? 34 : 40} color="#FFFFFF" />
          </View>
          <Text style={[styles.brandTitle, { fontSize: scaleFont(26) }]}>JobPortal</Text>
          <Text variant="bodyMedium" style={styles.brandSub}>
            Sàn Việc Làm Trực Tuyến · OAuth2 Secure
          </Text>
        </View>

        <Surface style={[styles.card, centeredFormStyle]} elevation={2}>
          <Text variant="titleLarge" style={[styles.cardTitle, { fontSize: scaleFont(20) }]}>
            Đăng nhập tài khoản
          </Text>
          <Text variant="bodySmall" style={styles.cardSub}>
            Hỗ trợ đăng nhập chung cho Ứng viên, Nhà tuyển dụng và Quản trị viên
          </Text>

          <TextInput
            label="Tên đăng nhập hoặc Email"
            mode="outlined"
            autoCapitalize="none"
            autoCorrect={false}
            value={username}
            onChangeText={(v) => {
              setUsername(v);
              if (fieldError) setFieldError('');
            }}
            left={<TextInput.Icon icon="account-outline" />}
            style={styles.input}
          />

          <TextInput
            label="Mật khẩu"
            mode="outlined"
            secureTextEntry={secure}
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              if (fieldError) setFieldError('');
            }}
            left={<TextInput.Icon icon="lock-outline" />}
            right={
              <TextInput.Icon
                icon={secure ? 'eye-outline' : 'eye-off-outline'}
                onPress={() => setSecure((s) => !s)}
              />
            }
            onSubmitEditing={handleLogin}
            style={styles.input}
          />

          {fieldError ? (
            <HelperText type="error" visible style={styles.helper}>
              {fieldError}
            </HelperText>
          ) : null}

          <Button
            mode="contained"
            loading={loading}
            disabled={loading}
            onPress={handleLogin}
            contentStyle={styles.primaryBtnContent}
            style={styles.primaryBtn}
          >
            Đăng nhập
          </Button>

          <Button
            mode="outlined"
            icon="account-plus-outline"
            onPress={() => navigation.navigate('Register')}
            style={styles.secondaryBtn}
          >
            Chưa có tài khoản? Đăng ký ngay
          </Button>
        </Surface>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.background },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 28,
  },
  headerBanner: {
    alignItems: 'center',
    marginBottom: 20,
  },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    elevation: 4,
  },
  brandTitle: {
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: -0.3,
  },
  brandSub: {
    color: COLORS.inkMuted,
    marginTop: 4,
    textAlign: 'center',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
  },
  cardTitle: {
    fontWeight: '700',
    color: COLORS.ink,
  },
  cardSub: {
    color: COLORS.inkMuted,
    marginTop: 4,
    marginBottom: 16,
    lineHeight: 18,
  },
  input: {
    marginBottom: 12,
    backgroundColor: COLORS.surface,
  },
  helper: {
    marginTop: -6,
    marginBottom: 6,
  },
  primaryBtn: {
    marginTop: 4,
    borderRadius: 10,
  },
  primaryBtnContent: {
    paddingVertical: 6,
  },
  secondaryBtn: {
    marginTop: 12,
    borderRadius: 10,
    borderColor: COLORS.primary,
  },
});
