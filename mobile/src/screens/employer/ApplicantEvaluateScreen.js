import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import {
  ActivityIndicator,
  Appbar,
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  IconButton,
  Modal,
  Portal,
  SegmentedButtons,
  Text,
  TextInput,
} from 'react-native-paper';
import { WebView } from 'react-native-webview';
import { StatusChip } from '../../components/common/StatusChip';
import { useAuth } from '../../context/AuthContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError } from '../../services/apiClient';
import { applicationService } from '../../services/applicationService';
import { COLORS } from '../../theme/theme';

/**
 * SCR-E04: ApplicantEvaluateScreen (Wireframe Spec 1.3C)
 * Xem CV (WebBrowser/PDF Viewer), thanh chấm điểm 1–5 Sao, SegmentedButtons đổi trạng thái,
 * TextInput ghi chú nội bộ, Button Lưu.
 */
export function ApplicantEvaluateScreen({ route, navigation }) {
  const { application, jobTitle } = route.params;
  const { showSnackbar } = useAuth();
  const { horizontalPadding, centeredFormStyle } = useResponsive();

  const [rating, setRating] = useState(application.rating_score || 0);
  const [status, setStatus] = useState(application.status || 'REVIEWING');
  const [note, setNote] = useState(application.employer_note || '');
  const [saving, setSaving] = useState(false);
  const [cvModalVisible, setCvModalVisible] = useState(false);

  const openCvInline = () => {
    if (!application.cv_url) {
      showSnackbar('Ứng viên chưa đính kèm liên kết CV.', true);
      return;
    }
    setCvModalVisible(true);
  };

  const openCvExternal = async () => {
    if (!application.cv_url) return;
    await WebBrowser.openBrowserAsync(application.cv_url);
  };

  const getViewerUrl = (url) => {
    if (!url) return '';
    const isPdf = url.toLowerCase().includes('.pdf');
    if (Platform.OS === 'android' && isPdf) {
      return `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(url)}`;
    }
    return url;
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        status,
        employer_note: note.trim(),
      };
      if (rating >= 1 && rating <= 5) {
        payload.rating_score = rating;
      }
      await applicationService.evaluateApplication(application.id, payload);
      showSnackbar('Đã lưu đánh giá và cập nhật trạng thái ứng viên!');
      navigation.goBack();
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể lưu đánh giá ứng viên.'), true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction color="#FFFFFF" onPress={() => navigation.goBack()} />
        <Appbar.Content
          title="Đánh giá Ứng viên"
          subtitle={jobTitle || application.job_title}
          titleStyle={styles.appbarTitle}
          subtitleStyle={styles.appbarSub}
        />
      </Appbar.Header>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingHorizontal: horizontalPadding }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={centeredFormStyle}>
            {/* Candidate Summary Card */}
            <Card mode="elevated" style={styles.card}>
              <Card.Content>
                <View style={styles.candidateRow}>
                  {application.candidate_avatar_url ? (
                    <Avatar.Image size={56} source={{ uri: application.candidate_avatar_url }} />
                  ) : (
                    <Avatar.Text
                      size={56}
                      label={(application.candidate_name || 'UV').slice(0, 2).toUpperCase()}
                      style={{ backgroundColor: COLORS.primarySoft }}
                      color={COLORS.primary}
                    />
                  )}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.nameRow}>
                      <Text variant="titleMedium" style={styles.name} numberOfLines={1}>
                        {application.candidate_name || application.candidate_username}
                      </Text>
                      {application.candidate_is_priority && (
                        <Badge style={styles.priorityBadge}>Ưu tiên</Badge>
                      )}
                    </View>
                    <Text variant="bodySmall" style={{ color: COLORS.inkMuted, marginTop: 2 }}>
                      {application.candidate_email}
                    </Text>
                    <View style={{ marginTop: 6, alignSelf: 'flex-start' }}>
                      <StatusChip status={status} />
                    </View>
                  </View>
                </View>

                {application.cover_letter ? (
                  <>
                    <Divider style={{ marginVertical: 12 }} />
                    <Text variant="labelLarge" style={{ color: COLORS.primary, fontWeight: '700' }}>
                      Thư giới thiệu (Cover Letter)
                    </Text>
                    <Text variant="bodyMedium" style={{ color: COLORS.inkBody, marginTop: 4, lineHeight: 20 }}>
                      {application.cover_letter}
                    </Text>
                  </>
                ) : null}

                <View style={styles.cvBtnRow}>
                  <Button
                    mode="contained-tonal"
                    icon="file-pdf-box"
                    onPress={openCvInline}
                    style={{ flex: 1, borderRadius: 10 }}
                  >
                    Xem CV
                  </Button>
                  <Button
                    mode="contained"
                    icon="chat-outline"
                    onPress={() =>
                      navigation.navigate('Chat', {
                        applicationId: application.id,
                        peerName: application.candidate_name || application.candidate_username,
                        jobTitle: jobTitle || application.job_title,
                      })
                    }
                    style={{ flex: 1, borderRadius: 10 }}
                  >
                    Nhắn tin
                  </Button>
                  <Button
                    mode="outlined"
                    icon="open-in-new"
                    compact
                    onPress={openCvExternal}
                    disabled={!application.cv_url}
                    style={{ borderRadius: 10 }}
                  >
                    Mở ngoài
                  </Button>
                </View>
              </Card.Content>
            </Card>

            {/* Rating & Evaluation Card */}
            <Card mode="elevated" style={styles.card}>
              <Card.Content>
                <Text variant="titleMedium" style={styles.sectionTitle}>
                  1. Chấm điểm chất lượng hồ sơ (1–5 Sao)
                </Text>
                <View style={styles.starsRow}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <TouchableOpacity
                      key={star}
                      onPress={() => setRating(star)}
                      activeOpacity={0.7}
                      style={styles.starBtn}
                    >
                      <MaterialCommunityIcons
                        name={star <= rating ? 'star' : 'star-outline'}
                        size={38}
                        color={star <= rating ? COLORS.featured : COLORS.borderStrong}
                      />
                    </TouchableOpacity>
                  ))}
                </View>
                <Text variant="bodySmall" style={{ textAlign: 'center', color: COLORS.inkMuted, marginBottom: 14 }}>
                  {rating > 0 ? `Điểm đánh giá: ${rating}/5 sao` : 'Chạm vào ngôi sao để chấm điểm'}
                </Text>

                <Divider style={{ marginBottom: 14 }} />

                <Text variant="titleMedium" style={styles.sectionTitle}>
                  2. Cập nhật trạng thái xét tuyển
                </Text>
                <SegmentedButtons
                  value={status}
                  onValueChange={setStatus}
                  density="small"
                  buttons={[
                    { value: 'PENDING', label: 'Mới nộp' },
                    { value: 'REVIEWING', label: 'Đang xem' },
                    { value: 'INTERVIEW', label: 'Phỏng vấn' },
                  ]}
                  style={{ marginBottom: 8 }}
                />
                <SegmentedButtons
                  value={status}
                  onValueChange={setStatus}
                  density="small"
                  buttons={[
                    { value: 'OFFERED', label: 'Trúng tuyển', icon: 'check-circle-outline' },
                    { value: 'REJECTED', label: 'Từ chối', icon: 'close-circle-outline' },
                  ]}
                  style={{ marginBottom: 16 }}
                />

                <Text variant="titleMedium" style={styles.sectionTitle}>
                  3. Ghi chú nội bộ
                </Text>
                <TextInput
                  label="Ghi chú đánh giá (chỉ NTD xem)"
                  mode="outlined"
                  multiline
                  numberOfLines={4}
                  placeholder="Nhận xét về kỹ năng chuyên môn, mức lương đề xuất, lịch phỏng vấn..."
                  value={note}
                  onChangeText={setNote}
                  style={styles.input}
                />

                <Button
                  mode="contained"
                  icon="content-save-check-outline"
                  loading={saving}
                  disabled={saving}
                  onPress={handleSave}
                  contentStyle={{ paddingVertical: 6 }}
                  style={styles.saveBtn}
                >
                  Lưu đánh giá
                </Button>
              </Card.Content>
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      {/* Embedded WebView / PDF Viewer Modal (Wireframe Spec SCR-E04) */}
      <Portal>
        <Modal
          visible={cvModalVisible}
          onDismiss={() => setCvModalVisible(false)}
          contentContainerStyle={styles.cvModal}
        >
          <View style={styles.cvModalHeader}>
            <Text variant="titleMedium" style={{ fontWeight: '700', color: COLORS.ink, flex: 1 }} numberOfLines={1}>
              CV: {application.candidate_name || application.candidate_username}
            </Text>
            <IconButton icon="open-in-new" size={20} onPress={openCvExternal} style={{ margin: 0 }} />
            <IconButton icon="close" size={22} onPress={() => setCvModalVisible(false)} style={{ margin: 0 }} />
          </View>
          <Divider />
          <View style={styles.webViewWrap}>
            {application.cv_url ? (
              <WebView
                source={{ uri: getViewerUrl(application.cv_url) }}
                startInLoadingState
                renderLoading={() => (
                  <View style={styles.webLoading}>
                    <ActivityIndicator size="large" color={COLORS.primary} />
                  </View>
                )}
              />
            ) : null}
          </View>
        </Modal>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  appbar: { backgroundColor: COLORS.primary },
  appbarTitle: { color: '#FFFFFF', fontWeight: '700' },
  appbarSub: { color: '#BBDEFB' },
  scroll: { paddingVertical: 14, paddingBottom: 36 },
  card: { backgroundColor: COLORS.surface, borderRadius: 14, marginBottom: 14 },
  candidateRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  name: { fontWeight: '800', color: COLORS.ink },
  priorityBadge: { backgroundColor: COLORS.featured, color: '#FFFFFF', fontWeight: '700', paddingHorizontal: 7 },
  sectionTitle: { fontWeight: '700', color: COLORS.primary, marginBottom: 10 },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 4 },
  starBtn: { padding: 4 },
  input: { backgroundColor: COLORS.surface },
  saveBtn: { marginTop: 18, borderRadius: 10 },
  cvBtnRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  cvModal: {
    backgroundColor: COLORS.surface,
    marginHorizontal: 12,
    borderRadius: 16,
    height: '82%',
    maxWidth: 720,
    width: '94%',
    alignSelf: 'center',
    overflow: 'hidden',
  },
  cvModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 8,
  },
  webViewWrap: { flex: 1, backgroundColor: COLORS.background },
  webLoading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
});
