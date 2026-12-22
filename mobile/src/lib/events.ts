/**
 * Signal « les données ont changé » (pointage, contrat, bulletin enregistrés dans une modale) :
 * les écrans ouverts se rechargent sans attendre de reprendre le focus.
 */
type Listener = () => void;
const listeners = new Set<Listener>();

export function onDataChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function dataChanged() {
  for (const fn of listeners) fn();
}
