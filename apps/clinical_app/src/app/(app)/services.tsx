import { StyleSheet, Text, View } from 'react-native';

import { Tk, TkText } from '@/theme/tokens';
import { useLayout } from '@/theme/use-layout';
import { PageHeader } from '@/ui/form';
import { Card, IconCircle, Screen, type IconName } from '@/ui/kit';
import { go } from '@/ui/nav';

const ITEMS: { title: string; resource: string; icon: IconName; href: string }[] = [
  { title: 'Book an Appointment', resource: 'Slot · Appointment', icon: 'calendar-outline', href: '/book' },
  { title: 'Hospitals', resource: 'Organization · HealthcareService', icon: 'business-outline', href: '/services/hospitals' },
  { title: 'Pharmacy', resource: 'MedicationRequest', icon: 'medkit-outline', href: '/services/pharmacy' },
  { title: 'Lab tests', resource: 'ServiceRequest', icon: 'flask-outline', href: '/services/lab' },
  { title: 'Insurance', resource: 'Coverage · Claim', icon: 'shield-checkmark-outline', href: '/services/insurance' },
  { title: 'Ambulance', resource: 'ServiceRequest · Task', icon: 'car-outline', href: '/services/ambulance' },
  { title: 'Telemedicine', resource: 'Encounter', icon: 'videocam-outline', href: '/telemedicine' },
  { title: 'Vitals', resource: 'Observation', icon: 'pulse-outline', href: '/vitals' },
  { title: 'Health ID', resource: 'Patient.identifier', icon: 'qr-code-outline', href: '/health-id' },
  { title: 'Consent', resource: 'Consent', icon: 'lock-closed-outline', href: '/consent' },
  { title: 'Profile & settings', resource: 'Patient', icon: 'person-outline', href: '/profile' },
];

/** P8 Services hub: every patient service and tool in one grid (1 column on phones, 3 on wide screens). */
export default function ServicesScreen() {
  const { compact, wide } = useLayout();
  const columns = compact ? 1 : wide ? 3 : 2;
  return (
    <Screen>
      <PageHeader title="Services" />
      <View style={styles.grid}>
        {ITEMS.map((item) => (
          <View key={item.href} style={{ width: `${100 / columns}%`, padding: Tk.s8 }}>
            <Card onPress={() => go(item.href)} style={styles.card}>
              <IconCircle icon={item.icon} label={item.title} />
              <View style={styles.grow}>
                <Text style={TkText.subtitle}>{item.title}</Text>
                <Text style={TkText.label}>{item.resource}</Text>
              </View>
            </Card>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -Tk.s8 },
  card: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12, padding: Tk.s16 },
  grow: { flex: 1, gap: Tk.s4 },
});
