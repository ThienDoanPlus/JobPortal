import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  Appbar,
  Button,
  HelperText,
  Menu,
  Surface,
  TextInput,
} from 'react-native-paper';
import { DatePickerField } from '../../components/common/DatePickerField';
import { useAuth } from '../../context/AuthContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError } from '../../services/apiClient';
import { jobService } from '../../services/jobService';
import { COLORS, stripHtml } from '../../theme/theme';

const getTomorrowDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d;
};

const getDefaultDeadline = () => {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/**
 * SCR-E02: JobFormScreen (Wireframe Spec 1.3C)
 * ScrollView + KeyboardAvoidingView, TextInput (Tiêu đề, Mô tả, Yêu cầu, Phúc lợi, Lương Min/Max, Năm KN),
 * Dropdown chọn Ngành/Địa điểm (Menu), DatePicker Hạn nộp, Button Lưu.
 * Validate inline: salary_max >= salary_min, deadline > today.
 */
export function JobFormScreen({ route, navigation }) {
  const editingJob = route.params?.job || null;
  const { showSnackbar } = useAuth();
  const { horizontalPadding, centeredFormStyle } = useResponsive();

  const [categories, setCategories] = useState([]);
  const [locations, setLocations] = useState([]);
  const [catMenuVisible, setCatMenuVisible] = useState(false);
  const [locMenuVisible, setLocMenuVisible] = useState(false);

  const [title, setTitle] = useState(editingJob?.title || '');
  const [categoryId, setCategoryId] = useState(editingJob?.category_id || editingJob?.category || null);
  const [locationId, setLocationId] = useState(editingJob?.location_id || editingJob?.location || null);
  const [description, setDescription] = useState(stripHtml(editingJob?.description || ''));
  const [requirements, setRequirements] = useState(stripHtml(editingJob?.requirements || ''));
  const [benefits, setBenefits] = useState(stripHtml(editingJob?.benefits || ''));
  const [salaryMin, setSalaryMin] = useState(editingJob ? String(Math.round(Number(editingJob.salary_min))) : '');
  const [salaryMax, setSalaryMax] = useState(editingJob ? String(Math.round(Number(editingJob.salary_max))) : '');
  const [experienceYears, setExperienceYears] = useState(
    editingJob ? String(editingJob.experience_years ?? 1) : '1'
  );
  const [deadline, setDeadline] = useState(editingJob?.deadline || getDefaultDeadline());

  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const tomorrowDate = useMemo(() => getTomorrowDate(), []);

  useEffect(() => {
    Promise.all([jobService.getCategories(), jobService.getLocations()])
      .then(([cats, locs]) => {
        setCategories(cats || []);
        setLocations(locs || []);
        if (!categoryId && cats?.length > 0) setCategoryId(cats[0].id);
        if (!locationId && locs?.length > 0) setLocationId(locs[0].id);
      })
      .catch(() => {});
  }, []);

  const selectedCategoryName = categories.find((c) => c.id === categoryId)?.name || '';
  const selectedLocationName = locations.find((l) => l.id === locationId)?.name || '';

  const validate = () => {
    const next = {};
    if (!title.trim()) next.title = 'Tên vị trí là bắt buộc.';
    if (!categoryId) next.category = 'Vui lòng chọn Ngành nghề.';
    if (!locationId) next.location = 'Vui lòng chọn Địa điểm.';
    if (!description.trim()) next.description = 'Mô tả công việc là bắt buộc.';
    if (!requirements.trim()) next.requirements = 'Yêu cầu ứng viên là bắt buộc.';
    if (!benefits.trim()) next.benefits = 'Chế độ phúc lợi là bắt buộc.';

    const minVal = Number(salaryMin);
    const maxVal = Number(salaryMax);
    if (!salaryMin || !Number.isFinite(minVal) || minVal <= 0) {
      next.salaryMin = 'Lương tối thiểu phải > 0.';
    }
    if (!salaryMax || !Number.isFinite(maxVal) || maxVal <= 0) {
      next.salaryMax = 'Lương tối đa phải > 0.';
    } else if (Number.isFinite(minVal) && maxVal < minVal) {
      next.salaryMax = 'Lương tối đa phải lớn hơn hoặc bằng lương tối thiểu (BR-20).';
    }

    const expVal = Number(experienceYears);
    if (experienceYears === '' || !Number.isFinite(expVal) || expVal < 0) {
      next.experienceYears = 'Số năm kinh nghiệm phải >= 0.';
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline.trim())) {
      next.deadline = 'Vui lòng chọn ngày hạn nộp hợp lệ.';
    } else {
      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;
      if (deadline.trim() <= todayStr) {
        next.deadline = 'Thời hạn tuyển dụng phải lớn hơn ngày hôm nay (BR-20).';
      }
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) {
      showSnackbar('Vui lòng kiểm tra các thông tin báo lỗi.', true);
      return;
    }

    const payload = {
      title: title.trim(),
      category_id: categoryId,
      location_id: locationId,
      description: description.trim(),
      requirements: requirements.trim(),
      benefits: benefits.trim(),
      salary_min: Number(salaryMin),
      salary_max: Number(salaryMax),
      experience_years: Number(experienceYears),
      deadline: deadline.trim(),
    };

    setSaving(true);
    try {
      if (editingJob) {
        await jobService.updateEmployerJob(editingJob.id, payload);
        showSnackbar('Cập nhật tin tuyển dụng thành công!');
      } else {
        await jobService.createEmployerJob(payload);
        showSnackbar('Đăng tin tuyển dụng mới thành công!');
      }
      navigation.goBack();
    } catch (err) {
      showSnackbar(extractApiError(err, 'Không thể lưu tin tuyển dụng.'), true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction color="#FFFFFF" onPress={() => navigation.goBack()} />
        <Appbar.Content
          title={editingJob ? 'Chỉnh sửa tin tuyển dụng' : 'Đăng tin tuyển dụng mới'}
          titleStyle={styles.appbarTitle}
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
          <Surface style={[styles.card, centeredFormStyle]} elevation={2}>
            <TextInput
              label="Tên vị trí tuyển dụng *"
              mode="outlined"
              value={title}
              onChangeText={setTitle}
              error={Boolean(errors.title)}
              style={styles.input}
            />
            {errors.title ? <HelperText type="error" visible>{errors.title}</HelperText> : null}

            {/* Dropdown chọn Ngành nghề */}
            <Menu
              visible={catMenuVisible}
              onDismiss={() => setCatMenuVisible(false)}
              anchor={
                <Pressable onPress={() => setCatMenuVisible(true)} style={styles.dropdownWrap}>
                  <View pointerEvents="none">
                    <TextInput
                      label="Ngành nghề *"
                      mode="outlined"
                      editable={false}
                      value={selectedCategoryName}
                      placeholder="Chọn ngành nghề"
                      error={Boolean(errors.category)}
                      left={<TextInput.Icon icon="briefcase-outline" />}
                      right={<TextInput.Icon icon="menu-down" />}
                      style={styles.input}
                    />
                  </View>
                </Pressable>
              }
            >
              {categories.map((cat) => (
                <Menu.Item
                  key={cat.id}
                  title={cat.name}
                  leadingIcon={categoryId === cat.id ? 'check' : undefined}
                  onPress={() => {
                    setCategoryId(cat.id);
                    setCatMenuVisible(false);
                    if (errors.category) setErrors((p) => ({ ...p, category: '' }));
                  }}
                />
              ))}
            </Menu>
            {errors.category ? <HelperText type="error" visible>{errors.category}</HelperText> : null}

            {/* Dropdown chọn Địa điểm */}
            <Menu
              visible={locMenuVisible}
              onDismiss={() => setLocMenuVisible(false)}
              anchor={
                <Pressable onPress={() => setLocMenuVisible(true)} style={styles.dropdownWrap}>
                  <View pointerEvents="none">
                    <TextInput
                      label="Địa điểm làm việc *"
                      mode="outlined"
                      editable={false}
                      value={selectedLocationName}
                      placeholder="Chọn địa điểm"
                      error={Boolean(errors.location)}
                      left={<TextInput.Icon icon="map-marker-outline" />}
                      right={<TextInput.Icon icon="menu-down" />}
                      style={styles.input}
                    />
                  </View>
                </Pressable>
              }
            >
              {locations.map((loc) => (
                <Menu.Item
                  key={loc.id}
                  title={loc.name}
                  leadingIcon={locationId === loc.id ? 'check' : undefined}
                  onPress={() => {
                    setLocationId(loc.id);
                    setLocMenuVisible(false);
                    if (errors.location) setErrors((p) => ({ ...p, location: '' }));
                  }}
                />
              ))}
            </Menu>
            {errors.location ? <HelperText type="error" visible>{errors.location}</HelperText> : null}

            <View style={styles.row2}>
              <View style={styles.half}>
                <TextInput
                  label="Lương tối thiểu (VNĐ) *"
                  mode="outlined"
                  keyboardType="numeric"
                  placeholder="15000000"
                  value={salaryMin}
                  onChangeText={setSalaryMin}
                  error={Boolean(errors.salaryMin)}
                  style={styles.input}
                />
                {errors.salaryMin ? <HelperText type="error" visible>{errors.salaryMin}</HelperText> : null}
              </View>
              <View style={styles.half}>
                <TextInput
                  label="Lương tối đa (VNĐ) *"
                  mode="outlined"
                  keyboardType="numeric"
                  placeholder="30000000"
                  value={salaryMax}
                  onChangeText={setSalaryMax}
                  error={Boolean(errors.salaryMax)}
                  style={styles.input}
                />
                {errors.salaryMax ? <HelperText type="error" visible>{errors.salaryMax}</HelperText> : null}
              </View>
            </View>

            <View style={styles.row2}>
              <View style={styles.half}>
                <TextInput
                  label="Kinh nghiệm (năm) *"
                  mode="outlined"
                  keyboardType="numeric"
                  value={experienceYears}
                  onChangeText={setExperienceYears}
                  error={Boolean(errors.experienceYears)}
                  style={styles.input}
                />
                {errors.experienceYears ? (
                  <HelperText type="error" visible>{errors.experienceYears}</HelperText>
                ) : null}
              </View>
              <View style={styles.half}>
                <DatePickerField
                  label="Hạn nộp hồ sơ *"
                  value={deadline}
                  minimumDate={tomorrowDate}
                  error={Boolean(errors.deadline)}
                  onChange={(d) => {
                    setDeadline(d);
                    if (errors.deadline) setErrors((p) => ({ ...p, deadline: '' }));
                  }}
                  style={{ marginTop: 8 }}
                />
                {errors.deadline ? <HelperText type="error" visible>{errors.deadline}</HelperText> : null}
              </View>
            </View>

            <TextInput
              label="Mô tả công việc *"
              mode="outlined"
              multiline
              numberOfLines={4}
              value={description}
              onChangeText={setDescription}
              error={Boolean(errors.description)}
              style={styles.input}
            />
            {errors.description ? <HelperText type="error" visible>{errors.description}</HelperText> : null}

            <TextInput
              label="Yêu cầu ứng viên *"
              mode="outlined"
              multiline
              numberOfLines={3}
              value={requirements}
              onChangeText={setRequirements}
              error={Boolean(errors.requirements)}
              style={styles.input}
            />
            {errors.requirements ? <HelperText type="error" visible>{errors.requirements}</HelperText> : null}

            <TextInput
              label="Chế độ đãi ngộ & Phúc lợi *"
              mode="outlined"
              multiline
              numberOfLines={3}
              value={benefits}
              onChangeText={setBenefits}
              error={Boolean(errors.benefits)}
              style={styles.input}
            />
            {errors.benefits ? <HelperText type="error" visible>{errors.benefits}</HelperText> : null}

            <Button
              mode="contained"
              icon="content-save-outline"
              loading={saving}
              disabled={saving}
              onPress={handleSave}
              contentStyle={{ paddingVertical: 6 }}
              style={styles.saveBtn}
            >
              {editingJob ? 'Lưu cập nhật' : 'Đăng tin tuyển dụng'}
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
  scroll: { paddingVertical: 14, paddingBottom: 36 },
  card: { backgroundColor: COLORS.surface, borderRadius: 16, padding: 18 },
  input: { marginTop: 8, backgroundColor: COLORS.surface },
  dropdownWrap: { width: '100%' },
  row2: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  saveBtn: { marginTop: 20, borderRadius: 10 },
});
