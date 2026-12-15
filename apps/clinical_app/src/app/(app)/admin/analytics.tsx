import { AnalyticsPanel } from '@/features/admin/analytics-panel';
import { PageHeader } from '@/ui/form';
import { Screen } from '@/ui/kit';

export default function AdminAnalyticsScreen() {
  return (
    <Screen>
      <PageHeader title="Analytics" resource="MeasureReport" back />
      <AnalyticsPanel />
    </Screen>
  );
}
