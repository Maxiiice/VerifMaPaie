import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { api, ApiError } from '@/lib/api';
import { onDataChanged } from '@/lib/events';

/**
 * Lecture d'une route de l'API : chargée à l'affichage de l'écran, puis à chaque retour dessus
 * (les données changent depuis les autres onglets ou le site), et « tirer pour actualiser ».
 * Seule la réponse de la dernière requête est gardée (changement de mois rapide).
 */
export function useApi<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);
  const last = useRef<{ path: string; at: number } | null>(null);

  const load = useCallback(
    async (mode: 'auto' | 'force' | 'pull' = 'force') => {
      // Montage et prise de focus arrivent ensemble : une seule requête
      if (mode === 'auto' && last.current?.path === path && Date.now() - last.current.at < 1500) return;
      last.current = { path, at: Date.now() };
      const n = ++seq.current;
      if (mode === 'pull') setRefreshing(true);
      try {
        const r = await api<T>(path);
        if (n === seq.current) {
          setData(r);
          setError(null);
        }
      } catch (e) {
        if (n === seq.current) setError(e instanceof ApiError ? e : new ApiError(0, 'error', 'Une erreur est survenue.'));
      } finally {
        if (mode === 'pull') setRefreshing(false);
      }
    },
    [path],
  );

  // À l'affichage (le focus n'est pas toujours signalé, par exemple juste après la connexion)
  useEffect(() => {
    // Chargement asynchrone : l'état ne change qu'à l'arrivée de la réponse
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load('auto');
  }, [load]);

  // Enregistrement fait ailleurs (modale, autre onglet)
  useEffect(() => onDataChanged(() => void load('force')), [load]);

  useFocusEffect(
    useCallback(() => {
      void load('auto');
    }, [load]),
  );

  return { data, error, refreshing, refresh: () => load('pull'), reload: () => load('force'), setData };
}
