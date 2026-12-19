import { normalizeErrorString } from '@medplum/core';
import type { Encounter, Location, Organization, Patient } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { PatientPicker } from '@/features/practitioner/patient-picker';
import { encounterIdentifier, NP_CORE_SYSTEM, npMeta } from '@/fhir/np-core';
import { formatName } from '@/fhir/format';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, PageHeader, Row } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

const ACT_CODE = 'http://terminology.hl7.org/CodeSystem/v3-ActCode';
const SNOMED = 'http://snomed.info/sct';

/** Hospital ADT board: admit to ward/location, view active inpatients, discharge. */
export default function WardScreen() {
  const medplum = useMedplum();
  const { user } = useAuth();
  const encounters = useFhirList('Encounter', { _sort: '-date', _count: 300 }, 'Encounter');
  const patients = useFhirList('Patient', { _count: 500 });
  const locations = useFhirList('Location', { status: 'active' });
  const orgs = useFhirList('Organization');
  const [patientId, setPatientId] = useState<string>();
  const [locationId, setLocationId] = useState<string>();
  const [admitAs, setAdmitAs] = useState<'inpatient' | 'emergency'>('inpatient');
  const [busyId, setBusyId] = useState<string>();
  const [failure, setFailure] = useState<string>();

  const patientMap = useMemo(() => {
    const map: Record<string, Patient> = {};
    for (const p of patients.items) if (p.id) map[p.id] = p;
    return map;
  }, [patients.items]);
  const locationMap = useMemo(() => {
    const map: Record<string, Location> = {};
    for (const l of locations.items) if (l.id) map[l.id] = l;
    return map;
  }, [locations.items]);
  const facility = useMemo(() => {
    const org = orgs.items.find((o: Organization) => o.identifier?.some((i) => i.system === NP_CORE_SYSTEM.nhfr));
    return {
      nhfr: org?.identifier?.find((i) => i.system === NP_CORE_SYSTEM.nhfr)?.value ?? 'DEMO-NHFR-0001',
      reference: org?.id ? `Organization/${org.id}` : undefined,
    };
  }, [orgs.items]);

  const active = encounters.items.filter((e) => e.status !== 'finished' && e.status !== 'cancelled' && e.status !== 'entered-in-error');
  const selectedLocation = locationId ? locations.items.find((l) => l.id === locationId) : undefined;

  const admit = async () => {
    if (!patientId) {
      setFailure('Choose a patient.');
      return;
    }
    if (!user?.fhirRef.startsWith('Practitioner/')) {
      setFailure('Only a practitioner can admit a patient.');
      return;
    }
    setBusyId('admit');
    setFailure(undefined);
    try {
      const now = new Date().toISOString();
      const encounter: Encounter = {
        resourceType: 'Encounter',
        meta: npMeta('encounter'),
        identifier: [encounterIdentifier(facility.nhfr, `ADM-${Date.now()}`)],
        status: 'in-progress',
        class: {
          system: ACT_CODE,
          code: admitAs === 'emergency' ? 'EMER' : 'IMP',
          display: admitAs === 'emergency' ? 'emergency' : 'inpatient encounter',
        },
        type: [
          {
            coding: [
              {
                system: SNOMED,
                code: admitAs === 'emergency' ? '50849002' : '32485007',
                display: admitAs === 'emergency' ? 'Emergency hospital admission' : 'Hospital admission',
              },
            ],
          },
        ],
        subject: { reference: `Patient/${patientId}` },
        participant: [{ individual: { reference: user.fhirRef } }],
        serviceProvider: facility.reference ? { reference: facility.reference } : undefined,
        location: selectedLocation
          ? [{ location: { reference: `Location/${selectedLocation.id}` }, status: 'active' }]
          : undefined,
        period: { start: now },
      };
      const created = await medplum.createResource<Encounter>(encounter);
      setPatientId(undefined);
      encounters.reload();
      router.push(`/encounters/${created.id}` as never);
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusyId(undefined);
    }
  };

  const discharge = async (encounter: Encounter) => {
    if (!encounter.id) return;
    setBusyId(encounter.id);
    setFailure(undefined);
    try {
      await medplum.updateResource<Encounter>({
        ...encounter,
        status: 'finished',
        period: { start: encounter.period?.start ?? new Date().toISOString(), end: new Date().toISOString() },
      });
      encounters.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusyId(undefined);
    }
  };

  const loading = encounters.loading || patients.loading || locations.loading || orgs.loading;
  const error = encounters.error ?? patients.error;

  return (
    <Screen>
      <PageHeader title="Ward & ADT" resource="Encounter · Location" back />
      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="Admit patient" />
        <PatientPicker value={patientId} onChange={setPatientId} />
        <Text style={TkText.label}>Admit as</Text>
        <Chips
          options={[
            { key: 'inpatient', label: 'Inpatient (IMP)' },
            { key: 'emergency', label: 'Emergency (EMER)' },
          ]}
          value={admitAs}
          onChange={setAdmitAs}
        />
        <Text style={TkText.label}>Ward / bed location (optional)</Text>
        <Chips
          options={[
            { key: '', label: 'Unassigned' },
            ...locations.items.map((l) => ({ key: l.id ?? '', label: l.name ?? 'Location' })),
          ]}
          value={locationId ?? ''}
          onChange={(k) => setLocationId(k || undefined)}
        />
        {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
        <PillButton label="Admit" tone="accent" loading={busyId === 'admit'} onPress={admit} />
      </Card>

      <SectionHeader title={`Active inpatients (${active.length})`} />
      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={encounters.reload} />
      ) : active.length === 0 ? (
        <EmptyState icon="bed-outline" title="No active admissions" />
      ) : (
        <View style={{ gap: Tk.s12 }}>
          {active.map((enc) => {
            const pid = enc.subject?.reference?.split('/')[1];
            const patient = pid ? patientMap[pid] : undefined;
            const locRef = enc.location?.[0]?.location?.reference;
            const locId = locRef?.split('/')[1];
            const location = locId ? locationMap[locId] : undefined;
            return (
              <Card key={enc.id} style={styles.card}>
                <View style={styles.top}>
                  <View style={{ flex: 1 }}>
                    <Text style={TkText.title}>{formatName(patient?.name)}</Text>
                    <Text style={TkText.meta}>
                      {[enc.class?.code, location?.name ?? 'Unassigned bed', enc.period?.start?.slice(0, 10)].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <StatusPill label={enc.status} tone={enc.status === 'in-progress' ? 'accent' : 'warning'} />
                </View>
                <Row label="Encounter" value={enc.identifier?.[0]?.value ?? enc.id ?? '—'} />
                <View style={styles.actions}>
                  {pid && <PillButton label="Chart" tone="light" onPress={() => router.push(`/patients/${pid}` as never)} />}
                  {enc.id && <PillButton label="Open encounter" tone="light" onPress={() => router.push(`/encounters/${enc.id}` as never)} />}
                  <PillButton label="Discharge" tone="light" loading={busyId === enc.id} onPress={() => discharge(enc)} />
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Tk.s8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s8 },
});
