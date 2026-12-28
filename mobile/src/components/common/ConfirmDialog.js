import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, TextInput } from 'react-native-paper';
import { COLORS } from '../../theme/theme';

/**
 * Reusable ConfirmDialog (Wireframe Spec 1.1):
 * Supports optional mandatory reason input (e.g., Admin rejecting Employer or hiding violation job).
 */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  confirmColor = COLORS.primary,
  requireReason = false,
  reasonLabel = 'Lý do *',
  reasonPlaceholder = 'Nhập lý do chi tiết...',
  loading = false,
  onDismiss,
  onConfirm,
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (visible) {
      setReason('');
      setError('');
    }
  }, [visible]);

  const handleConfirm = () => {
    if (requireReason && !reason.trim()) {
      setError('Vui lòng nhập lý do trước khi xác nhận.');
      return;
    }
    onConfirm?.(reason.trim());
  };

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title style={styles.title}>{title}</Dialog.Title>
        <Dialog.Content>
          {message ? <Text variant="bodyMedium" style={styles.message}>{message}</Text> : null}
          {requireReason && (
            <>
              <TextInput
                label={reasonLabel}
                placeholder={reasonPlaceholder}
                mode="outlined"
                multiline
                numberOfLines={3}
                value={reason}
                onChangeText={(txt) => {
                  setReason(txt);
                  if (error) setError('');
                }}
                style={styles.input}
              />
              {error ? <HelperText type="error" visible>{error}</HelperText> : null}
            </>
          )}
        </Dialog.Content>
        <Dialog.Actions>
          <Button textColor={COLORS.inkMuted} onPress={onDismiss} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            mode="contained"
            buttonColor={confirmColor}
            loading={loading}
            disabled={loading || (requireReason && !reason.trim())}
            onPress={handleConfirm}
          >
            {confirmLabel}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    maxWidth: 500,
    width: '92%',
    alignSelf: 'center',
  },
  title: { fontWeight: '700', color: COLORS.ink },
  message: { color: COLORS.inkBody, lineHeight: 20, marginBottom: 8 },
  input: { marginTop: 6, backgroundColor: COLORS.surface },
});
