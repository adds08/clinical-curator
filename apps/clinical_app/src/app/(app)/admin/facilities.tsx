import { FacilitiesPanel } from '@/features/admin/facilities-panel';
import { PageHeader } from '@/ui/form';
import { Screen } from '@/ui/kit';

export default function AdminFacilitiesScreen() {
  return (
    <Screen>
      <PageHeader title="Facilities" resource="Organization" back />
      <FacilitiesPanel />
    </Screen>
  );
}
