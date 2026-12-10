import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Flag,
  ShieldAlert,
  Users
} from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ErrorState } from '../components/ui/EmptyState';
import { CardSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../lib/api';
import { ItemReport, MatchItemView, UserProfile } from '../types';

interface AdminDashboardData {
  metrics: {
    totalReports: number;
    totalLost: number;
    totalFound: number;
    pendingReports: number;
    potentialMatches: number;
    recoveredItems: number;
    suspiciousCount: number;
    totalUsers: number;
  };
  lostItems: ItemReport[];
  foundItems: ItemReport[];
  matches: MatchItemView[];
  suspiciousReports: ItemReport[];
  users: UserProfile[];
  activityLogs: Array<{
    id: string;
    userId: string;
    action: string;
    relatedEntity: string;
    timestamp: string;
  }>;
}

export function AdminDashboardPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAdmin = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<AdminDashboardData>('/admin/dashboard');
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load admin dashboard.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdmin();
  }, []);

  const toggleFlagReport = async (type: 'lost' | 'found', item: ItemReport) => {
    const nextStatus = item.status === 'flagged' ? 'open' : 'flagged';
    try {
      await apiRequest(`/admin/reports/${type}/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          flagReason: nextStatus === 'flagged' ? 'Flagged by moderator for review' : undefined
        })
      });
      showToast({ title: `Report ${nextStatus}`, variant: 'success' });
      await loadAdmin();
    } catch (err) {
      showToast({
        title: 'Moderation failed',
        message: err instanceof Error ? err.message : 'Could not moderate report.',
        variant: 'error'
      });
    }
  };

  const toggleSuspendUser = async (user: UserProfile) => {
    try {
      await apiRequest(`/admin/users/${user.uid}`, {
        method: 'PATCH',
        body: JSON.stringify({ isSuspended: !user.isSuspended })
      });
      showToast({
        title: user.isSuspended ? 'User reinstated' : 'User suspended',
        variant: 'info'
      });
      await loadAdmin();
    } catch (err) {
      showToast({
        title: 'User update failed',
        message: err instanceof Error ? err.message : 'Could not update user.',
        variant: 'error'
      });
    }
  };

  return (
    <AppLayout
      title="Admin Console"
      subtitle="Role-protected moderation, manual verification review, user management, and audit logs"
    >
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : error || !data ? (
        <ErrorState message={error ?? 'Unable to load admin console.'} onRetry={loadAdmin} />
      ) : (
        <div className="space-y-6">
          {/* Metrics */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Total Reports', val: data.metrics.totalReports },
              { label: 'Pending Reports', val: data.metrics.pendingReports },
              { label: 'Potential Matches', val: data.metrics.potentialMatches },
              { label: 'Recovered Items', val: data.metrics.recoveredItems },
              { label: 'Suspicious / Flagged', val: data.metrics.suspiciousCount }
            ].map((m) => (
              <Card key={m.label} className="p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {m.label}
                </p>
                <p className="mt-2 text-2xl font-extrabold text-navy-900">{m.val}</p>
              </Card>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Report Moderation */}
            <Card className="p-6">
              <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <Flag className="h-5 w-5 text-electric-600" />
                Report Moderation
              </h2>
              <div className="mt-4 max-h-96 space-y-3 overflow-y-auto pr-1">
                {[
                  ...data.lostItems.map((i) => ({ ...i, type: 'lost' as const })),
                  ...data.foundItems.map((i) => ({ ...i, type: 'found' as const }))
                ].map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-navy-900">
                          {item.itemName}
                        </p>
                        <StatusBadge status={item.status} />
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        {item.type.toUpperCase()} · {item.location}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={item.status === 'flagged' ? 'outline' : 'danger'}
                      onClick={() => toggleFlagReport(item.type, item)}
                    >
                      {item.status === 'flagged' ? 'Restore' : 'Flag'}
                    </Button>
                  </div>
                ))}
              </div>
            </Card>

            {/* Manual Match Review */}
            <Card className="p-6">
              <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <ShieldAlert className="h-5 w-5 text-amber-500" />
                Manual Match &amp; Verification Review
              </h2>
              <div className="mt-4 max-h-96 space-y-3 overflow-y-auto pr-1">
                {data.matches.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge tone="blue">{m.similarityScore}% est.</Badge>
                        <StatusBadge status={m.verificationStatus} />
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Match ID: {m.id.slice(0, 8)}… · {m.locationCompatibility}
                      </p>
                    </div>
                    <Link to={`/verifications/${m.id}`}>
                      <Button size="sm" variant="outline">
                        Inspect
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* User Management */}
            <Card className="p-6">
              <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <Users className="h-5 w-5 text-electric-600" />
                User Management ({data.users.length})
              </h2>
              <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto pr-1">
                {data.users.map((u) => (
                  <div
                    key={u.uid}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-navy-900">
                        {u.name}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          ({u.role})
                        </span>
                      </p>
                      <p className="truncate text-xs text-slate-500">{u.email}</p>
                    </div>
                    <Button
                      size="sm"
                      variant={u.isSuspended ? 'outline' : 'danger'}
                      onClick={() => toggleSuspendUser(u)}
                    >
                      {u.isSuspended ? 'Unsuspend' : 'Suspend'}
                    </Button>
                  </div>
                ))}
              </div>
            </Card>

            {/* Platform Activity Logs */}
            <Card className="p-6">
              <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <Activity className="h-5 w-5 text-electric-600" />
                Recent Platform Activity
              </h2>
              <div className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1">
                {data.activityLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs"
                  >
                    <p className="font-semibold text-slate-800">
                      {log.action.replace(/_/g, ' ')}
                    </p>
                    <p className="text-slate-500">
                      Entity: {log.relatedEntity} · {new Date(log.timestamp).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
