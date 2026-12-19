import { normalizeErrorString } from '@medplum/core';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { platformUrl } from '@/fhir/platform';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader } from '@/ui/form';
import { Card, ErrorState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

type Report = {
  generatedAt?: string;
  guide?: string;
  version?: string;
  canonical?: string;
  package?: string;
  validation?: string;
  actorClaims?: string[];
  artifacts?: Record<string, number>;
  seedCheck?: { checked: number; profiled: number; errors: number };
  notes?: string[];
};

/** Ops NP Core IG v1.0.0 conformance dashboard. */
export default function ConformanceScreen() {
  const [report, setReport] = useState<Report>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  const load = async () => {
    try {
      const res = await fetch(platformUrl('/api/conformance'));
      if (!res.ok) throw new Error(`Conformance report unavailable (${res.status})`);
      setReport((await res.json()) as Report);
      setError(undefined);
    } catch (e) {
      setError(normalizeErrorString(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetch(platformUrl('/api/conformance'))
      .then(async (res) => {
        if (!res.ok) throw new Error(`Conformance report unavailable (${res.status})`);
        return (await res.json()) as Report;
      })
      .then((data) => {
        if (!cancelled) setReport(data);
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
  }, []);

  return (
    <Screen>
      <PageHeader title="NP Core conformance" resource="NP Core IG v1.0.0" back />
      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : report ? (
        <>
          <Card style={{ gap: Tk.s8 }}>
            <View style={{ alignSelf: 'flex-start' }}>
              <StatusPill label="Validating live" tone="success" />
            </View>
            <Text style={TkText.title}>{report.guide ?? 'Nepal Core FHIR IG'}</Text>
            <Text style={TkText.meta}>{[report.version, report.package, report.canonical].filter(Boolean).join(' · ')}</Text>
            {report.generatedAt && <Text style={TkText.meta}>Generated {new Date(report.generatedAt).toLocaleString()}</Text>}
            <Text style={TkText.meta}>{report.validation}</Text>
          </Card>
          <SectionHeader title="Imported artifacts" />
          <Card style={{ gap: Tk.s4 }}>
            {Object.entries(report.artifacts ?? {}).map(([name, count]) => (
              <Text key={name} style={TkText.body}>
                {name}: {count}
              </Text>
            ))}
          </Card>
          <SectionHeader title="Seed validation" />
          <Card style={{ gap: Tk.s8 }}>
            <Text style={TkText.body}>Resources checked: {report.seedCheck?.checked ?? 0}</Text>
            <Text style={TkText.body}>Profile claims: {report.seedCheck?.profiled ?? 0}</Text>
            <Text style={TkText.body}>Errors: {report.seedCheck?.errors ?? 0}</Text>
          </Card>
          <SectionHeader title="Actor claims" />
          <Card style={{ gap: Tk.s4 }}>
            {(report.actorClaims ?? []).map((a) => (
              <Text key={a} style={TkText.body}>
                {a}
              </Text>
            ))}
          </Card>
          <SectionHeader title="Notes" />
          <Card style={{ gap: Tk.s4 }}>
            {(report.notes ?? []).map((n) => (
              <Text key={n} style={TkText.meta}>
                {n}
              </Text>
            ))}
            <PillButton label="Refresh" tone="light" onPress={load} />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
