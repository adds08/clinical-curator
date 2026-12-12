import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'package:cc_core/theme/clinical_colors.dart';
import 'package:cc_fhir_models/collections/insurance_claim_collection.dart';
import 'package:cc_fhir_models/models/user_role.dart';
import '../../../domain/providers/auth_provider.dart';
import '../../../domain/providers/insurance_claim_provider.dart';
import 'package:cc_core/widgets/sub_page_scaffold.dart';

class InsuranceScreen extends ConsumerStatefulWidget {
  const InsuranceScreen({super.key});

  @override
  ConsumerState<InsuranceScreen> createState() => _InsuranceScreenState();
}

class _InsuranceScreenState extends ConsumerState<InsuranceScreen> {
  String get _patientRef {
    final user = ref.read(authProvider).user;
    return user?.fhirPatientId ?? user?.id ?? '';
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.read(insuranceClaimProvider.notifier).loadClaims(_patientRef);
    });
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final state = ref.watch(insuranceClaimProvider);
    final notifier = ref.read(insuranceClaimProvider.notifier);
    final user = ref.watch(authProvider).user;
    final patientRef = user?.fhirPatientId ?? user?.id ?? '';
    final canManage =
        user != null && (user.isPractitioner || user.activeRole == UserRole.admin);
    final queued =
        state.claims.where((c) => c.syncStatus == 1 && c.id == null).length;

    // Honest summary derived from the user's real claims — no fabricated
    // policy numbers, coverage limits, or insurer branding.
    final totalClaimed =
        state.claims.fold<double>(0, (sum, c) => sum + c.amount);
    final approved = state.claims
        .where((c) => c.status.toLowerCase() == 'approved')
        .length;
    final inReview = state.claims
        .where((c) =>
            c.status.toLowerCase() == 'submitted' ||
            c.status.toLowerCase() == 'processing')
        .length;

    return SubPageScaffold(
      title: 'Insurance',
      child: SingleChildScrollView(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _ClaimsSummaryCard(
              claimCount: state.claims.length,
              approvedCount: approved,
              inReviewCount: inReview,
              totalClaimed: totalClaimed,
            ),

            const SizedBox(height: 24),

            // Claims section
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text('Recent Claims', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: colors.foreground)),
                GestureDetector(
                  onTap: () => _showNewClaim(context),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    decoration: BoxDecoration(color: colors.primary.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(8)),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(LucideIcons.plus, size: 14, color: colors.primary),
                        const SizedBox(width: 4),
                        Text('New Claim', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: colors.primary)),
                      ],
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),

            if (state.usedCache)
              _Banner(
                colors: colors,
                icon: LucideIcons.wifiOff,
                message: 'Showing cached claims — server unreachable.',
              ),
            if (queued > 0)
              _Banner(
                colors: colors,
                icon: LucideIcons.cloudOff,
                message: '$queued claim${queued == 1 ? '' : 's'} queued on this device.',
                actionLabel: 'Retry',
                onAction: () async {
                  final synced = await notifier.retryPending(patientRef);
                  if (context.mounted) {
                    showToast(
                      context: context,
                      builder: (c, o) => SurfaceCard(
                        child: Basic(
                          title: Text(synced > 0
                              ? '$synced claim${synced == 1 ? '' : 's'} sent'
                              : 'Still offline — claims stay queued'),
                        ),
                      ),
                    );
                  }
                },
              ),

            if (state.isLoading && state.claims.isEmpty)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 48),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (state.errorMessage != null && state.claims.isEmpty)
              _ListMessage(
                icon: LucideIcons.cloudOff,
                title: 'Could not load claims',
                message: state.errorMessage!,
                actionLabel: 'Retry',
                onAction: () => notifier.loadClaims(patientRef),
              )
            else if (state.claims.isEmpty)
              const _ListMessage(
                icon: LucideIcons.receipt,
                title: 'No claims yet',
                message: 'Submit a new claim to get started. Your claims sync with the server.',
              )
            else
              ...state.claims.map((claim) {
                const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
                final d = claim.createdAt;
                final dateStr = '${months[d.month - 1]} ${d.day}, ${d.year}';
                final actionable = canManage &&
                    (claim.status.toLowerCase() == 'submitted' ||
                        claim.status.toLowerCase() == 'processing');
                return _ClaimCard(
                  title: claim.claimType,
                  date: dateStr,
                  amount: 'Rs. ${claim.amount.toStringAsFixed(0)}',
                  status: claim.status,
                  syncStatus: claim.syncStatus,
                  hasServerId: claim.id != null,
                  colors: colors,
                  onApprove: actionable
                      ? () => _updateStatus(claim, 'approved')
                      : null,
                  onReject: actionable
                      ? () => _updateStatus(claim, 'rejected')
                      : null,
                );
              }),

            const SizedBox(height: 24),

            Text(
              'Policy details are not stored in this app. Your claim history above is the source of truth for what has been submitted.',
              style: TextStyle(fontSize: 12, height: 1.4, color: colors.mutedForeground),
            ),

            const SizedBox(height: 40),
          ],
        ),
      ),
    );
  }

  Future<void> _updateStatus(InsuranceClaimLocal claim, String newStatus) async {
    final ok =
        await ref.read(insuranceClaimProvider.notifier).updateStatus(claim.key, newStatus);
    if (!mounted) return;
    showToast(
      context: context,
      builder: (c, o) => SurfaceCard(
        child: Basic(
          title: Text(ok
              ? 'Claim $newStatus'
              : 'Claim $newStatus — queued for sync'),
        ),
      ),
    );
  }

  void _showNewClaim(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final claimTypeCtrl = TextEditingController();
    final providerCtrl = TextEditingController();
    final policyCtrl = TextEditingController();
    final amountCtrl = TextEditingController();
    final dateCtrl = TextEditingController();

    openDrawer(
      context: context,
      position: OverlayPosition.bottom,
      showDragHandle: true,
      draggable: true,
      builder: (ctx) => Consumer(
        builder: (context, ref, _) {
          final isSaving = ref.watch(insuranceClaimProvider).isSaving;
          return SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('New Claim', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: colors.foreground)),
                const SizedBox(height: 20),
                TextField(controller: claimTypeCtrl, placeholder: const Text('Claim type (e.g., OPD Visit)')),
                const SizedBox(height: 12),
                TextField(controller: providerCtrl, placeholder: const Text('Hospital / Provider name')),
                const SizedBox(height: 12),
                TextField(controller: policyCtrl, placeholder: const Text('Your policy number')),
                const SizedBox(height: 12),
                TextField(controller: amountCtrl, placeholder: const Text('Amount (Rs.)')),
                const SizedBox(height: 12),
                TextField(controller: dateCtrl, placeholder: const Text('Date of service')),
                const SizedBox(height: 20),
                SizedBox(
                  width: double.infinity,
                  child: Button.primary(
                    onPressed: isSaving ? null : () => _submitClaim(
                      ctx,
                      claimType: claimTypeCtrl.text.trim(),
                      provider: providerCtrl.text.trim(),
                      policyNumber: policyCtrl.text.trim(),
                      amountText: amountCtrl.text.trim(),
                      dateText: dateCtrl.text.trim(),
                    ),
                    child: Text(isSaving ? 'Submitting…' : 'Submit Claim'),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  Future<void> _submitClaim(
    BuildContext drawerContext, {
    required String claimType,
    required String provider,
    required String policyNumber,
    required String amountText,
    required String dateText,
  }) async {
    if (claimType.isEmpty || amountText.isEmpty) {
      showToast(context: context, builder: (c, o) => SurfaceCard(child: Basic(title: const Text('Please fill in claim type and amount'))));
      return;
    }
    if (policyNumber.isEmpty) {
      showToast(context: context, builder: (c, o) => SurfaceCard(child: Basic(title: const Text('Please enter your policy number'))));
      return;
    }

    final user = ref.read(authProvider).user;
    final patientRef = user?.fhirPatientId ?? user?.id ?? '';
    final amount = double.tryParse(amountText.replaceAll(RegExp(r'[^0-9.]'), '')) ?? 0;

    final ok = await ref.read(insuranceClaimProvider.notifier).submitClaim(
      patientRef: patientRef,
      claimType: claimType,
      provider: provider.isNotEmpty ? provider : 'Unknown',
      policyNumber: policyNumber,
      amount: amount,
      description: dateText.isNotEmpty ? 'Service date: $dateText' : null,
    );

    if (drawerContext.mounted) closeDrawer(drawerContext);
    if (!mounted) return;
    showToast(
      context: context,
      builder: (c, o) => SurfaceCard(
        child: Basic(
          leading: Icon(
            ok ? LucideIcons.circleCheck : LucideIcons.cloudOff,
            size: 18,
            color: ok ? Theme.of(context).colorScheme.success : Theme.of(context).colorScheme.warning,
          ),
          title: Text(ok ? 'Claim submitted' : 'Claim queued'),
          subtitle: Text(ok
              ? 'Sent to the server — status updates will appear here.'
              : 'Saved on this device — retry when connected.'),
        ),
      ),
    );
  }
}

/// Summary card computed from the user's real claims (no fabricated policy
/// data).
class _ClaimsSummaryCard extends StatelessWidget {
  final int claimCount;
  final int approvedCount;
  final int inReviewCount;
  final double totalClaimed;
  const _ClaimsSummaryCard({
    required this.claimCount,
    required this.approvedCount,
    required this.inReviewCount,
    required this.totalClaimed,
  });

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: colors.card,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: colors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('Claims at a glance',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: colors.mutedForeground)),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: colors.primary.withValues(alpha: 0.08),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text('$claimCount total',
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: colors.primary)),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              _SummaryStat(label: 'Approved', value: '$approvedCount'),
              const SizedBox(width: 24),
              _SummaryStat(label: 'In review', value: '$inReviewCount'),
              const SizedBox(width: 24),
              _SummaryStat(
                label: 'Total claimed',
                value: 'Rs. ${totalClaimed.toStringAsFixed(0)}',
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _SummaryStat extends StatelessWidget {
  final String label;
  final String value;
  const _SummaryStat({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: TextStyle(fontSize: 11, color: colors.mutedForeground)),
        const SizedBox(height: 2),
        Text(value, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: colors.foreground)),
      ],
    );
  }
}

class _ClaimCard extends StatelessWidget {
  final String title, date, amount, status;
  final int syncStatus;
  final bool hasServerId;
  final ColorScheme colors;
  final VoidCallback? onApprove;
  final VoidCallback? onReject;
  const _ClaimCard({
    required this.title,
    required this.date,
    required this.amount,
    required this.status,
    required this.syncStatus,
    required this.hasServerId,
    required this.colors,
    this.onApprove,
    this.onReject,
  });

  Color get _statusColor {
    final s = status.toLowerCase();
    if (s == 'approved') return colors.success;
    if (s == 'rejected') return colors.destructive;
    return colors.warning;
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: colors.card, borderRadius: BorderRadius.circular(14)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(title, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: colors.foreground)),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(color: _statusColor.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(6)),
                child: Text(status, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: _statusColor)),
              ),
              if (syncStatus == 1) ...[
                const SizedBox(width: 6),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(color: colors.warning.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(6)),
                  child: Text(hasServerId ? 'Unsynced' : 'Queued',
                      style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: colors.warning)),
                ),
              ],
            ],
          ),
          const SizedBox(height: 2),
          Text(date, style: TextStyle(fontSize: 12, color: colors.mutedForeground)),
          const SizedBox(height: 8),
          Row(
            children: [
              Text(amount, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: colors.foreground)),
              const Spacer(),
              if (onApprove != null) ...[
                GestureDetector(
                  onTap: onApprove,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: colors.success.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text('Approve',
                        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: colors.success)),
                  ),
                ),
                const SizedBox(width: 8),
                GestureDetector(
                  onTap: onReject,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: colors.destructive.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text('Reject',
                        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: colors.destructive)),
                  ),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

