import type { ComponentType } from 'react';
import { View } from 'react-native';

import * as ReferenceRuntime from '@/reference/ReferenceFlows';
import { lightColors } from '@/ui/v2/theme';
import { AppText } from '@/ui/v2/primitives';

/**
 * Reference flow route. In production builds metro.config.js resolves
 * `@/reference/ReferenceFlows` to an empty module, so no fixture code or data
 * enters the bundle; the route only renders this explanatory fallback.
 */
export default function ReferenceRoute() {
  const Impl = (ReferenceRuntime as { ReferenceFlows?: ComponentType }).ReferenceFlows;
  if (!Impl) {
    return (
      <View style={{ flex: 1, padding: 24, backgroundColor: lightColors.bgCanvas, justifyContent: 'center' }}>
        <AppText variant="h2">Reference flows are not included in production builds.</AppText>
        <AppText variant="body" color={lightColors.textSecondary} style={{ marginTop: 8 }}>
          Set EXPO_PUBLIC_REFERENCE_FLOWS=1 for the fixture build to mount synthetic reference flows.
        </AppText>
      </View>
    );
  }
  return <Impl />;
}
