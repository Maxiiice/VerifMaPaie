import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** Retours haptiques discrets : réservés aux actions qui comptent (chrono, enregistrement, erreur). */
const native = Platform.OS === 'ios' || Platform.OS === 'android';

export const tap = () => {
  if (native) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};
export const success = () => {
  if (native) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
};
export const warning = () => {
  if (native) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
};
export const selection = () => {
  if (native) Haptics.selectionAsync().catch(() => {});
};
