import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { lightColors } from '@/ui/v2/theme';
import { AppText } from '@/ui/v2/primitives';
import { EmrFlow } from './EmrFlow';
import { OpsFlow } from './OpsFlow';
import { PhrFlow } from './PhrFlow';
import { FIXTURE_MARKER } from './fixtures';
import { readLocale, readUrlParams, updateUrlParams, usePopState, type RefLocale } from './url-state';

type Surface = 'phr' | 'emr' | 'ops';
const DEFAULT_SCREEN: Record<Surface, string> = { phr: 'home', emr: 'queue', ops: 'list' };

function parseSurface(value: string | null): Surface {
  return value === 'emr' || value === 'ops' ? value : 'phr';
}

export function ReferenceFlows() {
  const [surface, setSurface] = useState<Surface>(() => parseSurface(readUrlParams().get('surface')));
  const [locale, setLocale] = useState<RefLocale>(() => readLocale());

  usePopState((params) => {
    setSurface(parseSurface(params.get('surface')));
    setLocale(params.get('locale') === 'ne' ? 'ne' : 'en');
  });

  const switchSurface = (next: Surface) => {
    updateUrlParams({ surface: next, screen: DEFAULT_SCREEN[next] });
    setSurface(next);
  };

  const toggleLocale = () => {
    const next: RefLocale = locale === 'en' ? 'ne' : 'en';
    updateUrlParams({ locale: next }, { replace: true });
    setLocale(next);
  };

  return (
    <View style={{ flex: 1, backgroundColor: lightColors.bgCanvas }} testID="reference-shell">
      <View
        style={{
          backgroundColor: lightColors.bgInverse,
          paddingHorizontal: 16,
          paddingVertical: 8,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
        }}>
        <AppText variant="caption" color={lightColors.bgSurface} style={{ fontWeight: '700' }}>
          REFERENCE FLOW · SYNTHETIC DATA · NOT PRODUCTION
        </AppText>
        <AppText variant="caption" color={lightColors.borderStrong} testID="cc-fixture-marker">
          {FIXTURE_MARKER}
        </AppText>
        <View style={{ flex: 1 }} />
        <Pressable
          testID="locale-toggle"
          accessibilityRole="button"
          accessibilityLabel="Toggle English and Nepali"
          onPress={toggleLocale}
          style={{ borderWidth: 1, borderColor: lightColors.textTertiary, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5 }}>
          <AppText variant="caption" color={lightColors.bgSurface} style={{ fontWeight: '600' }}>
            {locale === 'en' ? 'EN / नेपाली' : 'नेपाली / EN'}
          </AppText>
        </Pressable>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          {(['phr', 'emr', 'ops'] as Surface[]).map((item) => (
            <SurfaceSwitch key={item} label={item.toUpperCase()} active={surface === item} onPress={() => switchSurface(item)} testID={`surface-${item}`} />
          ))}
        </View>
      </View>
      <View style={{ flex: 1 }} testID={`surface-content-${surface}`}>
        {surface === 'phr' ? <PhrFlow locale={locale} /> : surface === 'emr' ? <EmrFlow locale={locale} /> : <OpsFlow locale={locale} />}
      </View>
    </View>
  );
}

function SurfaceSwitch({ label, active, onPress, testID }: { label: string; active: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${label} reference flow`}
      onPress={onPress}
      style={{
        backgroundColor: active ? lightColors.primaryBg : 'transparent',
        borderColor: active ? lightColors.primaryBg : lightColors.textTertiary,
        borderWidth: 1,
        borderRadius: 6,
        paddingHorizontal: 10,
        paddingVertical: 5,
      }}>
      <AppText variant="caption" color={lightColors.bgSurface} style={{ fontWeight: '600' }}>
        {label}
      </AppText>
    </Pressable>
  );
}


