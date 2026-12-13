import { router } from 'expo-router';

/**
 * Navigate to an app path. Expo Router's typed-routes file is regenerated only
 * by the dev server / export, so freshly added routes are cast here instead of
 * breaking `tsc` until the next regeneration.
 */
export function go(path: string): void {
  router.push(path as never);
}
