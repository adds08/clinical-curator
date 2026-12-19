import { normalizeErrorString } from '@medplum/core';
import { useMedplum } from '@medplum/react-hooks';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { platformUrl } from '@/fhir/platform';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, Field, PageHeader, Row } from '@/ui/form';
import { Card, EmptyState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

type Connection = {
  id: string;
  tenant_slug: string;
  kind: string;
  name: string;
  direction: string;
  endpoint?: string | null;
  status: string;
  created_at: string;
};

const KINDS = [
  { key: 'fhir-r4', label: 'FHIR R4' },
  { key: 'hl7v2-mllp', label: 'HL7 v2 MLLP' },
  { key: 'ccda', label: 'C-CDA' },
  { key: 'csv', label: 'CSV/PDF' },
  { key: 'device-cloud', label: 'Device cloud' },
] as const;
type Kind = (typeof KINDS)[number]['key'];
const DIRECTIONS = [
  { key: 'inbound', label: 'Inbound' },
  { key: 'outbound', label: 'Outbound' },
  { key: 'bidirectional', label: 'Both' },
] as const;

/** Ops interop console: tenant connections and directory sync. */
export default function AdminInteropScreen() {
  const medplum = useMedplum();
  const { user } = useAuth();
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [name, setName] = useState('');
  const [endpoint, setEndpoint] = useState('');
  const [kind, setKind] = useState<Kind>('fhir-r4');
  const [direction, setDirection] = useState<'inbound' | 'outbound' | 'bidirectional'>('inbound');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();

  const token = medplum.getAccessToken();
  const load = async () => {
    if (!token) return;
    try {
      const res = await fetch(platformUrl('/api/interop/connections?tenant=demo'), {
        headers: { authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`Failed to load connections (${res.status})`);
      const data = (await res.json()) as { connections?: Connection[] };
      setConnections(data.connections ?? []);
      setError(undefined);
    } catch (e) {
      setError(normalizeErrorString(e));
    }
  };

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    fetch(platformUrl('/api/interop/connections?tenant=demo'), {
      headers: { authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Failed to load connections (${res.status})`);
        return (await res.json()) as { connections?: Connection[] };
      })
      .then((data) => {
        if (cancelled) return;
        setConnections(data.connections ?? []);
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
  }, [token]);

  const addConnection = async () => {
    if (!token || !name.trim()) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const res = await fetch(platformUrl('/api/interop/connections'), {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          tenantSlug: 'demo',
          kind,
          name: name.trim(),
          direction,
          endpoint: endpoint.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error((await res.text()).slice(0, 200));
      setName('');
      setEndpoint('');
      setMessage('Connection saved.');
      await load();
    } catch (e) {
      setMessage(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  const syncDirectory = async () => {
    if (!token) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const res = await fetch(platformUrl('/api/directory/sync'), {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ tenantSlug: 'demo' }),
      });
      if (!res.ok) throw new Error((await res.text()).slice(0, 200));
      const data = (await res.json()) as { synced?: number };
      setMessage(`Directory synced: ${data.synced ?? 0} facility/service entries.`);
    } catch (e) {
      setMessage(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  if (user?.role !== 'admin') {
    return (
      <Screen>
        <PageHeader title="Interop & connectors" resource="Platform" back />
        <EmptyState icon="lock-closed-outline" title="Administrators only" />
      </Screen>
    );
  }

  return (
    <Screen>
      <PageHeader title="Interop & connectors" resource="Platform · Connection" back />
      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="Add connection" />
        <Field label="Name" value={name} onChangeText={setName} placeholder="Bir Hospital FHIR endpoint" />
        <Field label="Endpoint URL" value={endpoint} onChangeText={setEndpoint} placeholder="https://emr.example.org/fhir/R4" autoCapitalize="none" />
        <Text style={TkText.label}>Type</Text>
        <Chips options={KINDS.map((k) => ({ key: k.key, label: k.label }))} value={kind} onChange={setKind} />
        <Text style={TkText.label}>Direction</Text>
        <Chips
          options={DIRECTIONS.map((d) => ({ key: d.key, label: d.label }))}
          value={direction}
          onChange={(k) => setDirection(k === 'inbound' ? 'inbound' : k === 'outbound' ? 'outbound' : 'bidirectional')}
        />
        {message && <Text style={TkText.meta}>{message}</Text>}
        <View style={styles.actions}>
          <PillButton label="Save connection" tone="accent" loading={busy} onPress={addConnection} />
          <PillButton label="Sync care directory" tone="light" loading={busy} onPress={syncDirectory} />
        </View>
      </Card>

      <SectionHeader title={`Connections (${connections.length})`} />
      {loading ? (
        <LoadingState label="Loading connections…" />
      ) : error ? (
        <Text style={[TkText.meta, { color: Tk.critical }]}>{error}</Text>
      ) : connections.length === 0 ? (
        <EmptyState icon="git-network-outline" title="No connections yet" body="Add a FHIR, HL7 v2, C-CDA, CSV or device-cloud connection." />
      ) : (
        <View style={{ gap: Tk.s12 }}>
          {connections.map((c) => (
            <Card key={c.id} style={styles.card}>
              <View style={styles.top}>
                <View style={{ flex: 1 }}>
                  <Text style={TkText.title}>{c.name}</Text>
                  <Text style={TkText.meta}>{[c.kind, c.direction, c.tenant_slug].join(' · ')}</Text>
                </View>
                <StatusPill label={c.status} tone={c.status === 'active' ? 'success' : 'info'} />
              </View>
              {c.endpoint && <Row label="Endpoint" value={c.endpoint} />}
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s8 },
});
