import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { refId } from '@/fhir/format';
import { fetchDirectory, type DirectoryEntry } from '@/fhir/platform';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, Screen, SectionHeader, StatusPill } from '@/ui/kit';

/** P8 Hospitals: platform care-network directory + FHIR Organization/HealthcareService/Location. */
export default function HospitalsScreen() {
  const orgs = useFhirList('Organization');
  const services = useFhirList('HealthcareService');
  const locations = useFhirList('Location');
  const [directory, setDirectory] = useState<DirectoryEntry[]>([]);
  const [directoryError, setDirectoryError] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    fetchDirectory()
      .then((entries) => {
        if (!cancelled) setDirectory(entries);
      })
      .catch((e) => {
        if (!cancelled) setDirectoryError(e instanceof Error ? e.message : 'Directory unavailable');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const groupedDirectory = useMemo(() => {
    const map = new Map<string, DirectoryEntry[]>();
    for (const entry of directory) {
      const list = map.get(entry.tenant_slug) ?? [];
      list.push(entry);
      map.set(entry.tenant_slug, list);
    }
    return [...map.entries()];
  }, [directory]);

  if (orgs.loading || services.loading || locations.loading) return <Screen><LoadingState label="Loading hospitals…" /></Screen>;
  const error = orgs.error ?? services.error ?? locations.error;
  if (error) return <Screen><ErrorState message={error} onRetry={orgs.reload} /></Screen>;
  const hospitals = orgs.items.filter((o) => o.type?.some((t) => t.text === 'Hospital' || t.coding?.some((c) => c.code === 'prov')));

  return (
    <Screen>
      <PageHeader title="Hospitals" resource="Organization · HealthcareService · Location" back />

      {groupedDirectory.length > 0 && (
        <View style={{ gap: Tk.s12 }}>
          <SectionHeader title="Connected care network" />
          <Text style={TkText.meta}>Facilities synced into the multi-tenant platform directory.</Text>
          {groupedDirectory.map(([tenant, entries]) => (
            <Card key={tenant} style={styles.card}>
              <Text style={TkText.title}>{tenant}</Text>
              {entries.slice(0, 20).map((entry) => (
                <View key={entry.id} style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={TkText.bodyMedium}>{entry.name}</Text>
                    <Text style={TkText.meta}>
                      {[entry.resource_type, entry.category, entry.city, entry.district].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  {entry.emergency && <StatusPill label="Emergency" tone="critical" />}
                </View>
              ))}
            </Card>
          ))}
        </View>
      )}
      {directoryError && <Text style={TkText.meta}>{directoryError}</Text>}

      <SectionHeader title="Tenant facilities" />
      {hospitals.length === 0 && <EmptyState icon="business-outline" title="No hospitals listed" />}
      {hospitals.map((h) => {
        const svc = services.items.filter((s) => refId(s.providedBy) === h.id);
        const locs = locations.items.filter((l) => refId(l.managingOrganization) === h.id);
        const address = [h.address?.[0]?.line?.join(', '), h.address?.[0]?.city].filter(Boolean).join(', ');
        const phone = h.telecom?.find((t) => t.system === 'phone')?.value;
        const nhfr = h.identifier?.find((i) => i.system === 'http://nhfr.digitalhealth.gov.np')?.value;
        return (
          <Card key={h.id} style={styles.card}>
            <Text style={TkText.title}>{h.name}</Text>
            <Text style={TkText.meta}>{[address, phone, nhfr ? `NHFR ${nhfr}` : undefined].filter(Boolean).join(' · ')}</Text>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: Tk.s8 },
});
