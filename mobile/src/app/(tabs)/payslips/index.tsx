import { router, Stack } from 'expo-router';

import { HeaderButton } from '@/components/header-button';
import { Badge, Banner, Button, Empty, Group, Loading, Row, Screen, Section } from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { money, monthLabel } from '@/lib/format';
import { scoreTone, statusLabel } from '@/lib/payslip-status';
import type { PayslipSummary } from '@/lib/types';

export default function Payslips() {
  const { data, error, refreshing, refresh, reload } = useApi<{ payslips: PayslipSummary[] }>('/api/v1/payslips');
  const add = () => router.push('/upload');

  return (
    <>
      <Stack.Screen options={{ headerRight: () => <HeaderButton label="Vérifier un bulletin" ios="plus" md="add" onPress={add} /> }} />
      <Screen refreshing={refreshing} onRefresh={refresh}>
        {error && !data ? <Banner message={error.message} onRetry={reload} /> : null}
        {!data && !error ? <Loading /> : null}
        {data && data.payslips.length === 0 ? (
          <Empty
            title="Aucun bulletin pour l'instant"
            message="Photographiez ou importez votre fiche de paie : chaque ligne est comparée à vos heures pointées."
            action={<Button title="Vérifier un bulletin" variant="marker" icon={{ ios: 'doc.viewfinder', md: 'document_scanner' }} onPress={add} />}
          />
        ) : null}
        {data && data.payslips.length > 0 ? (
          <Section title="Bulletins déposés">
            <Group>
              {data.payslips.map((p, i) => (
                <Row
                  key={p.id}
                  last={i === data.payslips.length - 1}
                  title={monthLabel(p.month)}
                  subtitle={[p.contract?.label, p.netPaid != null ? `Net payé ${money(p.netPaid)}` : null].filter(Boolean).join(' · ')}
                  accessory={<Badge tone={p.status === 'FAILED' ? 'gap' : scoreTone(p.score, p.issues)} label={statusLabel(p)} />}
                  onPress={() => router.push({ pathname: '/payslips/[id]', params: { id: p.id } })}
                />
              ))}
            </Group>
          </Section>
        ) : null}
      </Screen>
    </>
  );
}
