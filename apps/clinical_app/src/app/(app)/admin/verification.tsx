import { PageHeader } from '@/ui/form';
import { Screen } from '@/ui/kit';
import { VerificationQueue } from '@/features/admin/verification-queue';

export default function AdminVerificationScreen() {
  return (
    <Screen>
      <PageHeader title="Verification queue" resource="Task" back />
      <VerificationQueue />
    </Screen>
  );
}
