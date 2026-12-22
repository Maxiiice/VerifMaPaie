import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Button, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { authenticate, lockEnabled } from '@/lib/lock';

/** Délai en arrière-plan au-delà duquel l'application se reverrouille. */
const GRACE_MS = 30_000;

/**
 * Écran de verrouillage par-dessus l'application quand le verrou est activé (Compte › Sécurité) :
 * au lancement, puis au retour après plus de 30 secondes en arrière-plan.
 */
export function LockGate({ active }: { active: boolean }) {
  const t = useTheme();
  const [locked, setLocked] = useState(false);
  const busy = useRef(false);
  const leftAt = useRef<number | null>(null);

  const unlock = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (await authenticate()) setLocked(false);
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    lockEnabled().then((on) => {
      if (on && !cancelled) {
        setLocked(true);
        void unlock();
      }
    });
    const sub = AppState.addEventListener('change', async (state) => {
      if (state === 'background') leftAt.current = Date.now();
      if (state === 'active' && leftAt.current && Date.now() - leftAt.current > GRACE_MS && (await lockEnabled())) {
        setLocked(true);
        void unlock();
      }
      if (state === 'active') leftAt.current = null;
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [active, unlock]);

  if (!active || !locked) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: t.background }]} accessibilityViewIsModal>
      <SafeAreaView style={styles.wrap}>
        <Icon ios="lock.fill" md="lock" size={44} color={t.text} />
        <T variant="title" style={{ textAlign: 'center' }}>
          VérifMaPaie est verrouillé
        </T>
        <T muted style={{ textAlign: 'center' }}>
          Vos heures et vos bulletins restent protégés.
        </T>
        <Button title="Déverrouiller" onPress={unlock} style={{ alignSelf: 'stretch' }} />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.four, padding: Spacing.six, maxWidth: 420, width: '100%', alignSelf: 'center' },
});
