import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Snackbar } from 'react-native-paper';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  registerSessionExpiredHandler,
} from '../services/apiClient';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [snack, setSnack] = useState({ visible: false, message: '', isError: false });

  const showSnackbar = useCallback((message, isError = false) => {
    setSnack({ visible: true, message, isError });
  }, []);

  const hideSnackbar = useCallback(() => {
    setSnack((prev) => ({ ...prev, visible: false }));
  }, []);

  const refreshProfile = useCallback(async () => {
    const me = await authService.getMe();
    setUser(me);
    return me;
  }, []);

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      setUser(null);
      showSnackbar('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', true);
    });

    (async () => {
      try {
        const [accessToken, refreshToken] = await Promise.all([
          getAccessToken(),
          getRefreshToken(),
        ]);
        if (accessToken || refreshToken) {
          const me = await authService.getMe();
          setUser(me);
        }
      } catch {
        await clearTokens().catch(() => {});
        setUser(null);
      } finally {
        setBootstrapping(false);
      }
    })();
  }, [showSnackbar]);

  const login = useCallback(async (username, password) => {
    await authService.login(username, password);
    const me = await authService.getMe();
    setUser(me);
    return me;
  }, []);

  const register = useCallback(async (formData) => {
    return authService.register(formData);
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
    showSnackbar('Đã đăng xuất an toàn và thu hồi OAuth2 Token.');
  }, [showSnackbar]);

  const value = useMemo(
    () => ({
      user,
      bootstrapping,
      login,
      register,
      logout,
      refreshProfile,
      showSnackbar,
    }),
    [user, bootstrapping, login, register, logout, refreshProfile, showSnackbar]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <Snackbar
        visible={snack.visible}
        onDismiss={hideSnackbar}
        duration={3500}
        style={snack.isError ? { backgroundColor: '#D32F2F' } : { backgroundColor: '#1A202C' }}
        action={{ label: 'Đóng', onPress: hideSnackbar }}
      >
        {snack.message}
      </Snackbar>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
