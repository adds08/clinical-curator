import { Text, View } from 'react-native';

import { formatDate, formatTime } from '@/fhir/format';
import { conceptText } from '@/fhir/records';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader, Row } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, Screen, SectionHeader, StatusPill } from '@/ui/kit';

const VIRTUAL = 'http://terminology.hl7.org/CodeSystem/v3-ActCode|VR';

/** P10 Telemedicine: video calls are not available yet (no provider chosen); virtual Encounters are listed. */
export default function TelemedicineScreen() {
  const encounters = useFhirList('Encounter', { class: VIRTUAL, _sort: '-date' });
  return (
    <Screen>
      <PageHeader title="Telemedicine" resource="Encounter (class VR)" back />
      <Card style={{ gap: Tk.s8 }}>
        <StatusPill label="not available yet" tone="warning" />
        <Text style={TkText.subtitle}>Video consultations are not available yet.</Text>
        <Text style={TkText.body}>We are still choosing a video provider. Until then, book an in-person Appointment from Services. Virtual visits recorded by your Practitioner will appear below.</Text>
      </Card>
      <View style={{ gap: Tk.s12 }}>
        <SectionHeader title="Virtual Encounters" />
        {encounters.loading ? <LoadingState /> : encounters.error ? <ErrorState message={encounters.error} onRetry={encounters.reload} /> : encounters.items.length === 0 ? (
          <EmptyState icon="videocam-outline" title="No virtual Encounters" />
        ) : (
          encounters.items.map((e) => (
            <Card key={e.id} style={{ gap: Tk.s8 }}>
              <Row label={e.type?.[0] ? conceptText(e.type[0]) : 'Virtual visit'} value={<StatusPill label={e.status} tone="neutral" />} />
              <Text style={TkText.meta}>{`${formatDate(e.period?.start)} · ${formatTime(e.period?.start)}`}</Text>
            </Card>
          ))
        )}
      </View>
    </Screen>
  );
}
