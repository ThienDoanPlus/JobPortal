import React, { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Appbar,
  IconButton,
  Surface,
  Text,
  TextInput,
} from 'react-native-paper';
import { EmptyStateView } from '../../components/common/EmptyStateView';
import { useAuth } from '../../context/AuthContext';
import { useRealtime } from '../../context/RealtimeContext';
import { useResponsive } from '../../hooks/useResponsive';
import { extractApiError } from '../../services/apiClient';
import { realtimeService } from '../../services/realtimeService';
import { COLORS } from '../../theme/theme';

/**
 * 1-on-1 Realtime Chat Screen (Employer <-> Candidate per Application)
 * Powered by Django RBAC room verification + Firebase Firestore onSnapshot().
 */
export function ChatScreen({ route, navigation }) {
  const { applicationId, peerName = 'Trò chuyện', jobTitle = '' } = route.params;
  const { user, showSnackbar } = useAuth();
  const { firebaseReady } = useRealtime();
  const { horizontalPadding, centeredContentStyle } = useResponsive();

  const [room, setRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    let active = true;
    let unsub = () => {};

    (async () => {
      try {
        const roomData = await realtimeService.ensureChatRoom(applicationId);
        if (!active) return;
        setRoom(roomData);

        if (firebaseReady) {
          unsub = realtimeService.subscribeChatMessages(
            roomData.room_id,
            (msgs) => {
              if (active) {
                setMessages(msgs);
                setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
              }
            },
            () => {}
          );
        }
      } catch (err) {
        showSnackbar(extractApiError(err, 'Không thể mở phòng chat.'), true);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      unsub();
    };
  }, [applicationId, firebaseReady, showSnackbar]);

  const handleSend = async () => {
    if (!text.trim() || !room) return;
    if (!firebaseReady) {
      showSnackbar('Chưa cấu hình Firebase Firestore trong .env / mobile/.env.', true);
      return;
    }

    const msgText = text.trim();
    setText('');
    setSending(true);
    try {
      await realtimeService.sendChatMessage(room.room_id, {
        senderId: user.id,
        senderName:
          user.role === 'EMPLOYER'
            ? user.employer_profile?.company_name || user.full_name
            : user.full_name || user.username,
        senderRole: user.role,
        text: msgText,
      });
    } catch (err) {
      setText(msgText);
      showSnackbar(err?.message || 'Không thể gửi tin nhắn.', true);
    } finally {
      setSending(false);
    }
  };

  const title =
    room
      ? user?.role === 'EMPLOYER'
        ? room.candidate_name
        : room.company_name
      : peerName;

  return (
    <View style={styles.root}>
      <Appbar.Header style={styles.appbar}>
        <Appbar.BackAction color="#FFFFFF" onPress={() => navigation.goBack()} />
        <Appbar.Content
          title={title}
          subtitle={room?.job_title || jobTitle}
          titleStyle={styles.appbarTitle}
          subtitleStyle={styles.appbarSub}
        />
      </Appbar.Header>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 4 : 0}
      >
        <View style={[styles.flex, centeredContentStyle]}>
          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
          ) : (
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingVertical: 12, flexGrow: 1 }}
              renderItem={({ item }) => {
                const isMine = String(item.sender_id) === String(user?.id);
                return (
                  <View style={[styles.bubbleRow, isMine ? styles.bubbleRowMine : styles.bubbleRowPeer]}>
                    <Surface
                      elevation={1}
                      style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubblePeer]}
                    >
                      {!isMine && (
                        <Text variant="labelSmall" style={styles.senderName}>
                          {item.sender_name}
                        </Text>
                      )}
                      <Text
                        variant="bodyMedium"
                        style={isMine ? styles.msgMine : styles.msgPeer}
                      >
                        {item.text}
                      </Text>
                      {item.created_at_iso ? (
                        <Text
                          variant="labelSmall"
                          style={[styles.msgTime, isMine ? styles.timeMine : styles.timePeer]}
                        >
                          {String(item.created_at_iso).slice(11, 16)}
                        </Text>
                      ) : null}
                    </Surface>
                  </View>
                );
              }}
              ListEmptyComponent={
                <EmptyStateView
                  icon="chat-processing-outline"
                  title="Bắt đầu cuộc trò chuyện"
                  subtitle={
                    firebaseReady
                      ? 'Trao đổi trực tiếp về lịch phỏng vấn, mô tả công việc hoặc chế độ phúc lợi.'
                      : 'Cần điền cấu hình Firebase vào .env và mobile/.env để gửi/nhận tin nhắn realtime.'
                  }
                />
              }
            />
          )}
        </View>

        <Surface style={styles.composerBar} elevation={4}>
          <View style={[styles.composerInner, centeredContentStyle, { paddingHorizontal: horizontalPadding }]}>
            <TextInput
              mode="outlined"
              placeholder="Nhập tin nhắn..."
              value={text}
              onChangeText={setText}
              onSubmitEditing={handleSend}
              style={styles.input}
              dense
            />
            <IconButton
              mode="contained"
              icon="send"
              containerColor={COLORS.primary}
              iconColor="#FFFFFF"
              disabled={!text.trim() || sending}
              onPress={handleSend}
            />
          </View>
        </Surface>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  appbar: { backgroundColor: COLORS.primary },
  appbarTitle: { color: '#FFFFFF', fontWeight: '700' },
  appbarSub: { color: '#BBDEFB' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bubbleRow: { marginVertical: 4, flexDirection: 'row' },
  bubbleRowMine: { justifyContent: 'flex-end' },
  bubbleRowPeer: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '80%', borderRadius: 14, paddingHorizontal: 13, paddingVertical: 9 },
  bubbleMine: { backgroundColor: COLORS.primary, borderBottomRightRadius: 4 },
  bubblePeer: { backgroundColor: COLORS.surface, borderBottomLeftRadius: 4 },
  senderName: { color: COLORS.primary, fontWeight: '700', marginBottom: 2 },
  msgMine: { color: '#FFFFFF', lineHeight: 20 },
  msgPeer: { color: COLORS.ink, lineHeight: 20 },
  msgTime: { fontSize: 10, marginTop: 4, textAlign: 'right' },
  timeMine: { color: '#BBDEFB' },
  timePeer: { color: COLORS.inkMuted },
  composerBar: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 8,
  },
  composerInner: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: { flex: 1, backgroundColor: COLORS.surface },
});
