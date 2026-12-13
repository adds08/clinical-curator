import { StyleSheet, Text, View } from 'react-native';

import { refId } from '@/fhir/format';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, Screen } from '@/ui/kit';

/** P8 Hospitals: Organization (type Hospital) with its HealthcareService and Location entries. */
export default function HospitalsScreen() {
  const orgs = useFhirList('Organization');
  const services = useFhirList('HealthcareService');
  const locations = useFhirList('Location');

  if (orgs.loading || services.loading || locations.loading) return <Screen><LoadingState label="Loading hospitals…" /></Screen>;
  const error = orgs.error ?? services.error ?? locations.error;
  if (error) return <Screen><ErrorState message={error} onRetry={orgs.reload} /></Screen>;
  const hospitals = orgs.items.filter((o) => o.type?.some((t) => t.text === 'Hospital' || t.coding?.some((c) => c.code === 'prov')));

  return (
    <Screen>
      <PageHeader title="Hospitals" resource="Organization · HealthcareService · Location" back />
      {hospitals.length === 0 && <EmptyState icon="business-outline" title="No hospitals listed" />}
      {hospitals.map((h) => {
        const svc = services.items.filter((s) => refId(s.providedBy) === h.id);
        const locs = locations.items.filter((l) => refId(l.managingOrganization) === h.id);
        const address = [h.address?.[0]?.line?.join(', '), h.address?.[0]?.city].filter(Boolean).join(', ');
        const phone = h.telecom?.find((t) => t.system === 'phone')?.value;
        return (
          <Card key={h.id} style={styles.card}>
            <Text style={TkText.title}>{h.name}</Text>
            <Text style={TkText.meta}>{[address, phone].filter(Boolean).join(' · ')}</Text>
            {svc.length > 0 && (
              <View style={styles.block}>
                <Text style={TkText.label}>Services</Text>
                {svc.map((s) => <Text key={s.id} style={TkText.body}>{s.name ?? s.type?.[0]?.text}</Text>)}
              </View>
            )}
            {locs.length > 0 && (
              <View style={styles.block}>
                <Text style={TkText.label}>Departments</Text>
                {locs.map((l) => <Text key={l.id} style={TkText.body}>{l.name}</Text>)}
              </View>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Tk.s8 },
  block: { gap: Tk.s4, marginTop: Tk.s8 },
});
