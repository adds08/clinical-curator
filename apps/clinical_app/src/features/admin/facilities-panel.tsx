import { normalizeErrorString } from '@medplum/core';
import type { HealthcareService, Location, Organization } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  healthFacilityTypes,
  nepalAddress,
  nhfrIdentifier,
  npMeta,
  type FacilityClassification,
} from '@/fhir/np-core';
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

const AUTHORITIES = [
  { key: '1', label: 'Government' },
  { key: '2', label: 'Non-Government' },
];
const LEVELS = [
  { key: 'federal', label: 'Federal' },
  { key: 'provincial', label: 'Provincial' },
  { key: 'local', label: 'Local' },
];
const OWNERSHIPS = [
  { key: '5', label: 'MoHFS' },
  { key: '2', label: 'MoE' },
  { key: '14', label: 'Private' },
  { key: '8', label: 'Trust' },
  { key: '11', label: 'NGO/INGO' },
  { key: '19', label: 'Local Govt' },
];
const FACILITY_TYPES = [
  { key: '3', label: 'General Hospital' },
  { key: '5', label: 'Specialist Hospital' },
  { key: '7', label: 'Teaching Hospital' },
  { key: '18', label: 'Health Clinic' },
  { key: '19', label: 'Specialist Clinic' },
  { key: '20', label: 'Poly Clinic' },
];

/** A2 facilities: Organization (+ Locations and HealthcareServices) CRUD. */
export function FacilitiesPanel() {
  const medplum = useMedplum();
  const orgs = useFhirList('Organization', { _sort: 'name' }, 'Organization');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [type, setType] = useState<OrgType>('clinic');
  const [nhfr, setNhfr] = useState('');
  const [authority, setAuthority] = useState<FacilityClassification['authority']>('2');
  const [level, setLevel] = useState<FacilityClassification['authorityLevel']>('federal');
  const [ownership, setOwnership] = useState('14');
  const [facilityType, setFacilityType] = useState('18');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const isFacility = type === 'hospital' || type === 'clinic';

  const pickType = (next: OrgType) => {
    setType(next);
    if (next === 'hospital') setFacilityType('3');
    if (next === 'clinic') setFacilityType('18');
  };

  const addOrg = async () => {
    if (!name.trim()) {
      setFailure('Organisation name is required.');
      return;
    }
    if (isFacility && !nhfr.trim()) {
      setFailure('NHFR code is required for a registered health facility.');
      return;
    }
    setBusy(true);
    setFailure(undefined);
    try {
      const created = await medplum.createResource<Organization>({
        resourceType: 'Organization',
        meta: npMeta(isFacility ? 'healthFacility' : 'organization'),
        identifier: isFacility ? [nhfrIdentifier(nhfr.trim())] : undefined,
        active: true,
        name: name.trim(),
        type: isFacility
          ? healthFacilityTypes({ authority, authorityLevel: level, ownership, facilityType })
          : [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/organization-type', code: 'prov', display: 'Healthcare Provider' }], text: 'Pharmacy' }],
        address: city.trim() ? [nepalAddress({ city: city.trim() })] : undefined,
      });
      setName('');
      setCity('');
      setNhfr('');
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
        <Chips options={ORG_TYPES.map((t) => ({ key: t.key, label: t.label }))} value={type} onChange={pickType} />
        {isFacility && (
          <>
            <Field label="NHFR code" value={nhfr} onChangeText={setNhfr} placeholder="1-1-001-0001" keyboardType="numbers-and-punctuation" />
            <Text style={TkText.label}>Authority</Text>
            <Chips options={AUTHORITIES} value={authority} onChange={(k) => setAuthority(k === '1' ? '1' : '2')} />
            <Text style={TkText.label}>Authority level</Text>
            <Chips
              options={LEVELS}
              value={level}
              onChange={(k) => setLevel(k === 'federal' || k === 'provincial' ? k : 'local')}
            />
            <Text style={TkText.label}>Ownership</Text>
            <Chips options={OWNERSHIPS} value={ownership} onChange={setOwnership} />
            <Text style={TkText.label}>Facility type</Text>
            <Chips options={FACILITY_TYPES} value={facilityType} onChange={setFacilityType} />
          </>
        )}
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
        meta: npMeta('location'),
        status: 'active',
        name: locName.trim(),
        description: locAddr.trim() || undefined,
        address: locAddr.trim() ? nepalAddress({ line: locAddr.trim() }) : undefined,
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
        meta: npMeta('healthcareService'),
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
