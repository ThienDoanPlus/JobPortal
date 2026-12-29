import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, Divider, IconButton, Modal, Portal, Text, TextInput } from 'react-native-paper';
import { COLORS } from '../../theme/theme';

/**
 * SCR-C02: FilterModal (Wireframe Spec 1.3B)
 * Portal + Modal, Chip (Ngành nghề, Địa điểm), TextInput (Lương từ – đến), Button ("Áp dụng" / "Đặt lại").
 */
export function FilterModal({
  visible,
  categories = [],
  locations = [],
  initialFilters,
  onDismiss,
  onApply,
}) {
  const [categoryId, setCategoryId] = useState(initialFilters?.category || null);
  const [locationId, setLocationId] = useState(initialFilters?.location || null);
  const [salaryMin, setSalaryMin] = useState(initialFilters?.salary_min || '');
  const [salaryMax, setSalaryMax] = useState(initialFilters?.salary_max || '');
  const [company, setCompany] = useState(initialFilters?.company || '');

  useEffect(() => {
    if (visible) {
      setCategoryId(initialFilters?.category || null);
      setLocationId(initialFilters?.location || null);
      setSalaryMin(initialFilters?.salary_min || '');
      setSalaryMax(initialFilters?.salary_max || '');
      setCompany(initialFilters?.company || '');
    }
  }, [visible, initialFilters]);

  const handleReset = () => {
    setCategoryId(null);
    setLocationId(null);
    setSalaryMin('');
    setSalaryMax('');
    setCompany('');
    onApply({
      category: null,
      location: null,
      salary_min: '',
      salary_max: '',
      company: '',
    });
  };

  const handleApply = () => {
    onApply({
      category: categoryId,
      location: locationId,
      salary_min: salaryMin.trim(),
      salary_max: salaryMax.trim(),
      company: company.trim(),
    });
  };

  return (
    <Portal>
      <Modal
        visible={visible}
        onDismiss={onDismiss}
        contentContainerStyle={styles.modalContainer}
      >
        <View style={styles.header}>
          <Text variant="titleMedium" style={styles.title}>
            Bộ lọc tìm kiếm nâng cao
          </Text>
          <IconButton icon="close" size={22} onPress={onDismiss} style={{ margin: 0 }} />
        </View>
        <Divider />

        <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
          <Text variant="labelLarge" style={styles.sectionTitle}>
            Ngành nghề / Lĩnh vực
          </Text>
          <View style={styles.chipWrap}>
            {categories.map((cat) => {
              const selected = categoryId === cat.id;
              return (
                <Chip
                  key={cat.id}
                  selected={selected}
                  showSelectedCheck
                  onPress={() => setCategoryId(selected ? null : cat.id)}
                  style={[styles.chip, selected && styles.chipSelected]}
                  textStyle={selected ? styles.chipTextSelected : undefined}
                >
                  {cat.name}
                </Chip>
              );
            })}
          </View>

          <Text variant="labelLarge" style={styles.sectionTitle}>
            Địa điểm làm việc
          </Text>
          <View style={styles.chipWrap}>
            {locations.map((loc) => {
              const selected = locationId === loc.id;
              return (
                <Chip
                  key={loc.id}
                  selected={selected}
                  showSelectedCheck
                  onPress={() => setLocationId(selected ? null : loc.id)}
                  style={[styles.chip, selected && styles.chipSelected]}
                  textStyle={selected ? styles.chipTextSelected : undefined}
                >
                  {loc.name}
                </Chip>
              );
            })}
          </View>

          <Text variant="labelLarge" style={styles.sectionTitle}>
            Khoảng mức lương (VNĐ)
          </Text>
          <View style={styles.salaryRow}>
            <TextInput
              label="Lương từ (VNĐ)"
              mode="outlined"
              keyboardType="numeric"
              placeholder="VD: 15000000"
              value={salaryMin}
              onChangeText={setSalaryMin}
              style={[styles.input, styles.halfInput]}
            />
            <TextInput
              label="Lương đến (VNĐ)"
              mode="outlined"
              keyboardType="numeric"
              placeholder="VD: 35000000"
              value={salaryMax}
              onChangeText={setSalaryMax}
              style={[styles.input, styles.halfInput]}
            />
          </View>

          <Text variant="labelLarge" style={styles.sectionTitle}>
            Tên công ty
          </Text>
          <TextInput
            label="Nhập tên doanh nghiệp"
            mode="outlined"
            placeholder="VD: FPT, Viettel..."
            value={company}
            onChangeText={setCompany}
            left={<TextInput.Icon icon="domain" />}
            style={styles.input}
          />
        </ScrollView>

        <Divider />
        <View style={styles.footer}>
          <Button mode="outlined" onPress={handleReset} style={styles.footerBtn}>
            Đặt lại
          </Button>
          <Button mode="contained" onPress={handleApply} style={styles.footerBtn}>
            Áp dụng
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  modalContainer: {
    backgroundColor: COLORS.surface,
    marginHorizontal: 16,
    borderRadius: 16,
    maxHeight: '85%',
    maxWidth: 580,
    width: '92%',
    alignSelf: 'center',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  title: { fontWeight: '700', color: COLORS.ink },
  body: { maxHeight: 460 },
  bodyContent: { padding: 18, paddingBottom: 24 },
  sectionTitle: { color: COLORS.primary, fontWeight: '700', marginTop: 10, marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  chip: { backgroundColor: COLORS.background },
  chipSelected: { backgroundColor: COLORS.primarySoft },
  chipTextSelected: { color: COLORS.primaryDark, fontWeight: '700' },
  salaryRow: { flexDirection: 'row', gap: 10 },
  halfInput: { flex: 1 },
  input: { backgroundColor: COLORS.surface },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  footerBtn: { flex: 1, borderRadius: 10 },
});
