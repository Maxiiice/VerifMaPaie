import { File, Paths, UploadType } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { ApiError, authHeaders } from '@/lib/api';
import { API_URL } from '@/lib/config';

/** Fichier choisi sur le téléphone (photo, appareil photo ou PDF). Dans l'aperçu web, l'objet File du navigateur. */
export type Picked = { uri: string; name: string; mimeType: string; webFile?: Blob };

/** Envoi multipart du bulletin : téléversement natif (gros fichiers, hors du pont JavaScript). */
export async function uploadPayslip(file: Picked, fields: { contractId: string; month: string }): Promise<string> {
  let status: number;
  let body: string;
  try {
    if (Platform.OS === 'web') {
      const form = new FormData();
      form.append('file', file.webFile!, file.name);
      form.append('contractId', fields.contractId);
      form.append('month', fields.month);
      const res = await fetch(`${API_URL}/api/v1/payslips`, { method: 'POST', headers: authHeaders(), body: form });
      status = res.status;
      body = await res.text();
    } else {
      const r = await new File(file.uri).upload(`${API_URL}/api/v1/payslips`, {
        httpMethod: 'POST',
        uploadType: UploadType.MULTIPART,
        fieldName: 'file',
        mimeType: file.mimeType,
        parameters: fields,
        headers: authHeaders(),
      });
      status = r.status;
      body = r.body;
    }
  } catch {
    throw new ApiError(0, 'network', "L'envoi a échoué. Vérifiez votre connexion et réessayez.");
  }
  const data = (() => {
    try {
      return JSON.parse(body) as { id?: string; message?: string; error?: string };
    } catch {
      return null;
    }
  })();
  if (status < 200 || status >= 300 || !data?.id) throw new ApiError(status, data?.error ?? 'error', data?.message ?? "Le bulletin n'a pas pu être envoyé.");
  return data.id;
}

/** Rapport PDF d'un bulletin : téléchargé dans le cache puis proposé au partage (Fichiers, Mail, WhatsApp…). */
export async function shareReport(id: string, month: string) {
  const url = `${API_URL}/api/v1/payslips/${id}/rapport`;
  if (Platform.OS === 'web') {
    const res = await fetch(url, { headers: authHeaders() });
    if (!res.ok) throw new ApiError(res.status, 'error', 'Rapport indisponible.');
    window.open(URL.createObjectURL(await res.blob()), '_blank');
    return;
  }
  const dest = new File(Paths.cache, `verifmapaie-rapport-${month}.pdf`);
  if (dest.exists) dest.delete();
  try {
    const file = await File.downloadFileAsync(url, dest, { headers: authHeaders(), idempotent: true });
    await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Rapport de vérification' });
  } catch (e) {
    throw new ApiError(0, 'error', e instanceof Error && /401|403/.test(e.message) ? 'Session expirée, reconnectez-vous.' : 'Le rapport n’a pas pu être téléchargé.');
  }
}
