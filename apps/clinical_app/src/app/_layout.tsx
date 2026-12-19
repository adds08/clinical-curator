import '../global.css';

import {
  Outfit_300Light,
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  useFonts,
} from '@expo-google-fonts/outfit';
import type { MedplumClient } from '@medplum/core';
import { MedplumProvider } from '@medplum/react-hooks';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';

import { AuthProvider, useAuth } from '@/auth/auth-context';
import { resolveClientId } from '@/config';
import { createMedplumClient } from '@/fhir/client';
import { Tk } from '@/theme/tokens';
import { ConfigError } from '@/ui/config-error';
import { AppErrorBoundary } from '@/ui/error-boundary';

SplashScreen.preventAutoHideAsync();

/** SDK 58: every screen under this layout inherits this boundary. */
export const unstable_settings = {
  screenErrorBoundary: AppErrorBoundary,
};

const CONFIG_ERROR =
  'No ClientApplication id was found. Start the stack with docker compose, then either set EXPO_PUBLIC_CLIENT_ID in apps/clinical_app/.env (printed by the setup job) or open the app through the docker web container.';

/** D03 reference flows are mounted only in the explicit fixture build. */
const REFERENCE_FLOWS_ENABLED = process.env.EXPO_PUBLIC_REFERENCE_FLOWS === '1';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Outfit_300Light,
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
  });
  const [medplum, setMedplum] = useState<MedplumClient | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);

  useEffect(() => {
    if (fontError) console.warn('[fonts] Outfit failed to load', fontError);
  }, [fontError]);

  useEffect(() => {
    if (REFERENCE_FLOWS_ENABLED) {
      void SplashScreen.hideAsync();
      return;
    }
    let cancelled = false;
    (async () => {
      const clientId = await resolveClientId();
      if (cancelled) return;
      if (!clientId) {
        setConfigError(CONFIG_ERROR);
        return;
      }
      setMedplum(createMedplumClient(clientId));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (configError) SplashScreen.hideAsync();
  }, [configError]);

  if (REFERENCE_FLOWS_ENABLED) {
    return (
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Tk.canvas } }}>
        <Stack.Screen name="reference" />
      </Stack>
    );
  }

  if (!fontsLoaded && !fontError) return null;
  if (configError) return <ConfigError message={configError} />;
  if (!medplum) return null;

  return (
    <MedplumProvider medplum={medplum}>
      <AuthProvider>
        <StatusBar style="dark" />
        <RootStack />
      </AuthProvider>
    </MedplumProvider>
  );
}

function RootStack() {
  const { user, restoring } = useAuth();

  useEffect(() => {
    if (!restoring) SplashScreen.hideAsync();
  }, [restoring]);

  if (restoring) return null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Tk.canvas } }}>
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
      </Stack.Protected>
    </Stack>
  );
}