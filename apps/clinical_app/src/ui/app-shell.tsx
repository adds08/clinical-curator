import Ionicons from '@expo/vector-icons/Ionicons';
import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_SURFACE } from '@/app-surface';
import { useAuth, type UserRole } from '@/auth/auth-context';
import { useNotifications } from '@/fhir/alerts';
import { shadow, Tk, TkText } from '@/theme/tokens';
import { useLayout } from '@/theme/use-layout';

import { Avatar, IconCircle, type IconName } from './kit';
import { go } from './nav';

type NavItem = { name: string; href: string; label: string; icon: IconName };

/** PHR navigation (patient/caregiver app surface). */
const patientNav: NavItem[] = [
  { name: 'index', href: '/', label: 'Home', icon: 'home-outline' },
  { name: 'appointments', href: '/appointments', label: 'Appointments', icon: 'calendar-outline' },
  { name: 'records', href: '/records', label: 'Records', icon: 'folder-open-outline' },
  { name: 'services', href: '/services', label: 'Services', icon: 'apps-outline' },
  { name: 'more', href: '/more', label: 'More', icon: 'ellipsis-horizontal-circle-outline' },
];

/** EMR / Practitioner navigation (clinical workspace). */
const practitionerNav: NavItem[] = [
  { name: 'index', href: '/', label: 'Overview', icon: 'grid-outline' },
  { name: 'queue', href: '/queue', label: 'Queue', icon: 'list-outline' },
  { name: 'patients', href: '/patients', label: 'Patients', icon: 'people-outline' },
  { name: 'results', href: '/results', label: 'Results', icon: 'flask-outline' },
  { name: 'more', href: '/more', label: 'More', icon: 'ellipsis-horizontal-circle-outline' },
];

/** Ops console navigation (tenant/facility operations). */
const adminNav: NavItem[] = [
  { name: 'index', href: '/', label: 'Overview', icon: 'grid-outline' },
  { name: 'verification', href: '/admin/verification', label: 'Verification', icon: 'shield-checkmark-outline' },
  { name: 'facilities', href: '/admin/facilities', label: 'Facilities', icon: 'business-outline' },
  { name: 'users', href: '/admin/users', label: 'Users', icon: 'people-outline' },
  { name: 'more', href: '/more', label: 'More', icon: 'ellipsis-horizontal-circle-outline' },
];

const APP_BRAND: Record<UserRole, { name: string; surface: string }> = {
  patient: { name: 'Clinical Curator', surface: 'PHR' },
  practitioner: { name: 'Clinical Curator', surface: 'EMR' },
  admin: { name: 'Clinical Curator', surface: 'Ops' },
};

/** Personal practitioner workspace when built as the standalone Practitioner app. */
const practitionerPersonalNav: NavItem[] = [
  { name: 'index', href: '/', label: 'Overview', icon: 'grid-outline' },
  { name: 'schedule', href: '/schedule', label: 'Schedule', icon: 'calendar-outline' },
  { name: 'patients', href: '/patients', label: 'Patients', icon: 'people-outline' },
  { name: 'verify', href: '/verify', label: 'Credentials', icon: 'shield-checkmark-outline' },
  { name: 'more', href: '/more', label: 'More', icon: 'ellipsis-horizontal-circle-outline' },
];

function navForRole(role: UserRole | undefined): NavItem[] {
  if (role === 'patient') return patientNav;
  if (role === 'admin') return adminNav;
  if (role === 'practitioner' && APP_SURFACE === 'practitioner') return practitionerPersonalNav;
  return practitionerNav;
}

const ROLE_LABEL: Record<UserRole, string> = {
  patient: 'Patient · Profile',
  practitioner: 'Practitioner',
  admin: 'Administrator',
};

/**
 * One shell for every platform. ≥768px: logo · centred pill nav · actions.
 * <768px (phones, native and mobile web): compact top bar + bottom tab bar.
 */
export function AppShell() {
  const { compact } = useLayout();
  const { user } = useAuth();
  const nav = navForRole(user?.role);
  const brand = APP_BRAND[user?.role ?? 'patient'];
  const insets = useSafeAreaInsets();
  // SDK 58: web uses CSS env() for safe areas; native uses safe-area-context.
  const top = Platform.OS === 'web' ? 0 : insets.top;
  const bottom = Platform.OS === 'web' ? 0 : insets.bottom;

  const triggers = (variant: 'pill' | 'bottom') =>
    nav.map((item) => (
      <TabTrigger key={item.name} name={item.name} href={item.href as never} asChild>
        {variant === 'pill' ? <PillTab item={item} /> : <BottomTab item={item} />}
      </TabTrigger>
    ));

  if (compact) {
    return (
      <Tabs style={styles.root}>
        <View style={[styles.topBar, { paddingTop: top + Tk.s12 }]}>
          <Logo surface={brand.surface} />
          <Actions compact />
        </View>
        <TabSlot style={styles.flex} />
        {/* No asChild here: expo-router's Slot rejects style arrays on its child. */}
        <TabList style={StyleSheet.flatten([styles.bottomBar, { paddingBottom: bottom + Tk.s8 }])}>
          {triggers('bottom')}
        </TabList>
      </Tabs>
    );
  }

  return (
    <Tabs style={styles.root}>
      {/* Logo + actions row; the pill nav is overlaid centred on it. */}
      <View style={styles.header}>
        <View style={styles.headerInner}>
          <Logo surface={brand.surface} />
          <Actions />
        </View>
      </View>
      {/* TabList must be a direct child of Tabs (no asChild: Slot rejects style arrays). */}
      <TabList style={styles.pillNav}>{triggers('pill')}</TabList>
      <TabSlot style={styles.flex} />
    </Tabs>
  );
}

