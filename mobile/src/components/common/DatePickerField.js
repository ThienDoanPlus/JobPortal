import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Button, Dialog, Portal, TextInput } from 'react-native-paper';
import { COLORS } from '../../theme/theme';

const formatLocalDate = (dateObj) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const parseLocalDate = (str, fallback = new Date()) => {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return fallback;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? fallback : dt;
};

/**
 * Reusable MD3 DatePickerField wrapping @react-native-community/datetimepicker.
 * - Android: opens native system DatePicker dialog directly.
 * - iOS: opens React Native Paper Dialog containing native graphical/spinner DateTimePicker.
 */
export function DatePickerField({
  label,
  value,
  onChange,
  placeholder = 'Chọn ngày (YYYY-MM-DD)',
  minimumDate,
  maximumDate,
  clearable = false,
  error = false,
  style,
}) {
  const [open, setOpen] = useState(false);
  const currentDate = useMemo(() => parseLocalDate(value, minimumDate || new Date()), [value, minimumDate]);
  const [tempDate, setTempDate] = useState(currentDate);

  const handleOpen = () => {
    setTempDate(currentDate);
    setOpen(true);
  };

  const handleAndroidChange = (event, selectedDate) => {
    setOpen(false);
    if (event.type === 'set' && selectedDate) {
      onChange?.(formatLocalDate(selectedDate));
    }
  };

  const handleIosConfirm = () => {
    setOpen(false);
    onChange?.(formatLocalDate(tempDate));
  };

  return (
    <View style={style}>
      <Pressable onPress={handleOpen}>
        <View pointerEvents="none">
          <TextInput
            label={label}
            mode="outlined"
            editable={false}
            value={value || ''}
            placeholder={placeholder}
            error={error}
            left={<TextInput.Icon icon="calendar-month-outline" />}
            right={
              clearable && value ? (
                <TextInput.Icon icon="close-circle-outline" />
              ) : (
                <TextInput.Icon icon="chevron-down" />
              )
            }
            style={styles.input}
          />
        </View>
      </Pressable>

      {clearable && value ? (
        <Button
          compact
          mode="text"
          icon="close"
          textColor={COLORS.inkMuted}
          onPress={() => onChange?.('')}
          style={styles.clearBtn}
        >
          Xóa ngày
        </Button>
      ) : null}

      {open && Platform.OS === 'android' && (
        <DateTimePicker
          value={currentDate}
          mode="date"
          display="calendar"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onChange={handleAndroidChange}
        />
      )}

      {open && Platform.OS === 'ios' && (
        <Portal>
          <Dialog visible={open} onDismiss={() => setOpen(false)} style={styles.dialog}>
            <Dialog.Title style={styles.dialogTitle}>{label}</Dialog.Title>
            <Dialog.Content>
              <DateTimePicker
                value={tempDate}
                mode="date"
                display="inline"
                themeVariant="light"
                accentColor={COLORS.primary}
                minimumDate={minimumDate}
                maximumDate={maximumDate}
                onChange={(_e, selectedDate) => {
                  if (selectedDate) setTempDate(selectedDate);
                }}
              />
            </Dialog.Content>
            <Dialog.Actions>
              <Button textColor={COLORS.inkMuted} onPress={() => setOpen(false)}>
                Hủy
              </Button>
              <Button mode="contained" onPress={handleIosConfirm}>
                Chọn ngày
              </Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { backgroundColor: COLORS.surface },
  clearBtn: { alignSelf: 'flex-end', marginTop: -2, marginBottom: -4 },
  dialog: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    maxWidth: 420,
    width: '92%',
    alignSelf: 'center',
  },
  dialogTitle: { fontWeight: '700', color: COLORS.ink },
});
