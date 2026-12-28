import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { realtimeService } from '../services/realtimeService';
import { useAuth } from './AuthContext';

const RealtimeContext = createContext(null);

export function RealtimeProvider({ children }) {
  const { user, refreshProfile, showSnackbar } = useAuth();
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [adminCounters, setAdminCounters] = useState({
    pending_employers: 0,
    pending_cash_txns: 0,
  });

  const seenIdsRef = useRef(new Set());
  const initializedFeedRef = useRef(false);

  useEffect(() => {
    let active = true;
    let unsubNotifs = () => {};
    let unsubCounters = () => {};

    seenIdsRef.current = new Set();
    initializedFeedRef.current = false;

    if (!user) {
      setFirebaseReady(false);
      setNotifications([]);
      setAdminCounters({ pending_employers: 0, pending_cash_txns: 0 });
      realtimeService.signOutFirebase();
      return undefined;
    }

    (async () => {
      const ok = await realtimeService.signInWithDjangoUser();
      if (!active) return;
      setFirebaseReady(ok);
      if (!ok) return;

      unsubNotifs = realtimeService.subscribeNotifications(
        user.id,
        (items) => {
          if (!active) return;
          setNotifications(items);

          if (!initializedFeedRef.current) {
            items.forEach((n) => seenIdsRef.current.add(n.id));
            initializedFeedRef.current = true;
            return;
          }

          // Detect newly arrived realtime notifications
          const fresh = items.filter((n) => !seenIdsRef.current.has(n.id));
          fresh.forEach((n) => {
            seenIdsRef.current.add(n.id);
            showSnackbar(`${n.title}: ${n.body}`);
            if (n.type === 'EMPLOYER_VERIFIED' || n.type === 'PAYMENT_UPDATED') {
              refreshProfile().catch(() => {});
            }
          });
        },
        () => {}
      );

      if (user.role === 'ADMIN') {
        unsubCounters = realtimeService.subscribeAdminCounters((counters) => {
          if (active) setAdminCounters(counters);
        });
      }
    })();

    return () => {
      active = false;
      unsubNotifs();
      unsubCounters();
    };
  }, [user?.id, user?.role, refreshProfile, showSnackbar]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  const markAsRead = useCallback(
    async (notifId) => {
      if (!user) return;
      await realtimeService.markNotificationRead(user.id, notifId).catch(() => {});
    },
    [user]
  );

  const markAllAsRead = useCallback(async () => {
    if (!user) return;
    await realtimeService.markAllNotificationsRead(user.id, notifications).catch(() => {});
  }, [user, notifications]);

  const value = useMemo(
    () => ({
      firebaseReady,
      notifications,
      unreadCount,
      adminCounters,
      markAsRead,
      markAllAsRead,
    }),
    [firebaseReady, notifications, unreadCount, adminCounters, markAsRead, markAllAsRead]
  );

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime() {
  const ctx = useContext(RealtimeContext);
  if (!ctx) {
    throw new Error('useRealtime must be used inside RealtimeProvider');
  }
  return ctx;
}
