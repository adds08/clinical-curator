// Deterministic page state inventory for D04 visual review and accessibility checks.
// Every state is reachable by direct link (surface + screen + entity params) so
// originals, changed images and diffs can be traced by route, viewport and locale.
export const VIEWPORTS = {
  desktop: { width: 1440, height: 1000 },
  narrow: { width: 390, height: 844 },
};

export const FIXED_TIME = '2026-05-12T09:41:00+05:45';

const q = (params) => `/reference?${new URLSearchParams(params).toString()}`;

export const STATES = [
  { id: 'phr-home', surface: 'phr', locale: 'en', viewport: 'desktop', route: q({ surface: 'phr', screen: 'home', locale: 'en' }), waitFor: 'phr-home' },
  { id: 'phr-home-narrow', surface: 'phr', locale: 'en', viewport: 'narrow', route: q({ surface: 'phr', screen: 'home', locale: 'en' }), waitFor: 'phr-home' },
  { id: 'phr-home-ne', surface: 'phr', locale: 'ne', viewport: 'desktop', route: q({ surface: 'phr', screen: 'home', locale: 'ne' }), waitFor: 'phr-home' },
  { id: 'phr-book', surface: 'phr', locale: 'en', viewport: 'desktop', route: q({ surface: 'phr', screen: 'book', slot: 'slot-0', service: 'General medicine', locale: 'en' }), waitFor: 'phr-book-screen' },
  { id: 'phr-book-narrow', surface: 'phr', locale: 'en', viewport: 'narrow', route: q({ surface: 'phr', screen: 'book', slot: 'slot-0', service: 'General medicine', locale: 'en' }), waitFor: 'phr-book-screen' },
  { id: 'phr-book-error', surface: 'phr', locale: 'en', viewport: 'desktop', route: q({ surface: 'phr', screen: 'book', slot: 'slot-0', service: 'General medicine', locale: 'en' }), waitFor: 'phr-book-screen', actions: [{ click: 'phr-simulate-failure' }, { click: 'phr-book-confirm' }], afterWaitFor: 'phr-book-error' },
  { id: 'phr-receipt', surface: 'phr', locale: 'en', viewport: 'desktop', route: q({ surface: 'phr', screen: 'receipt', slot: 'slot-0', service: 'General medicine', locale: 'en' }), waitFor: 'phr-receipt' },
  { id: 'phr-emergency', surface: 'phr', locale: 'en', viewport: 'desktop', route: q({ surface: 'phr', screen: 'emergency', locale: 'en' }), waitFor: 'phr-emergency-screen' },

  { id: 'emr-queue', surface: 'emr', locale: 'en', viewport: 'desktop', route: q({ surface: 'emr', screen: 'queue', locale: 'en' }), waitFor: 'emr-queue-screen' },
  { id: 'emr-queue-narrow', surface: 'emr', locale: 'en', viewport: 'narrow', route: q({ surface: 'emr', screen: 'queue', locale: 'en' }), waitFor: 'emr-queue-screen' },
  { id: 'emr-queue-ne', surface: 'emr', locale: 'ne', viewport: 'desktop', route: q({ surface: 'emr', screen: 'queue', locale: 'ne' }), waitFor: 'emr-queue-screen' },
  { id: 'emr-queue-error', surface: 'emr', locale: 'en', viewport: 'desktop', route: q({ surface: 'emr', screen: 'queue', locale: 'en' }), waitFor: 'emr-queue-screen', actions: [{ click: 'emr-simulate-load-failure' }], afterWaitFor: 'emr-queue-error' },
  { id: 'emr-chart', surface: 'emr', locale: 'en', viewport: 'desktop', route: q({ surface: 'emr', screen: 'chart', patient: 'maya', tab: 'summary', locale: 'en' }), waitFor: 'emr-chart-screen' },
  { id: 'emr-chart-narrow', surface: 'emr', locale: 'en', viewport: 'narrow', route: q({ surface: 'emr', screen: 'chart', patient: 'maya', tab: 'summary', locale: 'en' }), waitFor: 'emr-chart-screen' },
  { id: 'emr-results', surface: 'emr', locale: 'en', viewport: 'desktop', route: q({ surface: 'emr', screen: 'chart', patient: 'maya', tab: 'results', locale: 'en' }), waitFor: 'emr-results-tab' },
  { id: 'emr-result-review', surface: 'emr', locale: 'en', viewport: 'desktop', route: q({ surface: 'emr', screen: 'result', patient: 'maya', locale: 'en' }), waitFor: 'emr-result-review' },
  { id: 'emr-result-released', surface: 'emr', locale: 'en', viewport: 'desktop', route: q({ surface: 'emr', screen: 'result', patient: 'maya', locale: 'en' }), waitFor: 'emr-result-review', actions: [{ click: 'emr-result-ack' }, { click: 'emr-result-release' }], afterWaitFor: 'emr-result-released' },

  { id: 'ops-list', surface: 'ops', locale: 'en', viewport: 'desktop', route: q({ surface: 'ops', screen: 'list', locale: 'en' }), waitFor: 'ops-verification-list' },
  { id: 'ops-list-narrow', surface: 'ops', locale: 'en', viewport: 'narrow', route: q({ surface: 'ops', screen: 'list', locale: 'en' }), waitFor: 'ops-verification-list' },
  { id: 'ops-list-ne', surface: 'ops', locale: 'ne', viewport: 'desktop', route: q({ surface: 'ops', screen: 'list', locale: 'ne' }), waitFor: 'ops-verification-list' },
  { id: 'ops-list-error', surface: 'ops', locale: 'en', viewport: 'desktop', route: q({ surface: 'ops', screen: 'list', locale: 'en' }), waitFor: 'ops-verification-list', actions: [{ click: 'ops-simulate-load-failure' }], afterWaitFor: 'ops-list-error' },
  { id: 'ops-evidence', surface: 'ops', locale: 'en', viewport: 'desktop', route: q({ surface: 'ops', screen: 'evidence', request: 'v-1', locale: 'en' }), waitFor: 'ops-evidence' },
  { id: 'ops-decision', surface: 'ops', locale: 'en', viewport: 'desktop', route: q({ surface: 'ops', screen: 'decision', request: 'v-1', intent: 'changes', locale: 'en' }), waitFor: 'ops-decision' },
  { id: 'ops-decision-done', surface: 'ops', locale: 'en', viewport: 'desktop', route: q({ surface: 'ops', screen: 'done', request: 'v-1', intent: 'changes', locale: 'en' }), waitFor: 'ops-decision-done' },
];

export function inventory() {
  return {
    schemaVersion: 1,
    kind: 'page-state-inventory',
    generatedAt: new Date().toISOString(),
    fixedTime: FIXED_TIME,
    viewports: VIEWPORTS,
    states: STATES.map((state) => ({
      id: state.id,
      surface: state.surface,
      locale: state.locale,
      viewport: state.viewport,
      width: VIEWPORTS[state.viewport].width,
      height: VIEWPORTS[state.viewport].height,
      route: state.route,
      waitFor: state.waitFor,
      actions: state.actions ?? [],
      afterWaitFor: state.afterWaitFor ?? null,
    })),
  };
}
