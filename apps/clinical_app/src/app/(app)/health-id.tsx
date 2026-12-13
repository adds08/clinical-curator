import { useMedplumProfile } from '@medplum/react-hooks';
import QRCode from 'react-native-qrcode-svg';
import { StyleSheet, Text, View } from 'react-native';

import { formatName } from '@/fhir/format';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader, Row } from '@/ui/form';
import { Card, EmptyState, LoadingState, Screen } from '@/ui/kit';

const HEALTH_ID_SYSTEM = 'urn:clinical-curator:health-id';

/** P6 Health ID card: Patient.identifier (health-id) + a QR code others can scan. */
export default function HealthIdScreen() {
  const profile = useMedplumProfile();
  if (!profile) return <Screen><LoadingState /></Screen>;
  if (profile.resourceType !== 'Patient') {
    return <Screen><PageHeader title="Health ID" back /><EmptyState icon="id-card-outline" title="Only available to Patients" /></Screen>;
  }
  const healthId = profile.identifier?.find((i) => i.system === HEALTH_ID_SYSTEM)?.value;
  const name = formatName(profile.name);
  // The QR carries only the Health ID and the Patient reference — no clinical data.
  const payload = JSON.stringify({ healthId, patient: `Patient/${profile.id}` });

  return (
    <Screen>
      <PageHeader title="Health ID" resource="Patient.identifier" back />
      <Card tone="accent" style={styles.card}>
        <Text style={[TkText.label, { color: Tk.onAccent }]}>NEPAL HEALTH ID</Text>
        <Text style={[TkText.numberL, { color: Tk.onAccent }]}>{healthId ?? 'Not issued'}</Text>
        <Text style={[TkText.title, { color: Tk.onAccent }]}>{name}</Text>
      </Card>
      <Card style={styles.qr}>
        {healthId ? (
          <View style={styles.qrBox}>
            <QRCode value={payload} size={200} />
          </View>
        ) : (
          <EmptyState icon="qr-code-outline" title="No Health ID yet" body="Ask your facility to issue one." />
        )}
        <Text style={TkText.meta}>Show this code at a facility to share your Health ID.</Text>
      </Card>
      <Card style={{ gap: Tk.s12 }}>
        <Row label="Gender" value={profile.gender ?? '—'} />
        <Row label="Date of birth" value={profile.birthDate ?? '—'} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Tk.s8 },
  qr: { alignItems: 'center', gap: Tk.s16 },
  qrBox: { padding: Tk.s16, backgroundColor: Tk.card },
});