class _Banner extends StatelessWidget {
  final ColorScheme colors;
  final IconData icon;
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;
  const _Banner({required this.colors, required this.icon, required this.message, this.actionLabel, this.onAction});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: colors.warning.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: colors.warning.withValues(alpha: 0.3)),
      ),
      child: Row(
        children: [
          Icon(icon, size: 15, color: colors.warning),
          const SizedBox(width: 8),
          Expanded(
            child: Text(message,
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: colors.foreground)),
          ),
          if (actionLabel != null && onAction != null)
            GestureDetector(
              onTap: onAction,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: colors.primary.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(actionLabel!,
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: colors.primary)),
              ),
            ),
        ],
      ),
    );
  }
}

class _ListMessage extends StatelessWidget {
  final IconData icon;
  final String title;
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;
  const _ListMessage({required this.icon, required this.title, required this.message, this.actionLabel, this.onAction});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(32),
      decoration: BoxDecoration(color: colors.card, borderRadius: BorderRadius.circular(14)),
      child: Column(
        children: [
          Icon(icon, size: 28, color: colors.mutedForeground),
          const SizedBox(height: 12),
          Text(title,
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: colors.foreground)),
          const SizedBox(height: 4),
          Text(message,
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 12.5, height: 1.4, color: colors.mutedForeground)),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 16),
            GestureDetector(
              onTap: onAction,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                decoration: BoxDecoration(
                  color: colors.primary,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(actionLabel!,
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Colors.white)),
              ),
            ),
          ],
        ],
      ),
    );
  }
}