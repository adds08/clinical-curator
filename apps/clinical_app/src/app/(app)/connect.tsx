import { normalizeErrorString } from '@medplum/core';
import { useMedplum } from '@medplum/react-hooks';
import { useState } from 'react';
import { Text } from 'react-native';

import { platformUrl } from '@/fhir/platform';
import { Tk, TkText } from '@/theme/tokens';
import { Field, PageHeader } from '@/ui/form';
import { Card, PillButton, Screen, SectionHeader } from '@/ui/kit';

/** PHR: connect any FHIR R4 vendor by pulling Patient/$everything into an imported document. */
export default function ConnectScreen() {
  const medplum = useMedplum();
  const [baseUrl, setBaseUrl] = useState('http://localhost:8103');
  const [externalPatientId, setExternalPatientId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const [counts, setCounts] = useState<Record<string, number>>();

  const importRecords = async () => {
    const token = medplum.getAccessToken();
    if (!token) {
      setMessage('Sign in required.');
      return;
    }
    if (!baseUrl.trim() || !externalPatientId.trim() || !accessToken.trim()) {
      setMessage('FHIR base URL, patient id and access token are required.');
      return;
    }
    setBusy(true);
    setMessage(undefined);
    setCounts(undefined);
    try {
      const res = await fetch(platformUrl('/api/interop/fhir/import'), {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ baseUrl: baseUrl.trim(), externalPatientId: externalPatientId.trim(), accessToken: accessToken.trim() }),
      });
      const data = (await res.json()) as Record<string, any>;
      if (!res.ok) {
        setMessage(data?.issue?.[0]?.diagnostics ?? `Import failed (${res.status})`);
        return;
      }
      setMessage(
        `Imported ${data.imported ?? 0} resources from ${baseUrl.trim()} — ${data.mappedObservations ?? 0} observations mapped into your chart${
          data.mappingFailures ? ` (${data.mappingFailures} skipped)` : ''
        }. Saved as ${data.documentReference}.`,
      );
      setCounts(data.counts ?? {});
      setAccessToken('');
    } catch (e) {
      setMessage(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageHeader title="Connect health records" resource="DocumentReference · Patient/$everything" back />
      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="Import from any FHIR R4 server" />
        <Text style={TkText.meta}>
          Works with any vendor that exposes a FHIR R4 patient access endpoint. The access token is used once for this
          import and is never stored by the platform.
        </Text>
        <Field label="FHIR base URL" value={baseUrl} onChangeText={setBaseUrl} placeholder="https://hospital.example.org/fhir/R4" autoCapitalize="none" />
        <Field label="Patient id on that server" value={externalPatientId} onChangeText={setExternalPatientId} placeholder="12345" autoCapitalize="none" />
        <Field label="Access token (one-time)" value={accessToken} onChangeText={setAccessToken} placeholder="Bearer token from SMART patient access" secureTextEntry autoCapitalize="none" />
        {message && <Text style={TkText.meta}>{message}</Text>}
        {counts && (
          <Text style={TkText.meta}>
            {Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(' · ')}
          </Text>
        )}
        <PillButton label="Import records" tone="accent" loading={busy} onPress={importRecords} />
        <Text style={TkText.meta}>
          The imported bundle is attached to your PHR as a clinical document with source provenance and a linked import
          record. Future connector jobs can map observations and conditions discretely into NP Core profiles.
        </Text>
      </Card>
      <Card tone="dark" style={{ gap: Tk.s4 }}>
        <Text style={[TkText.subtitle, { color: Tk.onDark }]}>Native iOS/Android apps</Text>
        <Text style={[TkText.meta, { color: Tk.onDark, opacity: 0.85 }]}>
          HealthKit, Health Connect and BLE device sync send NP Core Observation transaction bundles to /devices/ingest.
        </Text>
      </Card>
    </Screen>
  );
}
