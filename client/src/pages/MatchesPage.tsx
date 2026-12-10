import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Clock,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  XCircle
} from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState, ErrorState } from '../components/ui/EmptyState';
import { CardSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../lib/api';
import { ITEM_CATEGORIES, MatchItemView } from '../types';

export function MatchesPage() {
  const { showToast } = useToast();
  const [matches, setMatches] = useState<MatchItemView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [sort, setSort] = useState<'similarity' | 'newest'>('similarity');
  const [category, setCategory] = useState('');
  const [locationInput, setLocationInput] = useState('');
  const [debouncedLocation, setDebouncedLocation] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('');

  const [dismissTarget, setDismissTarget] = useState<MatchItemView | null>(null);
  const [dismissing, setDismissing] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedLocation(locationInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [locationInput]);

  const loadMatches = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ sort });
      if (category) params.set('category', category);
      if (debouncedLocation) params.set('location', debouncedLocation);
      if (verificationStatus) params.set('verificationStatus', verificationStatus);
      const data = await apiRequest<MatchItemView[]>(`/matches?${params.toString()}`);
      setMatches(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load AI matches.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatches();
  }, [sort, category, debouncedLocation, verificationStatus]);

  const handleConfirmDismiss = async () => {
    if (!dismissTarget) return;
    setDismissing(true);
    try {
      await apiRequest(`/matches/${dismissTarget.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'dismissed' })
      });
      setDismissTarget(null);
      showToast({
        title: 'Match rejected',
        message: 'This candidate match was dismissed. Your report remains open.',
        variant: 'info'
      });
      await loadMatches();
    } catch (err) {
      showToast({
        title: 'Action failed',
        message: err instanceof Error ? err.message : 'Could not reject match.',
        variant: 'error'
      });
    } finally {
      setDismissing(false);
    }
  };

  return (
    <AppLayout
      title="AI Matches"
      subtitle="Review potential lost-and-found matches ranked by weighted AI similarity estimates"
    >
      {/* Transparency Disclaimer */}
      <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-slate-700">
        <strong>Transparency Notice:</strong> AI similarity scores are automated{' '}
        <strong>estimates</strong> based on characteristics (30%), description (25%),
        visual attributes (20%), location (15%), and time (10%). They are{' '}
        <strong>never proof of ownership</strong>. Always complete ownership
        verification and human confirmation before handover.
      </div>

      {/* Filters */}
      <Card className="mb-6 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <SlidersHorizontal className="h-4 w-4" />
            Filters:
          </div>

          <select
            aria-label="Sort matches"
            value={sort}
            onChange={(e) => setSort(e.target.value as 'similarity' | 'newest')}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="similarity">Highest similarity</option>
            <option value="newest">Newest matches</option>
          </select>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="">All categories</option>
            {ITEM_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <input
            type="search"
            aria-label="Filter by location"
            value={locationInput}
            onChange={(e) => setLocationInput(e.target.value)}
            placeholder="Filter location..."
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          />

          <select
            aria-label="Filter by verification status"
            value={verificationStatus}
            onChange={(e) => setVerificationStatus(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="">All verification statuses</option>
            <option value="awaiting_owner">Verification Pending</option>
            <option value="submitted">Submitted</option>
            <option value="needs_human_review">Needs Review</option>
            <option value="owner_verified">Ownership Verified</option>
            <option value="rejected">Match Rejected</option>
            <option value="handover_confirmed">Recovered</option>
          </select>
        </div>
      </Card>

      {loading ? (
        <div className="space-y-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={loadMatches} />
      ) : matches.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="No matches found for these filters"
          description="Submit a lost or found item report or broaden your filter criteria to see candidate matches."
        />
      ) : (
        <div className="space-y-5">
          {matches.map((match) => (
            <Card key={match.id} className="overflow-hidden p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="blue" icon={<Sparkles className="h-3 w-3" />}>
                    AI Estimate: {match.similarityScore}% Confidence
                  </Badge>
                  <StatusBadge status={match.status} />
                  <StatusBadge status={match.verificationStatus} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {match.status !== 'dismissed' && match.status !== 'handed_over' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<XCircle className="h-4 w-4 text-rose-600" />}
                      onClick={() => setDismissTarget(match)}
                    >
                      Reject Match
                    </Button>
                  )}
                  <Link to={`/verifications/${match.id}`}>
                    <Button size="sm" icon={<ShieldCheck className="h-4 w-4" />}>
                      Verification Workflow
                    </Button>
                  </Link>
                </div>
              </div>

              {/* Lost vs Found Side-by-Side */}
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600">
                    Lost Report ({match.lostItemId.slice(0, 8)}…)
                  </span>
                  <h3 className="mt-1 text-base font-bold text-navy-900">
                    {match.lostItem?.itemName ?? 'Lost Item'}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    {match.lostItem?.description}
                  </p>
                  {match.lostItem?.imageURL && (
                    <img
                      src={match.lostItem.imageURL}
                      alt={`Lost ${match.lostItem.itemName}`}
                      loading="lazy"
                      className="mt-3 h-36 w-full rounded-lg object-cover"
                    />
                  )}
                  <p className="mt-2 text-xs text-slate-500">
                    Location: {match.lostItem?.location}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                    Found Report ({match.foundItemId.slice(0, 8)}…)
                  </span>
                  <h3 className="mt-1 text-base font-bold text-navy-900">
                    {match.foundItem?.itemName ?? 'Found Item'}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    {match.foundItem?.description}
                  </p>
                  {match.foundItem?.imageURL && (
                    <img
                      src={match.foundItem.imageURL}
                      alt={`Found ${match.foundItem.itemName}`}
                      loading="lazy"
                      className="mt-3 h-36 w-full rounded-lg object-cover"
                    />
                  )}
                  <p className="mt-2 text-xs text-slate-500">
                    Found at: {match.foundItem?.location} · Safe handover:{' '}
                    {match.foundItem?.safeHandoverLocation ?? 'Campus Help Desk'}
                  </p>
                </div>
              </div>

              {/* Explainability, Similarities, Differences & Next Action */}
              <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                {match.explanation && (
                  <p className="text-xs leading-relaxed text-slate-700">
                    <strong>Matching Explanation:</strong> {match.explanation}
                  </p>
                )}

                <div className="flex flex-wrap gap-4 text-xs text-slate-600">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-electric-600" />
                    {match.locationCompatibility}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-electric-600" />
                    {match.timeCompatibility}
                  </span>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                    Relevant Similarities
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {match.matchingReasons.map((reason) => (
                      <Badge key={reason} tone="emerald">
                        {reason}
                      </Badge>
                    ))}
                  </div>
                </div>

                {match.potentialDifferences && match.potentialDifferences.length > 0 && (
                  <div>
                    <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-amber-700">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Potential Differences
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {match.potentialDifferences.map((diff) => (
                        <Badge key={diff} tone="amber">
                          {diff}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {match.recommendedNextAction && (
                  <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <strong>Recommended Next Action:</strong> {match.recommendedNextAction}
                  </p>
                )}

                <p className="text-[11px] text-slate-500">
                  {match.scoreBreakdown.imageMethodNote}
                </p>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(dismissTarget)}
        title="Reject Candidate Match"
        message="Are you sure this candidate does not match your item? Rejecting marks it dismissed and keeps your report open for future matches."
        confirmLabel="Yes, Reject Match"
        loading={dismissing}
        onConfirm={handleConfirmDismiss}
        onCancel={() => setDismissTarget(null)}
      />
    </AppLayout>
  );
}