type TabProps = Omit<TabTriggerSlotProps, 'ref'> & { item: NavItem };

function PillTab({ item, isFocused, ...props }: TabProps) {
  return (
    <Pressable {...props} accessibilityRole="tab" style={StyleSheet.flatten([styles.pill, isFocused && styles.pillActive])}>
      <Text style={[TkText.bodyMedium, { color: isFocused ? Tk.onDark : Tk.ink2 }]}>{item.label}</Text>
    </Pressable>
  );
}

function BottomTab({ item, isFocused, ...props }: TabProps) {
  return (
    <Pressable {...props} accessibilityRole="tab" accessibilityLabel={item.label} style={styles.bottomTab}>
      <View style={[styles.bottomIcon, isFocused && styles.pillActive]}>
        <Ionicons name={item.icon} size={20} color={isFocused ? Tk.onDark : Tk.ink2} />
      </View>
      <Text numberOfLines={1} style={[TkText.label, { color: isFocused ? Tk.ink : Tk.ink2 }]}>
        {item.label}
      </Text>
    </Pressable>
  );
}

function Logo({ surface }: { surface: string }) {
  return (
    <View style={styles.logoRow}>
      <View style={styles.logo}>
        <Ionicons name="pulse" size={16} color={Tk.onAccent} />
      </View>
      <Text style={TkText.subtitle}>Clinical Curator</Text>
      <View style={styles.surfaceBadge}>
        <Text style={[TkText.meta, { color: Tk.accent }]}>{surface}</Text>
      </View>
    </View>
  );
}

function Actions({ compact }: { compact?: boolean }) {
  const { user } = useAuth();
  const { unread } = useNotifications();
  const name = user?.displayName ?? 'Guest';
  const role = user?.role ?? 'patient';
  const roleLabel = ROLE_LABEL[role];
  return (
    <View style={styles.actions}>
      {/* The Alerts inbox is patient-facing (Communication to the Patient). */}
      {role === 'patient' && (
        <IconCircle icon="notifications-outline" label="Alerts" badge={unread > 0} onPress={() => go('/alerts')} />
      )}
      <Pressable
        accessibilityLabel="Profile"
        onPress={() => go('/profile')}
        style={({ pressed }) => [styles.avatarChip, pressed && { opacity: 0.7 }]}>
        <Avatar name={name} size={32} />
        {!compact && (
          <View>
            <Text style={TkText.bodyMedium}>{name}</Text>
            <Text style={TkText.meta}>{roleLabel}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Tk.canvas },
  flex: { flex: 1 },
  header: { paddingHorizontal: Tk.s32, paddingTop: Tk.s16, paddingBottom: Tk.s8, alignItems: 'center' },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: Tk.maxContent,
    minHeight: 48,
  },
  pillNav: {
    position: 'absolute',
    top: Tk.s16,
    alignSelf: 'center',
    flexDirection: 'row',
    backgroundColor: Tk.card,
    borderRadius: Tk.rPill,
    padding: Tk.s4,
    ...shadow,
  },
  pill: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: Tk.rPill },
  pillActive: { backgroundColor: Tk.ink },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Tk.s16,
    paddingBottom: Tk.s8,
  },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: Tk.card,
    paddingTop: Tk.s8,
    paddingHorizontal: Tk.s4,
    borderTopLeftRadius: Tk.r24,
    borderTopRightRadius: Tk.r24,
    ...shadow,
  },
  bottomTab: { flex: 1, alignItems: 'center', gap: Tk.s4, minHeight: 48 },
  bottomIcon: { paddingHorizontal: Tk.s16, paddingVertical: 6, borderRadius: Tk.rPill },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: Tk.s8 },
  surfaceBadge: {
    paddingHorizontal: Tk.s8,
    paddingVertical: 2,
    borderRadius: Tk.rPill,
    backgroundColor: Tk.accentTint,
  },
  logo: {
    width: 28,
    height: 28,
    borderRadius: Tk.r10,
    backgroundColor: Tk.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: Tk.s8 },
  avatarChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Tk.s8,
    backgroundColor: Tk.card,
    borderRadius: Tk.rPill,
    padding: Tk.s4,
    paddingRight: Tk.s12,
  },
});
