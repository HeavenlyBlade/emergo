/**
 * useAuth — manages session and user document state
 *
 * On mount: checks AsyncStorage for a stored uid.
 * If found: loads the Firestore user document and subscribes to real-time updates.
 * Push token is registered once after initial load, not on every snapshot.
 *
 * Uses a module-level tick so refresh() called from ANY screen wakes up
 * ALL useAuth instances — this ensures sign-out from AlertScreen or
 * OfficialScreen also switches RootNavigator back to AuthStack.
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { getStoredSession, registerPushTokenIfNeeded } from '../services/authService';
import { db } from '../services/firebase';
import type { UserDocument } from '../types';

// ─── Module-level tick ────────────────────────────────────────────────────────
// All useAuth instances subscribe to this. Calling globalRefresh() bumps the
// counter, which causes every mounted useAuth to re-run its init effect.
let _globalTick = 0;
const _listeners = new Set<() => void>();

function globalRefresh() {
  _globalTick++;
  _listeners.forEach((fn) => fn());
}

// ─────────────────────────────────────────────────────────────────────────────

interface UseAuthReturn {
  uid: string | null;
  userDoc: UserDocument | null;
  loading: boolean;
  refresh: () => void;
}

export function useAuth(): UseAuthReturn {
  const [uid, setUid] = useState<string | null>(null);
  const [userDoc, setUserDoc] = useState<UserDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(_globalTick);
  const tokenRegistered = useRef(false);

  // Subscribe to global refresh signals
  useEffect(() => {
    const handler = () => setTick(_globalTick);
    _listeners.add(handler);
    return () => { _listeners.delete(handler); };
  }, []);

  const refresh = useCallback(() => {
    tokenRegistered.current = false;
    globalRefresh();
  }, []);

  useEffect(() => {
    let unsubscribeDoc: (() => void) | undefined;

    const init = async () => {
      setLoading(true);
      const storedUid = await getStoredSession();
      setUid(storedUid);

      if (!storedUid) {
        setUserDoc(null);
        setLoading(false);
        return;
      }

      const userRef = doc(db, 'users', storedUid);
      unsubscribeDoc = onSnapshot(
        userRef,
        (snap) => {
          if (snap.exists()) {
            const data = { uid: storedUid, ...snap.data() } as UserDocument;
            setUserDoc(data);

            if (!tokenRegistered.current) {
              tokenRegistered.current = true;
              registerPushTokenIfNeeded(storedUid, data.role).catch((err) => {
                console.warn('[useAuth] Push token registration failed:', err);
              });
            }
          } else {
            setUserDoc(null);
          }
          setLoading(false);
        },
        (err) => {
          console.error('[useAuth] onSnapshot error:', err);
          setLoading(false);
        }
      );
    };

    init().catch((err) => {
      console.error('[useAuth] init failed:', err);
      setLoading(false);
    });

    return () => {
      if (unsubscribeDoc) unsubscribeDoc();
    };
  }, [tick]);

  return { uid, userDoc, loading, refresh };
}
