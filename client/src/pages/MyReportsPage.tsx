import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronDown, Edit3, FolderKanban, Trash2 } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState, ErrorState } from '../components/ui/EmptyState';
import { CardSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../lib/api';
import { ItemReport, MatchItemView } from '../types';

type TabKey = 'lost' | 'found' | 'matches' | 'recovered';

export function MyReportsPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<TabKey>('lost');
  const [lostItems, setLostItems] = useState<ItemReport[]>([]);
  const [foundItems, setFoundItems] = useState<ItemReport[]>([]);
  const [matches, setMatches] = useState<MatchItemView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState<{
    type: 'lost' | 'found';
    item: ItemReport;
    description: string;
    location: string;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'lost' | 'found';
    id: string;
    name: string;
  } | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [lost, found, matchList] = await Promise.all([
        apiRequest<ItemReport[]>('/items/lost?mine=true'),
        apiRequest<ItemReport[]>('/items/found?mine=true'),
        apiRequest<MatchItemView[]>('/matches')
      ]);
      setLostItems(lost);
      setFoundItems(found);
      setMatches(matchList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load your reports.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleWithdraw = async (type: 'lost' | 'found', id: string) => {
    setBusy(true);
    try {
      await apiRequest(`/items/${type}/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'withdrawn' })
      });
      showToast({ title: 'Report withdrawn', variant: 'info' });
      await loadAll();
    } catch (err) {
      showToast({
        title: 'Withdraw failed',
        message: err instanceof Error ? err.message : 'Could not withdraw report.',
        variant: 'error'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCloseResolved = async (type: 'lost' | 'found', id: string) => {
    setBusy(true);
    try {
      await apiRequest(`/items/${type}/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'recovered' })
      });
      showToast({ title: 'Report closed as recovered', variant: 'success' });
      await loadAll();
    } catch (err) {
      showToast({
        title: 'Update failed',
        message: err instanceof Error ? err.message : 'Could not close report.',
        variant: 'error'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await apiRequest(`/items/${editing.type}/${editing.item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          description: editing.description.trim(),
          location: editing.location.trim()
        })
      });
      setEditing(null);
      showToast({ title: 'Report updated', variant: 'success' });
      await loadAll();
    } catch (err) {
      showToast({
        title: 'Update failed',
        message: err instanceof Error ? err.message : 'Could not save edits.',
        variant: 'error'
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/items/${deleteTarget.type}/${deleteTarget.id}`, {
        method: 'DELETE'
      });
      setDeleteTarget(null);
      showToast({ title: 'Report deleted permanently', variant: 'success' });
      await loadAll();
    } catch (err) {
      showToast({
        title: 'Delete failed',
        message: err instanceof Error ? err.message : 'Could not delete report.',
        variant: 'error'
      });
    } finally {
      setBusy(false);
    }
  };

  const recoveredItems = [
    ...lostItems.filter((i) => i.status === 'recovered').map((i) => ({ ...i, type: 'lost' as const })),
    ...foundItems.filter((i) => i.status === 'recovered').map((i) => ({ ...i, type: 'found' as const }))
  ];

  const renderReportCards = (items: ItemReport[], type: 'lost' | 'found') => {
    if (items.length === 0) {
      return (
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" />}
          title={`No ${type} reports yet`}
          description={`Reports you submit under "${type === 'lost' ? 'Report Lost' : 'Report Found'}" will appear here.`}
        />
      );
    }
    return (
      <div className="space-y-4">
        {items.map((item) => (
          <Card key={item.id} className="p-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div className="flex gap-4">
                {item.imageURL && (
                  <img
                    src={item.imageURL}
                    alt={item.itemName}
                    loading="lazy"
                    className="h-20 w-20 shrink-0 rounded-xl object-cover"
                  />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-navy-900">{item.itemName}</h3>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{item.description}</p>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Location: {item.location} · Category: {item.category.replace('_', ' ')}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<ChevronDown className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setExpandedId(expandedId === item.id ? null : item.id)
                  }
                >
                  {expandedId === item.id ? 'Hide Details' : 'Details'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  icon={<Edit3 className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setEditing({
                      type,
                      item,
                      description: item.description,
                      location: item.location
                    })
                  }
                >
                  Edit
                </Button>
                {item.status !== 'withdrawn' && item.status !== 'recovered' && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                      disabled={busy}
                      onClick={() => handleCloseResolved(type, item.id)}
                    >
                      Mark Recovered
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => handleWithdraw(type, item.id)}
                    >
                      Withdraw
                    </Button>
                  </>
                )}
                <Button
                  size="sm"
                  variant="danger"
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setDeleteTarget({ type, id: item.id, name: item.itemName })
                  }
                >
                  Delete
                </Button>
              </div>
            </div>

            {expandedId === item.id && (
              <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-xs text-slate-700">
                <div className="flex flex-wrap gap-4">
                  <span>
                    <strong>Brand:</strong> {item.brand || 'Not specified'}
                  </span>
                  <span>
                    <strong>Colour:</strong> {item.colour || 'Not specified'}
                  </span>
                  <span>
                    <strong>Reported:</strong> {new Date(item.createdAt).toLocaleString()}
                  </span>
                </div>
                {item.characteristics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {item.characteristics.map((c) => (
                      <Badge key={c} tone="slate">
                        {c}
                      </Badge>
                    ))}
                  </div>
                )}
                {item.imageAnalysis && (
                  <p className="pt-1 text-slate-600">
                    <strong>AI Analysis Summary:</strong> {item.imageAnalysis.summary}
                  </p>
                )}
              </div>
            )}

            {editing?.item.id === item.id && (
              <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <label className="block text-xs font-semibold text-slate-700">
                  Update Location
                  <input
                    type="text"
                    value={editing.location}
                    onChange={(e) =>
                      setEditing({ ...editing, location: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Update Description
                  <textarea
                    rows={2}
                    value={editing.description}
                    onChange={(e) =>
                      setEditing({ ...editing, description: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </label>
                <div className="flex gap-2">
                  <Button size="sm" loading={busy} onClick={handleSaveEdit}>
                    Save Changes
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </Card>
        ))}
      </div>
    );
  };

  return (
    <AppLayout
      title="My Reports"
      subtitle="Manage your lost reports, found submissions, matches, and recovered items"
    >
      <div className="mb-6 flex flex-wrap gap-2">
        {(
          [
            ['lost', `Lost Reports (${lostItems.length})`],
            ['found', `Found Reports (${foundItems.length})`],
            ['matches', `Potential Matches (${matches.length})`],
            ['recovered', `Recovered Items (${recoveredItems.length})`]
          ] as [TabKey, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === key
                ? 'bg-navy-900 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={loadAll} />
      ) : (
        <>
          {tab === 'lost' && renderReportCards(lostItems, 'lost')}
          {tab === 'found' && renderReportCards(foundItems, 'found')}
          {tab === 'matches' &&
            (matches.length === 0 ? (
              <EmptyState
                title="No matches yet"
                description="Potential AI matches connected to your reports will appear here."
              />
            ) : (
              <div className="space-y-3">
                {matches.map((m) => (
                  <Card key={m.id} className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-navy-900">
                          {m.lostItem?.itemName || m.foundItem?.itemName}
                        </h3>
                        <StatusBadge status={m.verificationStatus} />
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Estimated Similarity: {m.similarityScore}% · {m.locationCompatibility}
                      </p>
                    </div>
                    <Link to={`/verifications/${m.id}`}>
                      <Button size="sm">Track Recovery</Button>
                    </Link>
                  </Card>
                ))}
              </div>
            ))}
          {tab === 'recovered' &&
            (recoveredItems.length === 0 ? (
              <EmptyState
                title="No recovered items yet"
                description="Items marked recovered after human handover confirmation will appear here."
              />
            ) : (
              <div className="space-y-3">
                {recoveredItems.map((item) => (
                  <Card key={item.id} className="flex items-center justify-between p-5">
                    <div>
                      <h3 className="font-bold text-navy-900">{item.itemName}</h3>
                      <p className="text-xs text-slate-500">
                        {item.type === 'lost' ? 'Lost Report' : 'Found Report'} · {item.location}
                      </p>
                    </div>
                    <StatusBadge status="recovered" />
                  </Card>
                ))}
              </div>
            ))}
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Report Permanently"
        message={`Are you sure you want to permanently delete "${deleteTarget?.name}"? Any uploaded image will also be removed from Firebase Storage.`}
        confirmLabel="Delete Report"
        loading={busy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}
