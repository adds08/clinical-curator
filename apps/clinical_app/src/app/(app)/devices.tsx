import { normalizeErrorString } from '@medplum/core';
import { useMedplum } from '@medplum/react-hooks';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { platformUrl } from '@/fhir/platform';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, Field, PageHeader, Row } from '@/ui/form';
import { Card, EmptyState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

type Enrollment = {
  id: string;
  device_id?: string | null;
  platform: string;
  status: string;
  last_seen_at?: string | null;
  created_at: string;
};

const PLATFORMS = [
  { key: 'ios', label: 'iPhone / Watch' },
  { key: 'android', label: 'Android / Wear' },
  { key: 'ble', label: 'BLE device' },
  { key: 'manual', label: 'Manual' },
] as const;
type PlatformKey = (typeof PLATFORMS)[number]['key'];

/** PHR connected devices: enroll a phone/watch/medical device for NP Core vitals ingest. */
export default function DevicesScreen() {
  const medplum = useMedplum();
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [deviceId, setDeviceId] = useState('');
  const [platform, setPlatform] = useState<PlatformKey>('ios');
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState<string>();
  const [message, setMessage] = useState<string>();

  const accessToken = medplum.getAccessToken();
  const load = async () => {
    if (!accessToken) return;
    try {
      const res = await fetch(platformUrl('/api/devices/enrollments'), { headers: { authorization: `Bearer ${accessToken}` } });
      if (!res.ok) throw new Error(`Failed to load devices (${res.status})`);
      const data = (await res.json()) as { enrollments?: Enrollment[] };
      setEnrollments(data.enrollments ?? []);
      setError(undefined);
    } catch (e) {
      setError(normalizeErrorString(e));
    }
  };

  useEffect(() => {
    if (!accessToken) return;
    let cancelled = false;
    fetch(platformUrl('/api/devices/enrollments'), { headers: { authorization: `Bearer ${accessToken}` } })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Failed to load devices (${res.status})`);
        return (await res.json()) as { enrollments?: Enrollment[] };
      })
      .then((data) => {
        if (cancelled) return;
        setEnrollments(data.enrollments ?? []);
        setError(undefined);
      })
      .catch((e) => {
        if (!cancelled) setError(normalizeErrorString(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  const enroll = async () => {
    if (!accessToken || !deviceId.trim()) {
      setMessage('Enter a device name/ID first.');
      return;
    }
    setBusy(true);
    setMessage(undefined);
    setToken(undefined);
    try {
      const res = await fetch(platformUrl('/api/devices/enroll'), {
        method: 'POST',
        headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({ deviceId: deviceId.trim(), platform, scopes: ['vitals:write'] }),
      });
      if (!res.ok) throw new Error((await res.text()).slice(0, 200));
      const data = (await res.json()) as { token?: string };
      setToken(data.token);
      setMessage('Device enrolled. The enrollment token is shown once — store it on the device.');
      setDeviceId('');
      await load();
    } catch (e) {
      setMessage(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageHeader title="Connected devices" resource="Device · Observation" back />
      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="Enroll a device" />
        <Field label="Device name / ID" value={deviceId} onChangeText={setDeviceId} placeholder="Apple Watch — Arjun" />
        <Text style={TkText.label}>Source</Text>
        <Chips options={PLATFORMS.map((p) => ({ key: p.key, label: p.label }))} value={platform} onChange={setPlatform} />
        {message && <Text style={TkText.meta}>{message}</Text>}
        {token && (
          <Card tone="dark" style={{ gap: Tk.s4 }}>
            <Text style={[TkText.label, { color: Tk.onDark }]}>Enrollment token (shown once)</Text>
            <Text selectable style={[TkText.bodyMedium, { color: Tk.onDark }]}>{token}</Text>
          </Card>
        )}
        <PillButton label="Enroll device" tone="accent" loading={busy} onPress={enroll} />
        <Text style={TkText.meta}>
          Devices send NP Core-profiled FHIR Observation bundles to POST /devices/ingest with Bearer access + X-Device-Id.
        </Text>
      </Card>

      <SectionHeader title={`Enrolled devices (${enrollments.length})`} />
      {loading ? (
        <LoadingState />
      ) : error ? (
        <Text style={[TkText.meta, { color: Tk.critical }]}>{error}</Text>
      ) : enrollments.length === 0 ? (
        <EmptyState icon="watch-outline" title="No devices enrolled" body="Sync vitals from a phone, watch or medical device." />
      ) : (
        <View style={{ gap: Tk.s12 }}>
          {enrollments.map((e) => (
            <Card key={e.id} style={styles.card}>
              <View style={styles.top}>
                <View style={{ flex: 1 }}>
                  <Text style={TkText.title}>{e.device_id ?? 'Unnamed device'}</Text>
                  <Text style={TkText.meta}>{e.platform}</Text>
                </View>
                <StatusPill label={e.status} tone={e.status === 'active' ? 'success' : 'neutral'} />
              </View>
              <Row label="Last sync" value={e.last_seen_at ? new Date(e.last_seen_at).toLocaleString() : 'Never'} />
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Tk.s8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12 },
});
