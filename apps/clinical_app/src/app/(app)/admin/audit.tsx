import { AuditPanel } from '@/features/admin/audit-panel';
import { PageHeader } from '@/ui/form';
import { Screen } from '@/ui/kit';

export default function AdminAuditScreen() {
  return (
    <Screen>
      <PageHeader title="Audit log" resource="AuditEvent" back />
      <AuditPanel />
    </Screen>
  );
}
