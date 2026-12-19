import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth, type UserRole } from '@/auth/auth-context';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader } from '@/ui/form';
import { Card, Screen, SectionHeader, type IconName } from '@/ui/kit';

type AppLink = { label: string; href: string; icon: IconName; description: string; roles: UserRole[] };

const LINKS: AppLink[] = [
  { label: 'Front desk queue', href: '/queue', icon: 'list-outline', description: 'Check-in, arrivals, start encounters', roles: ['practitioner', 'admin'] },
  { label: 'Ward & ADT', href: '/ward', icon: 'bed-outline', description: 'Admit, transfer, discharge', roles: ['practitioner', 'admin'] },
  { label: 'Results inbox', href: '/results', icon: 'flask-outline', description: 'Review and release diagnostic reports', roles: ['practitioner', 'admin'] },
  { label: 'Emergency dispatch', href: '/dispatch', icon: 'car-outline', description: 'Ambulance request board', roles: ['practitioner', 'admin'] },
  { label: 'Pharmacy & MAR', href: '/pharmacy', icon: 'medkit-outline', description: 'Dispense & medication administration', roles: ['practitioner', 'admin'] },
  { label: 'Billing & insurance', href: '/billing', icon: 'receipt-outline', description: 'Coverage, claims & payments', roles: ['practitioner', 'admin'] },
  { label: 'New order', href: '/orders/new', icon: 'document-text-outline', description: 'Lab, imaging, prescription', roles: ['practitioner', 'admin'] },
  { label: 'Start encounter', href: '/encounters/new', icon: 'mic-outline', description: 'Live encounter & signed note', roles: ['practitioner', 'admin'] },
  { label: 'NCD program', href: '/ncd', icon: 'pulse-outline', description: 'Chronic care register', roles: ['practitioner', 'admin'] },
  { label: 'Telemedicine', href: '/telemedicine', icon: 'videocam-outline', description: 'Virtual visit booking', roles: ['patient', 'practitioner', 'admin'] },
  { label: 'Council verification', href: '/verify', icon: 'shield-checkmark-outline', description: 'NMC/NNC/NAMC/NHPC/NPC/NHWR', roles: ['practitioner', 'admin'] },
  { label: 'Connect health records', href: '/connect', icon: 'cloud-download-outline', description: 'Import from any FHIR R4 vendor', roles: ['patient', 'practitioner', 'admin'] },
  { label: 'Connected devices', href: '/devices', icon: 'watch-outline', description: 'Phones, watches, BLE & medical devices', roles: ['patient', 'practitioner', 'admin'] },
  { label: 'Tenants', href: '/admin/tenants', icon: 'business-outline', description: 'Multi-tenant organization registry', roles: ['admin'] },
  { label: 'Interop & connectors', href: '/admin/interop', icon: 'git-network-outline', description: 'FHIR/SMART, HL7 v2, C-CDA, directory sync', roles: ['admin'] },
  { label: 'Vitals', href: '/vitals', icon: 'heart-outline', description: 'NP Core vital signs', roles: ['patient', 'practitioner', 'admin'] },
  { label: 'Lab tests', href: '/services/lab', icon: 'flask-outline', description: 'Book tests & view requests', roles: ['patient', 'practitioner', 'admin'] },
  { label: 'Pharmacy', href: '/services/pharmacy', icon: 'medkit-outline', description: 'Refills & dispensing', roles: ['patient', 'practitioner', 'admin'] },
  { label: 'Ambulance', href: '/services/ambulance', icon: 'car-outline', description: 'Emergency SOS', roles: ['patient', 'practitioner', 'admin'] },
  { label: 'Hospitals', href: '/services/hospitals', icon: 'business-outline', description: 'Care network directory', roles: ['patient', 'practitioner', 'admin'] },
  { label: 'Insurance', href: '/services/insurance', icon: 'shield-outline', description: 'Coverage & claims', roles: ['patient', 'practitioner', 'admin'] },
  { label: 'Health ID', href: '/health-id', icon: 'card-outline', description: 'Nepal Health ID QR', roles: ['patient', 'practitioner', 'admin'] },
  { label: 'Consent', href: '/consent', icon: 'lock-closed-outline', description: 'Sharing & recording permissions', roles: ['patient', 'practitioner', 'admin'] },
  { label: 'Verification queue', href: '/admin/verification', icon: 'shield-checkmark-outline', description: 'Review practitioner documents', roles: ['admin'] },
  { label: 'Facilities', href: '/admin/facilities', icon: 'business-outline', description: 'Health facilities, locations, services', roles: ['admin'] },
  { label: 'Users', href: '/admin/users', icon: 'people-outline', description: 'Project members & roles', roles: ['admin'] },
  { label: 'NP Core conformance', href: '/admin/conformance', icon: 'checkmark-done-outline', description: 'NP Core IG v1.0.0 report', roles: ['admin'] },
  { label: 'Analytics', href: '/admin/analytics', icon: 'bar-chart-outline', description: 'Operational reports', roles: ['admin'] },
  { label: 'Audit log', href: '/admin/audit', icon: 'receipt-outline', description: 'AuditEvent trail', roles: ['admin'] },
  { label: 'Alerts', href: '/alerts', icon: 'notifications-outline', description: 'Communications & notifications', roles: ['patient'] },
];

/** Module launcher for every app surface; filtered by signed-in role. */
export default function MoreScreen() {
  const { user } = useAuth();
  const role: UserRole = user?.role ?? 'patient';
  const links = LINKS.filter((l) => l.roles.includes(role));
  const appName = role === 'patient' ? 'PHR' : role === 'admin' ? 'Ops' : 'EMR';

  return (
    <Screen>
      <PageHeader title="All modules" resource={`${appName} workspace`} back />
      <SectionHeader title="Clinical & operations" />
      <View style={styles.grid}>
        {links.map((link) => (
          <Pressable
            key={link.href}
            accessibilityRole="button"
            onPress={() => router.push(link.href as never)}
            style={({ pressed }) => [styles.tileWrap, pressed && { opacity: 0.75 }]}>
            <Card style={styles.tile}>
              <View style={styles.iconWrap}>
                <Ionicons name={link.icon} size={20} color={Tk.accent} />
              </View>
              <Text style={TkText.subtitle}>{link.label}</Text>
              <Text style={TkText.meta}>{link.description}</Text>
            </Card>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s12 },
  tileWrap: { flexGrow: 1, flexBasis: '46%', minWidth: 150 },
  tile: { gap: Tk.s8, height: '100%' },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: Tk.r10,
    backgroundColor: Tk.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
