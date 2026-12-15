import { normalizeErrorString } from '@medplum/core';
import type { ProjectMembership } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Config, resolveProjectId } from '@/config';
import { formatName } from '@/fhir/format';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, Field, Row } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, SectionHeader, StatusPill } from '@/ui/kit';

const ROLES = [
  { key: 'patient', label: 'Patient' },
  { key: 'practitioner', label: 'Practitioner' },
  { key: 'admin', label: 'Admin' },
] as const;
type RoleKey = (typeof ROLES)[number]['key'];

/** A3 users & roles: list memberships, invite users, switch access policy, deactivate. */
export function UsersPanel() {
  const medplum = useMedplum();
  // No _sort: ProjectMembership has no sortable name index on this server (400).
  const memberships = useFhirList('ProjectMembership', { _count: '200' }, 'ProjectMembership');
  const policies = useFhirList('AccessPolicy', { name: 'Clinical Curator Patient' });
  const practitionerPolicy = useFhirList('AccessPolicy', { name: 'Clinical Curator Practitioner' });

  const [role, setRole] = useState<RoleKey>('practitioner');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean }>();

  const patientPolicyId = policies.items[0]?.id;
  const practitionerPolicyId = practitionerPolicy.items[0]?.id;

  const invite = async () => {
    setBusy(true);
    setMessage(undefined);
    try {
      const projectId = await resolveProjectId();
      if (!projectId) throw new Error('projectId unavailable (runtime /config.json or EXPO_PUBLIC_PROJECT_ID)');
      const membership: Record<string, unknown> = {};
      if (role === 'admin') membership.admin = true;
      else if (role === 'patient' && patientPolicyId) membership.accessPolicy = { reference: `AccessPolicy/${patientPolicyId}` };
      else if (role === 'practitioner' && practitionerPolicyId) membership.accessPolicy = { reference: `AccessPolicy/${practitionerPolicyId}` };
      // Medplum 5.2 OSS has no POST admin/projects/:id/user; /invite creates the
      // User + ProjectMembership + profile. Password provisioning needs email or
      // the Medplum admin console (noted in README §10a).
      await medplum.post(`${Config.medplumUrl.replace(/\/$/, '')}/admin/projects/${projectId}/invite`, {
        resourceType: role === 'patient' ? 'Patient' : 'Practitioner',
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim().toLowerCase(),
        scope: 'project',
        sendEmail: false,
        upsert: true,
        membership,
      });
      setMessage({ text: 'User invited (membership created). Set their password via the Medplum admin console or email reset — SMTP is not configured on this stack.', ok: true });
      setFirstName('');
      setLastName('');
      setEmail('');
      memberships.reload();
    } catch (e) {
      setMessage({ text: normalizeErrorString(e), ok: false });
    } finally {
      setBusy(false);
    }
  };

  const setPolicy = async (m: ProjectMembership, policyId?: string) => {
    if (!policyId) {
      setMessage({ text: 'The named AccessPolicy is not loaded yet — refusing to strip the membership policy.', ok: false });
      return;
    }
    try {
      await medplum.updateResource<ProjectMembership>({
        ...m,
        accessPolicy: policyId ? { reference: `AccessPolicy/${policyId}` } : undefined,
      });
      memberships.reload();
    } catch (e) {
      setMessage({ text: normalizeErrorString(e), ok: false });
    }
  };

  const setActive = async (m: ProjectMembership, active: boolean) => {
    try {
      await medplum.updateResource<ProjectMembership>({ ...m, active });
      memberships.reload();
    } catch (e) {
      setMessage({ text: normalizeErrorString(e), ok: false });
    }
  };

  if (memberships.loading) return <LoadingState label="Loading users…" />;
  if (memberships.error) return <ErrorState message={memberships.error} onRetry={memberships.reload} />;

  return (
    <View style={{ gap: Tk.s16 }}>
      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="Invite user" />
        <Chips options={ROLES.map((r) => ({ key: r.key, label: r.label }))} value={role} onChange={setRole} />
        <Field label="First name" value={firstName} onChangeText={setFirstName} />
        <Field label="Last name" value={lastName} onChangeText={setLastName} />
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
        {message && (
          <Text style={[TkText.meta, { color: message.ok ? Tk.success : Tk.critical }]}>{message.text}</Text>
        )}
        <PillButton label="Invite" tone="accent" icon="person-add-outline" loading={busy} onPress={invite} />
      </Card>

      <SectionHeader title="Memberships" />
      {memberships.items.length === 0 && <EmptyState icon="people-outline" title="No memberships" />}
      {memberships.items.map((m) => {
        const isPatientPolicy = m.accessPolicy?.reference?.includes(patientPolicyId ?? '__none__');
        const isPractitionerPolicy = m.accessPolicy?.reference?.includes(practitionerPolicyId ?? '__none__');
        return (
          <Card key={m.id} style={{ gap: Tk.s8 }}>
            <View style={styles.row}>
              <MembershipProfile reference={m.profile?.reference} fallback={m.user?.reference ?? '—'} />
              <StatusPill label={m.admin ? 'admin' : m.active === false ? 'deactivated' : isPatientPolicy ? 'patient' : isPractitionerPolicy ? 'practitioner' : 'member'} tone={m.admin ? 'accent' : m.active === false ? 'critical' : 'neutral'} />
            </View>
            <Row label="Profile" value={m.profile?.reference ?? '—'} />
            <Row label="Policy" value={m.accessPolicy?.reference?.split('/').pop() ?? 'default'} />
            <View style={styles.row}>
              {!m.admin && (
                <PillButton label="As patient" tone="light" onPress={() => setPolicy(m, patientPolicyId)} />
              )}
              {!m.admin && (
                <PillButton label="As practitioner" tone="light" onPress={() => setPolicy(m, practitionerPolicyId)} />
              )}
              <PillButton label={m.active === false ? 'Activate' : 'Deactivate'} tone="light" onPress={() => setActive(m, m.active === false)} />
            </View>
          </Card>
        );
      })}
    </View>
  );
}

function MembershipProfile({ reference, fallback }: { reference?: string; fallback: string }) {
  const type = reference?.split('/')[0] as 'Patient' | 'Practitioner' | undefined;
  const id = reference?.split('/')[1];
  const patient = useFhirList('Patient', type === 'Patient' && id ? { _id: id } : { _id: 'none' });
  const practitioner = useFhirList('Practitioner', type === 'Practitioner' && id ? { _id: id } : { _id: 'none' });
  const name = patient.items[0]?.name ?? practitioner.items[0]?.name;
  return (
    <Text style={[TkText.bodyMedium, { flex: 1 }]} numberOfLines={1}>
      {name ? formatName(name) : fallback}
    </Text>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Tk.s12 },
});
