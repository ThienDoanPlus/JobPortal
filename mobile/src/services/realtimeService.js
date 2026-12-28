import { signInWithCustomToken, signOut } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import apiClient from './apiClient';
import { getFirebaseServices } from './firebaseClient';

export const realtimeService = {
  async fetchFirebaseCustomToken() {
    const res = await apiClient.get('/api/auth/firebase-token/');
    return res.data;
  },

  async ensureChatRoom(applicationId) {
    const res = await apiClient.post(`/api/chat/applications/${applicationId}/room/`);
    return res.data;
  },

  async signInWithDjangoUser() {
    const { auth, configured } = getFirebaseServices();
    if (!configured || !auth) return false;
    try {
      const data = await this.fetchFirebaseCustomToken();
      if (!data?.enabled || !data?.custom_token) {
        return false;
      }
      await signInWithCustomToken(auth, data.custom_token);
      return true;
    } catch {
      return false;
    }
  },

  async signOutFirebase() {
    const { auth, configured } = getFirebaseServices();
    if (!configured || !auth) return;
    try {
      await signOut(auth);
    } catch {
      // Ignore silent signout error
    }
  },

  /**
   * Feature 2: Listen to user's realtime notifications at notifications/{userId}/items
   */
  subscribeNotifications(userId, onUpdate, onError) {
    const { db, configured } = getFirebaseServices();
    if (!configured || !db || !userId) return () => {};
    const q = query(
      collection(db, 'notifications', String(userId), 'items'),
      orderBy('created_at', 'desc'),
      limit(50)
    );
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        onUpdate(items);
      },
      (err) => onError?.(err)
    );
  },

  async markNotificationRead(userId, notifId) {
    const { db, configured } = getFirebaseServices();
    if (!configured || !db || !userId || !notifId) return;
    await updateDoc(doc(db, 'notifications', String(userId), 'items', String(notifId)), {
      is_read: true,
    });
  },

  async markAllNotificationsRead(userId, notifications) {
    const { db, configured } = getFirebaseServices();
    if (!configured || !db || !userId) return;
    const unread = (notifications || []).filter((n) => !n.is_read);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    unread.forEach((n) => {
      batch.update(doc(db, 'notifications', String(userId), 'items', String(n.id)), {
        is_read: true,
      });
    });
    await batch.commit();
  },

  /**
   * Feature 3: Listen to a payment transaction document at payments/{transactionCode}
   */
  subscribePaymentStatus(transactionCode, onUpdate) {
    const { db, configured } = getFirebaseServices();
    if (!configured || !db || !transactionCode) return () => {};
    return onSnapshot(
      doc(db, 'payments', String(transactionCode)),
      (snap) => {
        if (snap.exists()) {
          onUpdate(snap.data());
        }
      },
      () => {}
    );
  },

  /**
   * Feature 4: Listen to live Admin counters at admin_counters/summary
   */
  subscribeAdminCounters(onUpdate) {
    const { db, configured } = getFirebaseServices();
    if (!configured || !db) return () => {};
    return onSnapshot(
      doc(db, 'admin_counters', 'summary'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          onUpdate({
            pending_employers: Number(data.pending_employers || 0),
            pending_cash_txns: Number(data.pending_cash_txns || 0),
          });
        }
      },
      () => {}
    );
  },

  /**
   * Feature 1: Subscribe to 1-on-1 chat messages at chats/{roomId}/messages
   */
  subscribeChatMessages(roomId, onUpdate, onError) {
    const { db, configured } = getFirebaseServices();
    if (!configured || !db || !roomId) return () => {};
    const q = query(
      collection(db, 'chats', String(roomId), 'messages'),
      orderBy('created_at', 'asc'),
      limit(150)
    );
    return onSnapshot(
      q,
      (snap) => {
        const msgs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        onUpdate(msgs);
      },
      (err) => onError?.(err)
    );
  },

  async sendChatMessage(roomId, { senderId, senderName, senderRole, text }) {
    const { db, configured } = getFirebaseServices();
    if (!configured || !db || !roomId) {
      throw new Error('Firebase chưa được cấu hình trong mobile/.env.');
    }
    const cleanText = String(text || '').trim();
    if (!cleanText) return;

    await addDoc(collection(db, 'chats', String(roomId), 'messages'), {
      sender_id: String(senderId),
      sender_name: senderName || 'User',
      sender_role: senderRole || '',
      text: cleanText,
      created_at: serverTimestamp(),
      created_at_iso: new Date().toISOString(),
    });

    await setDoc(
      doc(db, 'chats', String(roomId)),
      {
        last_message: cleanText,
        last_sender_id: String(senderId),
        last_message_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      },
      { merge: true }
    );
  },
};
