import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  FileSearch,
  PackageCheck,
  Sparkles
} from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState, ErrorState } from '../components/ui/EmptyState';
import { CardSkeleton } from '../components/ui/Skeleton';
import { apiRequest } from '../lib/api';
import { ItemReport, MatchItemView, NotificationRecord } from '../types';

export function DashboardPage() {
  const [lostItems, setLostItems] = useState<ItemReport[]>([]);
  const [foundItems, setFoundItems] = useState<ItemReport[]>([]);
  const [matches, setMatches] = useState<MatchItemView[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const [lost, found, matchList, notes] = await Promise.all([
        apiRequest<ItemReport[]>('/items/lost?mine=true'),
        apiRequest<ItemReport[]>('/items/found?mine=true'),
        apiRequest<MatchItemView[]>('/matches'),
        apiRequest<NotificationRecord[]>('/notifications?limit=6')
      ]);
      setLostItems(lost);
      setFoundItems(found);
      setMatches(matchList);
      setNotifications(notes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const recoveredCount =
    lostItems.filter((i) => i.status === 'recovered').length +
    foundItems.filter((i) => i.status === 'recovered').length;

  const attentionItems = matches.filter(
    (m) =>
      m.verificationStatus === 'awaiting_owner' ||
      m.verificationStatus === 'needs_human_review' ||
      m.verificationStatus === 'submitted' ||
      m.verificationStatus === 'pending'
  );

  const recentReports = [
    ...lostItems.map((i) => ({ ...i, reportType: 'lost' as const })),
    ...foundItems.map((i) => ({ ...i, reportType: 'found' as const }))
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  return (
    <AppLayout
      title="Dashboard"
      subtitle="Live overview of your reports, AI candidate matches, and recovery status"
    >
      {/* Quick Actions */}
      <div className="mb-6 flex flex-wrap gap-3">
        <Link to="/report-lost">
          <Button icon={<FileSearch className="h-4 w-4" />}>Report Lost Item</Button>
        </Link>
        <Link to="/report-found">
          <Button variant="secondary" icon={<PackageCheck className="h-4 w-4" />}>
            Report Found Item
          </Button>
        </Link>
        <Link to="/matches">
          <Button variant="outline" icon={<Sparkles className="h-4 w-4" />}>
            View AI Matches
          </Button>
        </Link>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={loadDashboard} />
      ) : (
        <>
          {/* Real Database Statistics */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Total Lost Reports', value: lostItems.length, icon: FileSearch },
              { label: 'Total Found Reports', value: foundItems.length, icon: PackageCheck },
              { label: 'Potential Matches', value: matches.length, icon: Sparkles },
              { label: 'Pending Verifications', value: attentionItems.length, icon: AlertCircle },
              { label: 'Recovered Items', value: recoveredCount, icon: CheckCircle2 }
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <Card key={stat.label} className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      {stat.label}
                    </span>
                    <Icon className="h-5 w-5 text-electric-600" />
                  </div>
                  <p className="mt-3 text-3xl font-extrabold text-navy-900">{stat.value}</p>
                </Card>
              );
            })}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            {/* Reports Requiring Attention */}
            <div className="space-y-6 lg:col-span-7">
              <Card className="p-6">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
                    <AlertCircle className="h-5 w-5 text-amber-500" />
                    Matches &amp; Verifications Requiring Attention
                  </h2>
                  <Link to="/matches" className="text-xs font-semibold text-electric-600 hover:underline">
                    View all
                  </Link>
                </div>

                {attentionItems.length === 0 ? (
                  <div className="mt-4">
                    <EmptyState
                      title="No pending verifications"
                      description="When FINDIT AI detects a potential match for your reports, it will appear here for ownership verification."
                    />
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {attentionItems.slice(0, 4).map((m) => (
                      <div
                        key={m.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-navy-900">
                              {m.lostItem?.itemName || m.foundItem?.itemName || 'Matched Item'}
                            </p>
                            <StatusBadge status={m.verificationStatus} />
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            AI Estimated Similarity: {m.similarityScore}% · {m.locationCompatibility}
                          </p>
                        </div>
                        <Link to={`/verifications/${m.id}`}>
                          <Button size="sm">Open Verification</Button>
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Recent Activity / Reports */}
              <Card className="p-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-navy-900">Recent Reports</h2>
                  <Link to="/my-reports" className="text-xs font-semibold text-electric-600 hover:underline">
                    Manage all
                  </Link>
                </div>

                {recentReports.length === 0 ? (
                  <div className="mt-4">
                    <EmptyState
                      title="No reports submitted yet"
                      description="Submit a lost or found report to trigger our autonomous AI detection and matching pipeline."
                    />
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-slate-100">
                    {recentReports.map((item) => (
                      <div key={item.id} className="flex items-center justify-between py-3">
                        <div className="min-w-0 pr-3">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {item.itemName}{' '}
                            <span className="text-xs font-normal text-slate-500">
                              ({item.reportType === 'lost' ? 'Lost' : 'Found'})
                            </span>
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {item.location} · {new Date(item.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <StatusBadge status={item.status} />
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            {/* Recent Notifications */}
            <div className="lg:col-span-5">
              <Card className="p-6">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
                    <Bell className="h-5 w-5 text-electric-600" />
                    Recent Notifications
                  </h2>
                  <Link
                    to="/notifications"
                    className="text-xs font-semibold text-electric-600 hover:underline"
                  >
                    See all
                  </Link>
                </div>

                {notifications.length === 0 ? (
                  <div className="mt-4">
                    <EmptyState
                      title="You are all caught up"
                      description="Notifications about AI matches, verification requests, and recoveries will appear here."
                    />
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {notifications.map((note) => (
                      <div
                        key={note.id}
                        className={`rounded-xl border p-3.5 ${
                          note.isRead
                            ? 'border-slate-200 bg-white'
                            : 'border-electric-200 bg-electric-50/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900">{note.title}</p>
                          {!note.isRead && (
                            <span className="rounded-full bg-electric-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              New
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-600">{note.message}</p>
                        <p className="mt-1.5 text-[11px] text-slate-400">
                          {new Date(note.createdAt).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </AppLayout>
  );
}
