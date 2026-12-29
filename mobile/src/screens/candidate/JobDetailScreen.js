import * as DocumentPicker from 'expo-document-picker';
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Appbar,
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  Dialog,
  Divider,
  HelperText,
  Portal,
  RadioButton,
  Surface,
  Text,
  TextInput,
} from 'react-native-paper';
import { useAuth } from '../../context/AuthContext';
import { useCompare } from '../../context/CompareContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError } from '../../services/apiClient';
import { applicationService } from '../../services/applicationService';
import { jobService } from '../../services/jobService';
import { COLORS, formatSalaryRange, stripHtml } from '../../theme/theme';

const MAX_CV_BYTES = 5 * 1024 * 1024; // 5MB per BR-31

/**
 * SCR-C03: JobDetailScreen (Wireframe Spec 1.3B)
 * Appbar.BackAction, Header Card (Logo, Title, Company, Salary), Chips (KN, Địa điểm, Hạn nộp),
 * Divider, Sticky bottom Button ("Ứng tuyển ngay" / "Đã ứng tuyển"), ApplyDialog.
 */
export function JobDetailScreen({ route, navigation }) {
  const { jobId } = route.params;
  const { user, showSnackbar } = useAuth();
  const { isSelectedForCompare, toggleJobForCompare } = useCompare();
  const { horizontalPadding, centeredContentStyle, scaleFont } = useResponsive();

  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hasApplied, setHasApplied] = useState(false);

  // ApplyDialog state
  const [applyVisible, setApplyVisible] = useState(false);
  const hasDefaultCv = Boolean(user?.candidate_profile?.default_cv_url);
  const [cvMode, setCvMode] = useState(hasDefaultCv ? 'default' : 'upload');
  const [cvFile, setCvFile] = useState(null);
  const [coverLetter, setCoverLetter] = useState('');
  const [applyError, setApplyError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadJob = useCallback(async () => {
    setLoading(true);
    try {
      const data = await jobService.getJobDetail(jobId);
      setJob(data);
      if (user?.role === 'CANDIDATE') {
        try {
          const appsRes = await applicationService.getMyApplications();
          const apps = appsRes.results || appsRes || [];
          setHasApplied(apps.some((a) => a.job === jobId || a.job_id === jobId));
        } catch {
          // Non-critical check
        }
      }
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể tải chi tiết tin tuyển dụng.'), true);
    } finally {
      setLoading(false);
    }
  }, [jobId, user?.role, showSnackbar]);

  useEffect(() => {
    loadJob();
  }, [loadJob]);

  const pickCvFile = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/jpeg', 'image/png'],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    if (asset.size && asset.size > MAX_CV_BYTES) {
      setApplyError('File CV vượt quá 5 MB. Vui lòng chọn file nhỏ hơn.');
      return;
    }
    setCvFile({
      uri: asset.uri,
      name: asset.name || `cv_${Date.now()}.pdf`,
      type: asset.mimeType || 'application/pdf',
    });
    setApplyError('');
  };

  const handleApply = async () => {
    setApplyError('');
    if (cvMode === 'upload' && !cvFile) {
      setApplyError('Vui lòng chọn file CV (PDF hoặc Ảnh ≤ 5 MB).');
      return;
    }
    if (cvMode === 'default' && !hasDefaultCv) {
      setApplyError('Bạn chưa có CV mặc định. Vui lòng tải file CV mới.');
      return;
    }

    const formData = new FormData();
    formData.append('cover_letter', coverLetter.trim());
    if (cvMode === 'upload' && cvFile) {
      formData.append('cv_file', cvFile);
    } else {
      formData.append('use_default_cv', 'true');
    }

    setSubmitting(true);
    try {
      await applicationService.applyJob(jobId, formData);
      setHasApplied(true);
      setApplyVisible(false);
      setCvFile(null);
      setCoverLetter('');
      showSnackbar('Nộp hồ sơ ứng tuyển thành công!');
    } catch (err) {
      const msg = extractApiError(err, 'Không thể nộp hồ sơ ứng tuyển.');
      setApplyError(msg);
      showSnackbar(msg, true);
    } finally {
      setSubmitting(false);
    }
  };

  const isCompared = job ? isSelectedForCompare(job.id) : false;

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction color="#FFFFFF" onPress={() => navigation.goBack()} />
        <Appbar.Content title="Chi tiết việc làm" titleStyle={styles.appbarTitle} />
        {job && user?.role === 'CANDIDATE' && (
          <Appbar.Action
            icon={isCompared ? 'scale-balance' : 'compare-horizontal'}
            color={isCompared ? '#FFE082' : '#FFFFFF'}
            onPress={() => toggleJobForCompare(job)}
          />
        )}
      </Appbar.Header>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : !job ? (
        <View style={styles.center}>
          <Text variant="bodyMedium">Không tìm thấy thông tin việc làm.</Text>
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={[
              styles.scroll,
              centeredContentStyle,
              { paddingHorizontal: horizontalPadding },
            ]}
          >
            {/* Header Card */}
            <Card mode="elevated" style={styles.headerCard}>
              <Card.Content>
                <View style={styles.companyRow}>
                  {job.company_logo_url ? (
                    <Avatar.Image size={56} source={{ uri: job.company_logo_url }} />
                  ) : (
                    <Avatar.Text
                      size={56}
                      label={(job.company_name || 'JP').slice(0, 2).toUpperCase()}
                      style={{ backgroundColor: COLORS.primarySoft }}
                      color={COLORS.primary}
                    />
                  )}
                  <View style={styles.titleCol}>
                    <View style={styles.titleLine}>
                      <Text style={[styles.title, { fontSize: scaleFont(18) }]}>{job.title}</Text>
                      {(job.has_active_featured || job.is_featured) && (
                        <Badge style={styles.featuredBadge}>Nổi bật</Badge>
                      )}
                    </View>
                    <Text variant="titleSmall" style={styles.companyName}>
                      {job.company_name}
                    </Text>
                  </View>
                </View>

                <View style={styles.salaryBox}>
                  <Text variant="labelSmall" style={styles.salaryLabel}>
                    Mức lương
                  </Text>
                  <Text variant="titleMedium" style={styles.salaryValue}>
                    {formatSalaryRange(job.salary_min, job.salary_max)}
                  </Text>
                </View>

                <View style={styles.chipRow}>
                  <Chip compact icon="briefcase-clock-outline" style={styles.metaChip}>
                    KN: {job.experience_years} năm
                  </Chip>
                  <Chip compact icon="map-marker-outline" style={styles.metaChip}>
                    {job.location_name}
                  </Chip>
                  <Chip compact icon="tag-outline" style={styles.metaChip}>
                    {job.category_name}
                  </Chip>
                  <Chip compact icon="calendar-clock" style={styles.metaChip}>
                    Hạn nộp: {job.deadline}
                  </Chip>
                </View>
              </Card.Content>
            </Card>

            {/* Body Sections */}
            <Card mode="elevated" style={styles.detailCard}>
              <Card.Content>
                <Text variant="titleMedium" style={styles.sectionTitle}>
                  Mô tả công việc
                </Text>
                <Text variant="bodyMedium" style={styles.sectionBody}>
                  {stripHtml(job.description)}
                </Text>

                <Divider style={styles.divider} />

                <Text variant="titleMedium" style={styles.sectionTitle}>
                  Yêu cầu ứng viên
                </Text>
                <Text variant="bodyMedium" style={styles.sectionBody}>
                  {stripHtml(job.requirements)}
                </Text>

                <Divider style={styles.divider} />

                <Text variant="titleMedium" style={styles.sectionTitle}>
                  Chế độ đãi ngộ & Phúc lợi
                </Text>
                <Text variant="bodyMedium" style={styles.sectionBody}>
                  {stripHtml(job.benefits)}
                </Text>
              </Card.Content>
            </Card>
          </ScrollView>

          {/* Sticky Bottom Action Bar */}
          {user?.role === 'CANDIDATE' && (
            <Surface style={styles.stickyBar} elevation={4}>
              <View style={[styles.stickyInner, centeredContentStyle, { paddingHorizontal: horizontalPadding }]}>
                <Button
                  mode="outlined"
                  icon="scale-balance"
                  onPress={() => toggleJobForCompare(job)}
                  style={styles.compareBtn}
                >
                  {isCompared ? 'Đã chọn' : 'So sánh'}
                </Button>
                <Button
                  mode="contained"
                  icon={hasApplied ? 'check-circle' : 'send-outline'}
                  buttonColor={hasApplied ? COLORS.success : COLORS.primary}
                  disabled={hasApplied}
                  onPress={() => {
                    setCvMode(hasDefaultCv ? 'default' : 'upload');
                    setApplyError('');
                    setApplyVisible(true);
                  }}
                  style={styles.applyBtn}
                >
                  {hasApplied ? 'Đã ứng tuyển' : 'Ứng tuyển ngay'}
                </Button>
              </View>
            </Surface>
          )}
        </>
      )}

      {/* ApplyDialog */}
      <Portal>
        <Dialog visible={applyVisible} onDismiss={() => setApplyVisible(false)} style={styles.dialog}>
          <Dialog.Title style={{ fontWeight: '700', color: COLORS.ink }}>
            Nộp hồ sơ ứng tuyển
          </Dialog.Title>
          <Dialog.Content>
            <Text variant="bodySmall" style={{ color: COLORS.inkMuted, marginBottom: 10 }}>
              Vị trí: {job?.title}
            </Text>

            <RadioButton.Group value={cvMode} onValueChange={setCvMode}>
              <RadioButton.Item
                label={hasDefaultCv ? 'Dùng CV mặc định trong hồ sơ' : 'CV mặc định (chưa tải lên)'}
                value="default"
                disabled={!hasDefaultCv}
                style={{ paddingHorizontal: 0 }}
              />
              <RadioButton.Item
                label="Tải file CV mới (PDF / Ảnh ≤ 5 MB)"
                value="upload"
                style={{ paddingHorizontal: 0 }}
              />
            </RadioButton.Group>

            {cvMode === 'upload' && (
              <Button
                mode="outlined"
                icon="file-upload-outline"
                onPress={pickCvFile}
                style={{ marginTop: 4, marginBottom: 10 }}
              >
                {cvFile ? cvFile.name : 'Chọn file CV từ thiết bị'}
              </Button>
            )}

            <TextInput
              label="Thư giới thiệu (Cover Letter)"
              mode="outlined"
              multiline
              numberOfLines={3}
              placeholder="Giới thiệu ngắn gọn về kinh nghiệm và lý do bạn phù hợp..."
              value={coverLetter}
              onChangeText={setCoverLetter}
              style={{ marginTop: 6, backgroundColor: COLORS.surface }}
            />

            {applyError ? <HelperText type="error" visible>{applyError}</HelperText> : null}
          </Dialog.Content>
          <Dialog.Actions>
            <Button textColor={COLORS.inkMuted} onPress={() => setApplyVisible(false)} disabled={submitting}>
              Hủy
            </Button>
            <Button mode="contained" loading={submitting} disabled={submitting} onPress={handleApply}>
              Gửi hồ sơ
            </Button>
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingVertical: 14, paddingBottom: 100 },
  headerCard: { backgroundColor: COLORS.surface, borderRadius: 14, marginBottom: 12 },
  companyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  titleCol: { flex: 1, minWidth: 0 },
  titleLine: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6 },
  title: { flex: 1, fontWeight: '800', color: COLORS.ink, lineHeight: 24 },
  featuredBadge: { backgroundColor: COLORS.featured, color: '#FFFFFF', fontWeight: '700', paddingHorizontal: 7 },
  companyName: { color: COLORS.inkMuted, marginTop: 4 },
  salaryBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 10,
    backgroundColor: COLORS.secondarySoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  salaryLabel: { color: COLORS.secondaryDark, fontWeight: '600' },
  salaryValue: { color: COLORS.secondaryDark, fontWeight: '800' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  metaChip: { backgroundColor: '#F1F5F9' },
  detailCard: { backgroundColor: COLORS.surface, borderRadius: 14 },
  sectionTitle: { fontWeight: '700', color: COLORS.primary, marginBottom: 6 },
  sectionBody: { color: COLORS.inkBody, lineHeight: 22 },
  divider: { marginVertical: 14 },
  stickyBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 10,
  },
  stickyInner: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  compareBtn: { borderRadius: 10, borderColor: COLORS.primary },
  applyBtn: { flex: 1, borderRadius: 10 },
  dialog: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    maxWidth: 520,
    width: '92%',
    alignSelf: 'center',
  },
});
