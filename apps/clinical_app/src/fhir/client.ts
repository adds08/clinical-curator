import { MedplumClient } from '@medplum/core';
import {
  ExpoClientStorage,
  initWebSocketManager,
  polyfillMedplumWebAPIs,
} from '@medplum/expo-polyfills';

import { Config } from '@/config';

let polyfilled = false;

/**
 * Creates the app-wide Medplum client (call once, from the root layout).
 * ExpoClientStorage keeps the session in SecureStore (native) or localStorage
 * (web); initWebSocketManager enables FHIR subscriptions over the server's
 * websocket endpoint.
 */
export function createMedplumClient(clientId: string): MedplumClient {
  if (!polyfilled) {
    polyfilled = true;
    // location: false — the fake window.location polyfill conflicts with
    // Expo Router's web routing (see @medplum/expo-polyfills README).
    polyfillMedplumWebAPIs({ location: false });
  }
  const client = new MedplumClient({
    baseUrl: Config.medplumUrl,
    ...(clientId ? { clientId } : {}),
    storage: new ExpoClientStorage(),
  });
  initWebSocketManager(client);
  return client;
}