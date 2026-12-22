import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api, setApiToken, setUnauthorizedHandler } from '@/lib/api';
import { DEVICE_PLATFORM } from '@/lib/config';
import { unregisterPush } from '@/lib/push';
import { getJson, getItem, KEYS, setItem, setJson } from '@/lib/storage';
import type { User } from '@/lib/types';

type Status = 'loading' | 'signedOut' | 'signedIn';

type Session = {
  status: Status;
  user: User | null;
  signIn: (email: string, password: string, totp?: string) => Promise<void>;
  register: (input: { name: string; email: string; password: string }) => Promise<void>;
  /** Jeton d'identité Google ou Apple vérifié par le serveur, qui crée le compte au besoin. Renvoie true pour un nouveau compte. */
  signInWithProvider: (provider: 'google' | 'apple', idToken: string, name?: string) => Promise<boolean>;
  signOut: (opts?: { remote?: boolean }) => Promise<void>;
  setUser: (u: User) => void;
};

const SessionContext = createContext<Session | null>(null);

const device = () => ({ name: DEVICE_PLATFORM === 'ios' ? 'iPhone' : DEVICE_PLATFORM === 'android' ? 'Android' : 'Navigateur', platform: DEVICE_PLATFORM });

/** Jeton de l'API mobile gardé dans le trousseau ; perdu ou refusé, l'application revient à la connexion. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUserState] = useState<User | null>(null);

  const clear = useCallback(async () => {
    setApiToken(null);
    await Promise.all([setItem(KEYS.token, null), setItem(KEYS.user, null), setItem(KEYS.pause, null)]);
    setUserState(null);
    setStatus('signedOut');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void clear());
    (async () => {
      const [token, saved] = await Promise.all([getItem(KEYS.token), getJson<User>(KEYS.user)]);
      if (token) {
        setApiToken(token);
        setUserState(saved);
        setStatus('signedIn');
      } else setStatus('signedOut');
    })();
    return () => setUnauthorizedHandler(null);
  }, [clear]);

  const accept = useCallback(async (r: { token: string; user: User }) => {
    setApiToken(r.token);
    await Promise.all([setItem(KEYS.token, r.token), setJson(KEYS.user, r.user)]);
    setUserState(r.user);
    setStatus('signedIn');
  }, []);

  const value = useMemo<Session>(
    () => ({
      status,
      user,
      signIn: async (email, password, totp) => {
        await accept(await api('/api/v1/auth/login', { method: 'POST', body: { email: email.trim(), password, totp: totp || undefined, device: device() } }));
      },
      register: async ({ name, email, password }) => {
        await accept(
          await api('/api/v1/auth/register', { method: 'POST', body: { name: name.trim() || undefined, email: email.trim(), password, consent: true, device: device() } }),
        );
      },
      signInWithProvider: async (provider, idToken, name) => {
        const r = await api<{ token: string; user: User; created: boolean }>('/api/v1/auth/oauth', {
          method: 'POST',
          body: { provider, idToken, name: name?.trim() || undefined, consent: true, device: device() },
        });
        await accept(r);
        return r.created;
      },
      signOut: async ({ remote = true } = {}) => {
        if (remote) {
          await unregisterPush().catch(() => {});
          await api('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});
        }
        await clear();
      },
      setUser: (u) => {
        setUserState(u);
        void setJson(KEYS.user, u);
      },
    }),
    [status, user, accept, clear],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession hors de SessionProvider');
  return s;
}
