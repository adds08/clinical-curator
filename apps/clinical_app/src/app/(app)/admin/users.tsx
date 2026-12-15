import { UsersPanel } from '@/features/admin/users-panel';
import { PageHeader } from '@/ui/form';
import { Screen } from '@/ui/kit';

export default function AdminUsersScreen() {
  return (
    <Screen>
      <PageHeader title="Users & roles" resource="ProjectMembership" back />
      <UsersPanel />
    </Screen>
  );
}
