import React, { useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Avatar, Badge, Button, Card, Checkbox, Chip, IconButton, Menu, Text } from 'react-native-paper';
import { useResponsive } from '../../hooks/useResponsive';
import { COLORS, formatSalaryRange } from '../../theme/theme';
import { StatusChip } from './StatusChip';

/**
 * Reusable JobCard (Wireframe Spec 1.1 – High Cohesion & Low Coupling):
 * Shared across Candidate (roleMode='candidate'), Employer (roleMode='employer'),
 * and Admin (roleMode='admin') via roleMode & onActionPress.
 */
export function JobCard({
  job,
  roleMode = 'candidate',
  onPress,
  onActionPress,
  isCompared = false,
  onToggleCompare,
  style,
}) {
  const { isCompact, scaleFont } = useResponsive();
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const [menuVisible, setMenuVisible] = useState(false);

  const isFeatured = Boolean(job.has_active_featured || job.is_featured);
  const avatarSize = isCompact ? 42 : 48;

  const handleToggleCompare = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, { toValue: 0.96, duration: 85, useNativeDriver: true }),
      Animated.timing(scaleAnim, { toValue: 1, duration: 110, useNativeDriver: true }),
    ]).start();
    onToggleCompare?.(job);
  };

  return (
    <Animated.View style={[{ transform: [{ scale: scaleAnim }] }, style]}>
      <Card
        mode="elevated"
        style={[styles.card, isFeatured && styles.featuredCard]}
        onPress={onPress}
      >
        <Card.Content style={[styles.content, isCompact && styles.contentCompact]}>
          {/* Header: Avatar/Logo + Title + Company + Featured Badge / Employer Menu */}
          <View style={styles.headerRow}>
            {job.company_logo_url ? (
              <Avatar.Image size={avatarSize} source={{ uri: job.company_logo_url }} style={styles.logo} />
            ) : (
              <Avatar.Text
                size={avatarSize}
                label={(job.company_name || 'JP').slice(0, 2).toUpperCase()}
                style={{ backgroundColor: COLORS.primarySoft }}
                color={COLORS.primary}
              />
            )}

            <View style={styles.titleBox}>
              <View style={styles.titleTopRow}>
                <Text
                  numberOfLines={2}
                  style={[styles.title, { fontSize: scaleFont(15.5), lineHeight: scaleFont(21) }]}
                >
                  {job.title}
                </Text>
                {isFeatured ? (
                  <Badge style={styles.featuredBadge}>Nổi bật</Badge>
                ) : null}
              </View>
              <Text variant="bodySmall" numberOfLines={1} style={styles.companyName}>
                {job.company_name}
              </Text>
            </View>

            {roleMode === 'employer' && (
              <Menu
                visible={menuVisible}
                onDismiss={() => setMenuVisible(false)}
                anchor={
                  <IconButton
                    icon="dots-vertical"
                    size={20}
                    onPress={() => setMenuVisible(true)}
                    style={{ margin: 0 }}
                  />
                }
              >
                <Menu.Item
                  leadingIcon="pencil-outline"
                  title="Chỉnh sửa tin"
                  onPress={() => {
                    setMenuVisible(false);
                    onActionPress?.('edit', job);
                  }}
                />
                <Menu.Item
                  leadingIcon="delete-outline"
                  title="Xóa tin"
                  onPress={() => {
                    setMenuVisible(false);
                    onActionPress?.('delete', job);
                  }}
                />
              </Menu>
            )}
          </View>

          {/* Info Chips: Salary (secondary teal), Location, Category, Experience */}
          <View style={styles.chipRow}>
            <Chip
              compact
              icon="cash"
              style={styles.salaryChip}
              textStyle={styles.salaryChipText}
            >
              {formatSalaryRange(job.salary_min, job.salary_max)}
            </Chip>
            <Chip compact icon="map-marker-outline" style={styles.metaChip} textStyle={styles.metaChipText}>
              {job.location_name}
            </Chip>
            <Chip compact icon="briefcase-outline" style={styles.metaChip} textStyle={styles.metaChipText}>
              {job.category_name}
            </Chip>
            {roleMode !== 'candidate' && <StatusChip status={job.status} />}
          </View>

          {/* Footer by roleMode */}
          {roleMode === 'candidate' && (
            <View style={styles.footerRow}>
              <Text variant="labelSmall" style={styles.deadline}>
                KN: {job.experience_years} năm · Hạn: {job.deadline}
              </Text>
              <View style={styles.compareCheckWrap}>
                <Checkbox.Android
                  status={isCompared ? 'checked' : 'unchecked'}
                  color={COLORS.primary}
                  onPress={handleToggleCompare}
                />
                <Text
                  variant="labelMedium"
                  onPress={handleToggleCompare}
                  style={{ color: isCompared ? COLORS.primary : COLORS.inkBody, fontWeight: '600' }}
                >
                  So sánh
                </Text>
              </View>
            </View>
          )}

          {roleMode === 'employer' && (
            <View style={styles.footerActions}>
              <Chip compact icon="account-group-outline" style={styles.countChip}>
                {job.application_count || 0} ứng viên
              </Chip>
              <View style={styles.actionBtns}>
                <Button
                  compact
                  mode="outlined"
                  icon="account-search-outline"
                  onPress={() => onActionPress?.('applicants', job)}
                >
                  Ứng viên
                </Button>
                <Button
                  compact
                  mode="contained"
                  buttonColor={COLORS.featured}
                  icon="fire"
                  onPress={() => onActionPress?.('boost', job)}
                >
                  Đẩy nổi bật
                </Button>
              </View>
            </View>
          )}

          {roleMode === 'admin' && (
            <View style={styles.footerActions}>
              <Text variant="labelSmall" style={styles.deadline}>
                Hạn: {job.deadline} · {job.application_count || 0} hồ sơ
              </Text>
              <View style={styles.actionBtns}>
                <Button
                  compact
                  mode="outlined"
                  textColor={job.status === 'HIDDEN' ? COLORS.success : COLORS.error}
                  onPress={() => onActionPress?.('toggle_hide', job)}
                >
                  {job.status === 'HIDDEN' ? 'Hiện lại' : 'Ẩn vi phạm'}
                </Button>
                <Button
                  compact
                  mode="contained-tonal"
                  onPress={() => onActionPress?.('toggle_featured', job)}
                >
                  {job.is_featured ? 'Tắt nổi bật' : 'Bật nổi bật'}
                </Button>
              </View>
            </View>
          )}
        </Card.Content>
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginVertical: 6,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
  },
  featuredCard: {
    backgroundColor: COLORS.surfaceWarm,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.featured,
  },
  content: { paddingVertical: 14, paddingHorizontal: 14 },
  contentCompact: { paddingVertical: 11, paddingHorizontal: 11 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  logo: { backgroundColor: COLORS.surface },
  titleBox: { flex: 1, minWidth: 0 },
  titleTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6 },
  title: { flex: 1, fontWeight: '700', color: COLORS.ink },
  featuredBadge: {
    backgroundColor: COLORS.featured,
    color: '#FFFFFF',
    fontWeight: '700',
    paddingHorizontal: 7,
    alignSelf: 'flex-start',
  },
  companyName: { color: COLORS.inkMuted, marginTop: 3 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  salaryChip: { backgroundColor: COLORS.secondarySoft, borderRadius: 6 },
  salaryChipText: { color: COLORS.secondaryDark, fontWeight: '700', fontSize: 12 },
  metaChip: { backgroundColor: '#F1F5F9', borderRadius: 6 },
  metaChipText: { color: COLORS.inkBody, fontSize: 11.5 },
  footerRow: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#EDF2F7',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  deadline: { color: COLORS.inkMuted },
  compareCheckWrap: { flexDirection: 'row', alignItems: 'center' },
  footerActions: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EDF2F7',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  countChip: { backgroundColor: COLORS.primarySoft },
  actionBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
