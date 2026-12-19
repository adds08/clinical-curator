import { normalizeErrorString } from '@medplum/core';
import { useMedplum } from '@medplum/react-hooks';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { platformUrl } from '@/fhir/platform';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, Field, PageHeader } from '@/ui/form';
import { Card, EmptyState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

type Tenant = {
  slug: string;
  name: string;
  type?: string;
  region?: string;
  status?: string;
  medplum_project_id?: string | null;
};

const TENANT_TYPES = [
  { key: 'hospital', label: 'Hospital' },
  { key: 'clinic', label: 'Clinic' },
  { key: 'pharmacy', label: 'Pharmacy' },
  { key: 'lab', label: 'Laboratory' },
] as const;
type TenantType = (typeof TENANT_TYPES)[number]['key'];

/** Ops tenant registry: list and register multi-tenant organizations. */
export default function AdminTenantsScreen() {
  const medplum = useMedplum();
  const { user } = useAuth();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<TenantType>('clinic');
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const token = medplum.getAccessToken();

  const load = async () => {
    if (!token) return;
    const res = await fetch(platformUrl('/api/tenants'), { headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) return;
    const data = (await res.json()) as { entry?: { id: string; name: string; alias?: string[]; extension?: { url: string; valueString?: string }[] }[] };
    setTenants(
      (data.entry ?? []).map((e) => ({
        slug: e.id,
        name: e.name,
        type: e.alias?.[0],
        region: e.extension?.find((x) => x.url.endsWith(':region'))?.valueString,
      })),
    );
  };

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    fetch(platformUrl('/api/tenants'), { headers: { authorization: `Bearer ${token}` } })
      .then(async (res) => (res.ok ? ((await res.json()) as { entry?: { id: string; name: string; alias?: string[]; extension?: { url: string; valueString?: string }[] }[] }) : { entry: [] }))
      .then((data) => {
        if (cancelled) return;
        setTenants(
          (data.entry ?? []).map((e) => ({
            slug: e.id,
            name: e.name,
            type: e.alias?.[0],
            region: e.extension?.find((x) => x.url.endsWith(':region'))?.valueString,
          })),
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [token]);

  const createTenant = async () => {
    if (!token || !slug.trim() || !name.trim()) {
      setMessage('Slug and name are required.');
      return;
    }
    if (!/^[a-z0-9][a-z0-9-]*$/.test(slug.trim())) {
      setMessage('Slug must be lowercase letters, numbers and hyphens.');
      return;
    }
    const accessToken = token;
    setBusy(true);
    setMessage(undefined);
    try {
      const res = await fetch(platformUrl('/api/tenants'), {
        method: 'POST',
        headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({ slug: slug.trim(), name: name.trim(), type }),
      });
      if (!res.ok) throw new Error((await res.text()).slice(0, 200));
      setSlug('');
      setName('');
      setMessage('Tenant registered.');
      await load();
    } catch (e) {
      setMessage(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  if (user?.role !== 'admin') {
    return (
      <Screen>
        <PageHeader title="Tenants" resource="Platform · Tenant" back />
        <EmptyState icon="lock-closed-outline" title="Administrators only" />
      </Screen>
    );
  }

  return (
    <Screen>
      <PageHeader title="Tenants" resource="Platform · Tenant" back />
      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="Register organization" />
        <Field label="Slug" value={slug} onChangeText={setSlug} placeholder="bir-hospital" autoCapitalize="none" />
        <Field label="Name" value={name} onChangeText={setName} placeholder="Bir Hospital" />
        <Text style={TkText.label}>Type</Text>
        <Chips options={TENANT_TYPES.map((t) => ({ key: t.key, label: t.label }))} value={type} onChange={setType} />
        {message && <Text style={TkText.meta}>{message}</Text>}
        <PillButton label="Register tenant" tone="accent" loading={busy} onPress={createTenant} />
      </Card>
      <SectionHeader title={`Registered tenants (${tenants.length})`} />
      <View style={{ gap: Tk.s12 }}>
        {tenants.map((t) => (
          <Card key={t.slug} style={styles.card}>
            <View style={styles.top}>
              <View style={{ flex: 1 }}>
                <Text style={TkText.title}>{t.name}</Text>
                <Text style={TkText.meta}>{[t.slug, t.type, t.region].filter(Boolean).join(' · ')}</Text>
              </View>
              <StatusPill label={t.status ?? 'active'} tone="success" />
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Tk.s8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12 },
});
