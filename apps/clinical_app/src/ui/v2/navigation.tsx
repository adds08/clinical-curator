import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { labels, type Locale } from '@/i18n/labels.generated';
import { primaryNavigation, type DestinationId, type ProductRole } from '@/navigation/destinations';
import { lightColors, lightNav, darkNav, px, radius, spacing } from './theme';
import { AppText, useFocusRing } from './primitives';

export function PhrTabBar({
  activeId,
  onNavigate,
  testIDPrefix = 'phr-nav',
  locale = 'en',
}: {
  activeId: DestinationId;
  onNavigate: (id: DestinationId) => void;
  testIDPrefix?: string;
  locale?: Locale;
}) {
  const items = primaryNavigation('patient');
  const t = labels[locale];
  return (
    <View accessibilityRole="tablist" style={[styles.phrBar, { backgroundColor: lightNav.navSurface, borderTopColor: lightNav.navBorder }]}>
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <Pressable
            key={item.id}
            testID={`${testIDPrefix}-${item.id.split('.')[1]}`}
            accessibilityRole="tab"
            accessibilityLabel={t[item.labelKey]}
            accessibilityState={{ selected: active }}
            onPress={() => onNavigate(item.id)}
            style={[styles.phrItem, active && { backgroundColor: lightNav.navActiveBg }]}>
            <Ionicons
              name={active ? item.icon.replace('-outline', '') as never : item.icon}
              size={20}
              color={active ? lightNav.navActiveText : lightNav.navMuted}
            />
            <AppText
              ne={locale === 'ne'}
              variant="caption"
              color={active ? lightNav.navActiveText : lightNav.navMuted}
              style={{ fontWeight: active ? '600' : '500' }}>
              {t[item.labelKey]}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function railColors(surface: 'emr' | 'ops') {
  return surface === 'ops' ? darkNav : lightNav;
}

export function StaffRail({
  role,
  activeId,
  onNavigate,
  surface = 'emr',
  testIDPrefix = 'staff-nav',
  narrow,
  locale = 'en',
}: {
  role: ProductRole;
  activeId: DestinationId;
  onNavigate: (id: DestinationId) => void;
  surface?: 'emr' | 'ops';
  testIDPrefix?: string;
  narrow?: boolean;
  locale?: Locale;
}) {
  const items = primaryNavigation(role);
  const palette = railColors(surface);
  const dark = surface === 'ops';
  const t = labels[locale];
  return (
    <ScrollView
      accessibilityRole="tablist"
      accessibilityLabel={surface === 'ops' ? 'Ops navigation' : 'EMR navigation'}
      horizontal={narrow}
      showsHorizontalScrollIndicator={false}
      style={[
        narrow ? styles.railNarrow : styles.rail,
        { backgroundColor: palette.navSurface, borderRightColor: palette.navBorder, borderBottomColor: palette.navBorder },
      ]}
      contentContainerStyle={narrow ? { flexDirection: 'row', gap: 4, padding: 8 } : { gap: 2, paddingVertical: 12 }}>
      {!narrow && (
        <View style={{ paddingHorizontal: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: palette.navBorder, marginBottom: 8 }}>
          <AppText variant="label" color={palette.navMuted} style={{ letterSpacing: 0.6 }}>
            {surface === 'ops' ? 'OPS WORKSPACE' : 'CLINICAL WORKSPACE'}
          </AppText>
          <AppText variant="small" color={palette.navText} style={{ marginTop: 2 }}>
            {role.replace(/_/g, ' ')}
          </AppText>
        </View>
      )}
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <RailItem
            key={item.id}
            testID={`${testIDPrefix}-${item.id.replace(/\./g, '-')}`}
            label={t[item.labelKey]}
            locale={locale}
            icon={item.icon}
            active={active}
            dark={dark}
            palette={palette}
            narrow={narrow}
            onPress={() => onNavigate(item.id)}
          />
        );
      })}
    </ScrollView>
  );
}

function RailItem({
  label,
  locale,
  icon,
  active,
  dark,
  palette,
  narrow,
  onPress,
  testID,
}: {
  label: string;
  locale?: Locale;
  icon: ComponentProps<typeof Ionicons>['name'];
  active: boolean;
  dark: boolean;
  palette: typeof lightNav | typeof darkNav;
  narrow?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const { focusProps, focusStyle } = useFocusRing();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      {...focusProps}
      style={[
        narrow ? styles.railItemNarrow : styles.railItem,
        active && {
          backgroundColor: palette.navActiveBg,
          borderLeftColor: palette.navActiveBorder,
          borderLeftWidth: narrow ? 0 : 3,
          borderBottomWidth: narrow ? 2 : 0,
          borderBottomColor: palette.navActiveBorder,
        },
        focusStyle,
      ]}>
      <Ionicons name={icon} size={18} color={active ? palette.navActiveText : palette.navMuted} />
      <AppText ne={locale === 'ne'} variant="small" color={active ? palette.navActiveText : palette.navText} style={{ fontWeight: active ? '600' : '400' }}>
        {label}
      </AppText>
      {!dark && active ? <View style={[styles.activeDot, { backgroundColor: palette.navActiveBorder }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  phrBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 6,
    paddingBottom: 8,
    paddingHorizontal: 4,
    gap: 2,
  },
  phrItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: 6,
    borderRadius: px(radius.md),
    minHeight: 48,
    justifyContent: 'center',
  },
  rail: {
    width: 216,
    maxWidth: 216,
    flexBasis: 216,
    flexGrow: 0,
    flexShrink: 0,
    borderRightWidth: 1,
  },
  railNarrow: {
    width: '100%',
    maxWidth: '100%',
    flexBasis: 'auto',
    flexGrow: 0,
    flexShrink: 0,
    borderBottomWidth: 1,
  },
  railItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginHorizontal: 6,
    borderRadius: px(radius.md),
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  railItemNarrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: px(radius.md),
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeDot: { width: 6, height: 6, borderRadius: 3, marginLeft: 'auto' },
});

void lightColors;
void px;
void spacing;
