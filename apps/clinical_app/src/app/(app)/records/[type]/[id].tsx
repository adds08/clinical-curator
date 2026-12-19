import type { Observation, Resource } from '@medplum/fhirtypes';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { useMedplum } from '@medplum/react-hooks';
import { normalizeErrorString } from '@medplum/core';
import { observationValue } from '@/fhir/format';
import { conceptText, isRecordKind, summarize } from '@/fhir/records';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader, Row } from '@/ui/form';
import { Card, ErrorState, LoadingState, Screen, SectionHeader, StatusPill } from '@/ui/kit';

/** P4 record detail. DiagnosticReport also lists the Observations it references (labs). */
export default function RecordDetail() {
  const { type, id } = useLocalSearchParams<{ type: string; id: string }>();
  const medplum = useMedplum();
  const [record, setRecord] = useState<Resource>();
  const [error, setError] = useState<string>();

  const invalid = !isRecordKind(type) || !id;
  useEffect(() => {
    if (!isRecordKind(type) || !id) return;
    medplum.readResource(type, id).then(setRecord, (e: unknown) => setError(normalizeErrorString(e)));
  }, [medplum, type, id]);

  if (invalid || error) return <Screen><PageHeader title="Record" back /><ErrorState message={error ?? 'Unknown record.'} /></Screen>;
  if (!record) return <Screen><LoadingState /></Screen>;
  const s = summarize(record);

  return (
    <Screen>
      <PageHeader title={s.title} resource={record.resourceType} back />
      <Card style={{ gap: Tk.s12 }}>
        {s.status && <StatusPill label={s.status} tone="neutral" />}
        {s.date && <Row label="Date" value={s.date.slice(0, 10)} />}
        {!!s.subtitle && <Row label="Detail" value={s.subtitle} />}
        <Specifics record={record} />
      </Card>
      {record.resourceType === 'DiagnosticReport' && <ReportResults reportId={record.id} refs={(record.result ?? []).map((r) => r.reference ?? '')} />}
      {record.resourceType === 'CarePlan' && !!record.note?.length && (
        <Card style={{ gap: Tk.s8 }}>
          <SectionHeader title="Plan" />
          {record.note.map((n, i) => <Text key={i} style={TkText.body}>{n.text}</Text>)}
        </Card>
      )}
    </Screen>
  );
}

function Specifics({ record }: { record: Resource }) {
  switch (record.resourceType) {
    case 'Condition':
      return (
        <>
          {record.verificationStatus && <Row label="Verification" value={conceptText(record.verificationStatus)} />}
          {record.category?.[0] && <Row label="Category" value={conceptText(record.category[0])} />}
          {record.note?.[0]?.text && <Row label="Note" value={record.note[0].text} />}
        </>
      );
    case 'Encounter':
      return (
        <>
          {record.class && <Row label="Class" value={record.class.display ?? record.class.code ?? '—'} />}
          {record.period?.end && <Row label="Ended" value={record.period.end.slice(0, 16).replace('T', ' ')} />}
        </>
      );
    case 'Observation': {
      const value = record.valueQuantity
        ? `${record.valueQuantity.value ?? '—'} ${record.valueQuantity.unit ?? ''}`.trim()
        : record.component?.length
          ? record.component.map((c) => `${c.code?.coding?.[0]?.display ?? c.code?.coding?.[0]?.code}: ${c.valueQuantity?.value ?? '—'} ${c.valueQuantity?.unit ?? ''}`).join(' · ')
          : conceptText(record.valueCodeableConcept);
      return (
        <>
          <Row label="Value" value={value} />
          {record.category?.[0] && <Row label="Category" value={conceptText(record.category[0])} />}
          {record.note?.[0]?.text && <Row label="Source" value={record.note[0].text} />}
        </>
      );
    }
    case 'MedicationRequest':
      return (
        <>
          {record.dosageInstruction?.[0]?.text && <Row label="Dosage" value={record.dosageInstruction[0].text} />}
          {record.requester?.display && <Row label="Prescribed by" value={record.requester.display} />}
        </>
      );
    case 'AllergyIntolerance':
      return (
        <>
          {record.type && <Row label="Type" value={record.type} />}
          {record.criticality && <Row label="Criticality" value={record.criticality} />}
          {record.reaction?.[0]?.manifestation?.[0] && <Row label="Reaction" value={conceptText(record.reaction[0].manifestation[0])} />}
        </>
      );
    case 'DocumentReference':
      return (
        <>
          <Row label="Type" value={conceptText(record.type)} />
          {record.content?.[0]?.attachment?.title && <Row label="Attachment" value={record.content[0].attachment.title} />}
          {record.content?.[0]?.attachment?.contentType && <Row label="Format" value={record.content[0].attachment.contentType} />}
          {record.author?.[0]?.display && <Row label="Author" value={record.author[0].display} />}
        </>
      );
    case 'Immunization':
      return record.performer?.[0]?.actor?.display ? <Row label="Given by" value={record.performer[0].actor.display} /> : null;
    default:
      return null;
  }
}

function ReportResults({ refs }: { reportId?: string; refs: string[] }) {
  const ids = refs.filter((r) => r.startsWith('Observation/')).map((r) => r.slice('Observation/'.length));
  const obs = useFhirList('Observation', ids.length ? { _id: ids.join(',') } : { _id: 'none' });
  return (
    <Card style={{ gap: Tk.s12 }}>
      <SectionHeader title="Results" />
      {obs.loading ? <LoadingState /> : obs.items.length === 0 ? <Text style={TkText.meta}>No linked Observations.</Text> : (
        obs.items.map((o: Observation) => {
          const v = observationValue(o);
          return (
            <View key={o.id}>
              <Row label={conceptText(o.code)} value={`${v.value} ${v.unit}`.trim()} />
            </View>
          );
        })
      )}
    </Card>
  );
}
