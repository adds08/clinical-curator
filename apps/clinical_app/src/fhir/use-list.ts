import { normalizeErrorString } from '@medplum/core';
import type { ExtractResource, ResourceType } from '@medplum/fhirtypes';
import { useMedplum, useSubscription } from '@medplum/react-hooks';
import { useCallback, useEffect, useState } from 'react';

type Query = Record<string, string | number | boolean | undefined>;

/** Medplum returns 20 results by default (max 1000); lists ask for a full page. */
export const PAGE_SIZE = 200;

export type ListState<T> = {
  items: T[];
  loading: boolean;
  error?: string;
  reload: () => void;
};

/**
 * One FHIR search with loading / error / reload. The AccessPolicy of the signed-in
 * user scopes the results. `live` is an optional subscription criteria (e.g.
 * 'Communication'); any event on it reloads the list.
 */
export function useFhirList<RT extends ResourceType>(
  type: RT,
  query: Query = {},
  live?: string,
): ListState<ExtractResource<RT>> {
  const medplum = useMedplum();
  const [items, setItems] = useState<ExtractResource<RT>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const queryKey = JSON.stringify(query);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const found = await medplum.searchResources(type, { _count: PAGE_SIZE, ...(JSON.parse(queryKey) as Query) });
        if (cancelled) return;
        setItems(found as unknown as ExtractResource<RT>[]);
        setError(undefined);
      } catch (e) {
        if (!cancelled) setError(normalizeErrorString(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [medplum, type, queryKey, version]);

  useSubscription(live, reload);

  return { items, loading, error, reload };
}
