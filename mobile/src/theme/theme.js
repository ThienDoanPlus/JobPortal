import { MD3LightTheme } from 'react-native-paper';

export const COLORS = {
  // BA Wireframe Spec 1.1 – Material Design 3 Palette
  primary: '#1565C0',
  primaryDark: '#0D47A1',
  primarySoft: '#E3F2FD',

  secondary: '#00897B',
  secondaryDark: '#00695C',
  secondarySoft: '#E0F2F1',

  tertiary: '#F57C00',
  featured: '#F57C00',
  featuredSoft: '#FFF3E0',

  background: '#F5F7FA',
  surface: '#FFFFFF',
  surfaceWarm: '#FFFDF7',

  error: '#D32F2F',
  errorSoft: '#FFEBEE',

  success: '#2E7D32',
  successSoft: '#E8F5E9',

  ink: '#1A202C',
  inkBody: '#374151',
  inkMuted: '#64748B',
  inkSubtle: '#94A3B8',

  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
};

export const appTheme = {
  ...MD3LightTheme,
  roundness: 10,
  colors: {
    ...MD3LightTheme.colors,
    primary: COLORS.primary,
    onPrimary: '#FFFFFF',
    primaryContainer: COLORS.primarySoft,
    onPrimaryContainer: COLORS.primaryDark,
    secondary: COLORS.secondary,
    onSecondary: '#FFFFFF',
    secondaryContainer: COLORS.secondarySoft,
    onSecondaryContainer: COLORS.secondaryDark,
    tertiary: COLORS.tertiary,
    onTertiary: '#FFFFFF',
    tertiaryContainer: COLORS.featuredSoft,
    onTertiaryContainer: '#E65100',
    background: COLORS.background,
    surface: COLORS.surface,
    surfaceVariant: '#EDF2F7',
    outline: COLORS.borderStrong,
    error: COLORS.error,
    errorContainer: COLORS.errorSoft,
    onSurface: COLORS.ink,
    onSurfaceVariant: COLORS.inkMuted,
  },
};

export const STATUS_CONFIG = {
  ACTIVE: { label: 'Đang tuyển', bg: COLORS.successSoft, color: COLORS.success, icon: 'check-circle-outline' },
  APPROVED: { label: 'Đã duyệt', bg: COLORS.successSoft, color: COLORS.success, icon: 'check-decagram-outline' },
  SUCCESS: { label: 'Thành công', bg: COLORS.successSoft, color: COLORS.success, icon: 'check-circle-outline' },
  OFFERED: { label: 'Trúng tuyển', bg: COLORS.successSoft, color: COLORS.success, icon: 'trophy-outline' },

  PENDING: { label: 'Chờ duyệt', bg: COLORS.featuredSoft, color: '#E65100', icon: 'clock-outline' },
  REVIEWING: { label: 'Đang xem xét', bg: COLORS.primarySoft, color: COLORS.primary, icon: 'eye-outline' },
  INTERVIEW: { label: 'Phỏng vấn', bg: COLORS.secondarySoft, color: COLORS.secondaryDark, icon: 'account-voice' },
  HIDDEN: { label: 'Đã ẩn', bg: '#ECEFF1', color: '#455A64', icon: 'eye-off-outline' },
  EXPIRED: { label: 'Hết hạn', bg: '#ECEFF1', color: '#546E7A', icon: 'calendar-remove-outline' },

  REJECTED: { label: 'Từ chối', bg: COLORS.errorSoft, color: COLORS.error, icon: 'close-circle-outline' },
  FAILED: { label: 'Thất bại', bg: COLORS.errorSoft, color: COLORS.error, icon: 'alert-circle-outline' },
  CANCELLED: { label: 'Đã hủy', bg: '#ECEFF1', color: '#607D8B', icon: 'cancel' },
  DELETED: { label: 'Đã xóa', bg: COLORS.errorSoft, color: COLORS.error, icon: 'delete-outline' },
};

export const formatVnd = (value) => {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return '0 VNĐ';
  return `${Math.round(num).toLocaleString('vi-VN')} VNĐ`;
};

export const formatSalaryRange = (min, max) => {
  const minM = Number(min || 0) / 1_000_000;
  const maxM = Number(max || 0) / 1_000_000;
  return `${minM.toFixed(0)} – ${maxM.toFixed(0)} triệu`;
};

export const stripHtml = (text) =>
  String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
