import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ModalCancel } from '@/components/modal-cancel';
import { Banner, Button, Card, Choice, Loading, Screen, Section, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useApi } from '@/hooks/use-api';
import { useTheme } from '@/hooks/use-theme';
import { dataChanged } from '@/lib/events';
import { uploadPayslip, type Picked } from '@/lib/files';
import { monthKeyOf, monthLabel, shiftMonth } from '@/lib/format';
import { success, warning } from '@/lib/haptics';
import type { Me } from '@/lib/types';

const MAX_BYTES = 10 * 1024 * 1024;

/** Dépôt d'un bulletin : photo, image de la photothèque ou PDF, puis contrat et mois concernés. */
export default function Upload() {
  const t = useTheme();
  const { data } = useApi<Me>('/api/v1/me');
  const thisMonth = monthKeyOf(new Date());
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(thisMonth, -i));
  const [file, setFile] = useState<Picked | null>(null);
  const [contractId, setContractId] = useState<string | null>(null);
  const [month, setMonth] = useState(shiftMonth(thisMonth, -1));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!data) return <Loading />;
  const contracts = data.contracts;
  const chosen = contractId ?? contracts.find((c) => c.status !== 'ENDED')?.id ?? contracts[0]?.id ?? null;

  function accept(p: Picked & { size?: number | null }) {
    if (p.size && p.size > MAX_BYTES) return setError('Le fichier dépasse 10 Mo.');
    setError(null);
    setFile(p);
  }

  async function camera() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return setError("Accès à l'appareil photo refusé. Autorisez-le dans les Réglages du téléphone.");
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
    const a = r.canceled ? null : r.assets[0];
    if (a) accept({ uri: a.uri, name: a.fileName ?? 'bulletin.jpg', mimeType: a.mimeType ?? 'image/jpeg', size: a.fileSize, webFile: a.file });
  }

  async function library() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    const a = r.canceled ? null : r.assets[0];
    if (a) accept({ uri: a.uri, name: a.fileName ?? 'bulletin.jpg', mimeType: a.mimeType ?? 'image/jpeg', size: a.fileSize, webFile: a.file });
  }

  async function pdf() {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    const a = r.canceled ? null : r.assets[0];
    if (a) accept({ uri: a.uri, name: a.name, mimeType: a.mimeType ?? 'application/pdf', size: a.size, webFile: a.file });
  }

  async function send() {
    if (!file || !chosen) return;
    setBusy(true);
    setError(null);
    try {
      const id = await uploadPayslip(file, { contractId: chosen, month });
      success();
      dataChanged();
      router.dismiss();
      router.navigate({ pathname: '/payslips/[id]', params: { id } });
    } catch (e) {
      warning();
      setError(e instanceof Error ? e.message : "L'envoi a échoué.");
      setBusy(false);
    }
  }

  if (contracts.length === 0) {
    return (
      <Screen>
        <ModalCancel />
        <Banner tone="missing" message="Ajoutez d'abord votre contrat : le bulletin est comparé aux heures pointées sur ce contrat." />
        <Button title="Ajouter un contrat" onPress={() => router.replace('/contract')} />
      </Screen>
    );
  }

  const isImage = file?.mimeType.startsWith('image/');
  return (
    <Screen>
      <ModalCancel />
      <Section title="1. Le bulletin" footer="PDF d'origine de préférence (lecture exacte). Une photo bien à plat et nette fonctionne aussi.">
        {file ? (
          <Card style={styles.file}>
            {isImage ? (
              <Image source={{ uri: file.uri }} style={[styles.thumb, { backgroundColor: t.fill }]} contentFit="cover" accessibilityLabel="Aperçu du bulletin" />
            ) : (
              <View style={[styles.thumb, styles.pdf, { backgroundColor: t.fill }]}>
                <Icon ios="doc.richtext" md="picture_as_pdf" size={32} color={t.text} />
              </View>
            )}
            <View style={{ flex: 1, gap: Spacing.two }}>
              <T variant="headline" numberOfLines={2}>
                {file.name}
              </T>
              <Button title="Changer" variant="secondary" onPress={() => setFile(null)} />
            </View>
          </Card>
        ) : (
          <View style={{ gap: Spacing.two }}>
            {Platform.OS !== 'web' ? <Button title="Prendre une photo" variant="marker" icon={{ ios: 'camera.fill', md: 'photo_camera' }} onPress={camera} /> : null}
            <Button title="Choisir un PDF ou un fichier" variant="secondary" icon={{ ios: 'doc', md: 'description' }} onPress={pdf} />
            <Button title="Choisir dans les photos" variant="secondary" icon={{ ios: 'photo', md: 'image' }} onPress={library} />
          </View>
        )}
      </Section>

      <Section title="2. Le mois de paie">
        <Choice options={months.map((m) => ({ value: m, label: monthLabel(m) }))} value={month} onChange={setMonth} />
      </Section>

      {contracts.length > 1 ? (
        <Section title="3. Le contrat">
          <Choice options={contracts.map((c) => ({ value: c.id, label: c.label }))} value={chosen} onChange={setContractId} />
        </Section>
      ) : null}

      {error ? <Banner message={error} /> : null}
      <Button title="Vérifier ce bulletin" onPress={send} loading={busy} disabled={!file} />
      {busy ? (
        <T muted style={{ textAlign: 'center' }}>
          Lecture et comparaison avec vos heures…
        </T>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  file: { flexDirection: 'row', alignItems: 'center', gap: Spacing.four },
  thumb: { width: 72, height: 96, borderRadius: Radius.small },
  pdf: { alignItems: 'center', justifyContent: 'center' },
});
