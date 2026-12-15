import { normalizeErrorString } from '@medplum/core';
import type { HealthcareService, Location, Organization } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, Field, Row } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, SectionHeader, StatusPill } from '@/ui/kit';

const ORG_TYPES = [
  { key: 'hospital', label: 'Hospital' },
  { key: 'clinic', label: 'Clinic' },
  { key: 'pharmacy', label: 'Pharmacy' },
] as const;
type OrgType = (typeof ORG_TYPES)[number]['key'];
const ORG_SYSTEM = 'urn:clinical-curator:organization-type';

/** A2 facilities: Organization (+ Locations and HealthcareServices) CRUD. */
export function FacilitiesPanel() {
  const medplum = useMedplum();
  const orgs = useFhirList('Organization', { _sort: 'name' }, 'Organization');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [type, setType] = useState<OrgType>('clinic');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [selected, setSelected] = useState<string>();

  const addOrg = async () => {
    if (!name.trim()) {
      setFailure('Organisation name is required.');
      return;
    }
    setBusy(true);
    setFailure(undefined);
    try {
      const created = await medplum.createResource<Organization>({
        resourceType: 'Organization',
        active: true,
        name: name.trim(),
        type: [{ coding: [{ system: ORG_SYSTEM, code: type, display: type }], text: type }],
        address: city.trim() ? [{ city: city.trim() }] : undefined,
      });
      setName('');
      setCity('');
      setSelected(created.id);
      orgs.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleOrg = async (org: Organization) => {
    try {
      await medplum.updateResource<Organization>({ ...org, active: !org.active });
      orgs.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    }
  };

  if (orgs.loading) return <LoadingState label="Loading facilities…" />;
  if (orgs.error) return <ErrorState message={orgs.error} onRetry={orgs.reload} />;

  return (
    <View style={{ gap: Tk.s16 }}>
      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="Add organisation" />
        <Field label="Name" value={name} onChangeText={setName} placeholder="Nepal Medical College" />
        <Field label="City" value={city} onChangeText={setCity} placeholder="Kathmandu" />
        <Chips options={ORG_TYPES.map((t) => ({ key: t.key, label: t.label }))} value={type} onChange={setType} />
        {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
        <PillButton label="Add organisation" tone="accent" icon="add" loading={busy} onPress={addOrg} />
      </Card>

      <SectionHeader title="Organisations" />
      {orgs.items.length === 0 && <EmptyState icon="business-outline" title="No organisations" />}
      {orgs.items.map((o) => (
        <Card key={o.id} style={{ gap: Tk.s8 }}>
          <View style={styles.row}>
            <Text style={[TkText.bodyMedium, { flex: 1 }]}>{o.name ?? '—'}</Text>
            <StatusPill label={o.active === false ? 'inactive' : 'active'} tone={o.active === false ? 'neutral' : 'success'} />
          </View>
          <Text style={TkText.meta}>
            {[o.type?.[0]?.text, o.address?.[0]?.city].filter(Boolean).join(' · ') || 'Uncategorised'}
          </Text>
          <View style={styles.row}>
            <PillButton
              label={selected === o.id ? 'Hide details' : 'Details'}
              tone="light"
              onPress={() => setSelected(selected === o.id ? undefined : o.id)}
            />
            <PillButton
              label={o.active === false ? 'Restore' : 'Archive'}
              tone="light"
              onPress={() => toggleOrg(o)}
            />
          </View>
          {selected === o.id && o.id && <OrgDetail orgId={o.id} />}
        </Card>
      ))}
    </View>
  );
}

function OrgDetail({ orgId }: { orgId: string }) {
  const medplum = useMedplum();
  const locations = useFhirList('Location', { organization: `Organization/${orgId}` });
  const services = useFhirList('HealthcareService', { organization: `Organization/${orgId}` });
  const [locName, setLocName] = useState('');
  const [locAddr, setLocAddr] = useState('');
  const [svcName, setSvcName] = useState('');
  const [error, setError] = useState<string>();

  const guard = async (fn: () => Promise<void>) => {
    setError(undefined);
    try {
      await fn();
    } catch (e) {
      setError(normalizeErrorString(e));
    }
  };

  const addLocation = () =>
    guard(async () => {
      if (!locName.trim()) return;
      await medplum.createResource<Location>({
        resourceType: 'Location',
        status: 'active',
        name: locName.trim(),
        description: locAddr.trim() || undefined,
        managingOrganization: { reference: `Organization/${orgId}` },
      });
      setLocName('');
      setLocAddr('');
      locations.reload();
    });

  const addService = () =>
    guard(async () => {
      if (!svcName.trim()) return;
      await medplum.createResource<HealthcareService>({
        resourceType: 'HealthcareService',
        active: true,
        name: svcName.trim(),
        providedBy: { reference: `Organization/${orgId}` },
      });
      setSvcName('');
      services.reload();
    });

  const toggleService = (s: HealthcareService) =>
    guard(async () => {
      await medplum.updateResource<HealthcareService>({ ...s, active: !s.active });
      services.reload();
    });

  return (
    <View style={{ gap: Tk.s12 }}>
      <Row label="Locations" value={String(locations.items.length)} />
      {locations.items.map((l) => (
        <Text key={l.id} style={TkText.meta}>
          • {l.name ?? '—'} {l.status !== 'active' ? `(${l.status})` : ''}
        </Text>
      ))}
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Field label="Location name" value={locName} onChangeText={setLocName} placeholder="Block A" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Address" value={locAddr} onChangeText={setLocAddr} placeholder="Street, area" />
        </View>
      </View>
      <PillButton label="Add location" tone="light" icon="add" onPress={addLocation} />

      <Row label="Services" value={String(services.items.length)} />
      {services.items.map((s) => (
        <View key={s.id} style={styles.row}>
          <Text style={[TkText.meta, { flex: 1 }]}>
            • {s.name ?? '—'} {s.active ? '' : '(inactive)'}
          </Text>
          <PillButton label={s.active ? 'Deactivate' : 'Activate'} tone="light" onPress={() => toggleService(s)} />
        </View>
      ))}
      <Field label="Service name" value={svcName} onChangeText={setSvcName} placeholder="Cardiology OPD" />
      <PillButton label="Add service" tone="light" icon="add" onPress={addService} />
      {error && <Text style={[TkText.meta, { color: Tk.critical }]}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12 },
});
