import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Badge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ErrorState } from '../components/ui/EmptyState';
import { CardSkeleton } from '../components/ui/Skeleton';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../lib/api';
import { MatchItemView, VerificationRecord } from '../types';

export function VerificationPage() {
  const { matchId } = useParams<{ matchId: string }>();
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [match, setMatch] = useState<MatchItemView | null>(null);
  const [verification, setVerification] = useState<VerificationRecord | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    if (!matchId) return;
    setLoading(true);
    setError(null);
    try {
      const [mData, vData] = await Promise.all([
        apiRequest<MatchItemView>(`/matches/${matchId}`),
        apiRequest<VerificationRecord>(`/verifications/${matchId}`)
      ]);
      setMatch(mData);
      setVerification(vData);

      if (vData.privateAnswers) {
        const prefill: Record<string, string> = {};
        for (const a of vData.privateAnswers) {
          prefill[a.questionId] = a.answer;
        }
        setAnswers(prefill);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load verification workflow.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [matchId]);

  const isOwner = Boolean(profile && verification && profile.uid === verification.ownerUserId);
  const isFinder = Boolean(profile && verification && profile.uid === verification.finderUserId);
  const isAdmin = profile?.role === 'admin';

  const handleSubmitAnswers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verification || !matchId) return;

    const payloadAnswers = verification.questions.map((q) => ({
      questionId: q.id,
      answer: (answers[q.id] ?? '').trim()
    }));

    if (payloadAnswers.some((a) => a.answer.length < 2)) {
      showToast({
        title: 'Incomplete answers',
        message: 'Please answer every verification question with meaningful detail.',
        variant: 'error'
      });
      return;
    }

    setSubmitting(true);
    try {
      const updated = await apiRequest<VerificationRecord>('/verifications', {
        method: 'POST',
        body: JSON.stringify({ matchId, answers: payloadAnswers })
      });
      setVerification(updated);
      showToast({
        title: 'Private answers submitted',
        message: 'Verification assessment updated. Human confirmation is required before handover.',
        variant: 'success'
      });
    } catch (err) {
      showToast({
        title: 'Submission failed',
        message: err instanceof Error ? err.message : 'Could not submit answers.',
        variant: 'error'
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmHandover = async () => {
    if (!verification) return;
    setSubmitting(true);
    try {
      const updated = await apiRequest<VerificationRecord>(
        `/verifications/${verification.id}/confirm-handover`,
        { method: 'POST' }
      );
      setVerification(updated);
      setConfirmOpen(false);
      showToast({
        title: 'Handover confirmed',
        message: 'Both reports and match are now marked as recovered.',
        variant: 'success'
      });
    } catch (err) {
      showToast({
        title: 'Confirmation failed',
        message: err instanceof Error ? err.message : 'Could not confirm handover.',
        variant: 'error'
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout
      title="Ownership Verification"
      subtitle="Privacy-preserving verification questions and human-confirmed item handover"
    >
      <div className="mb-4">
        <Link to="/matches" className="text-xs font-semibold text-electric-600 hover:underline">
          &larr; Back to AI Matches
        </Link>
      </div>

      {loading ? (
        <div className="space-y-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : error || !verification ? (
        <ErrorState
          message={error ?? 'Verification record was not found.'}
          onRetry={loadData}
        />
      ) : (
        <div className="space-y-6">
          {/* Header summary */}
          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-navy-900">
                  {match?.lostItem?.itemName ?? 'Item Verification'}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Safe Handover Location:{' '}
                  <strong>
                    {match?.foundItem?.safeHandoverLocation ?? 'Campus Help Desk'}
                  </strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {match && (
                  <Badge tone="blue">
                    AI Estimate: {match.similarityScore}%
                  </Badge>
                )}
                <StatusBadge status={verification.status} />
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                <strong>Human Confirmation Policy:</strong> AI never independently
                declares ownership proven or authorizes item transfer. Private answers are
                hidden from the finder, and the finder or an authorized administrator must
                confirm physical handover.
              </p>
            </div>
          </Card>

          {/* Owner Question Form */}
          <Card className="p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <Lock className="h-4 w-4 text-electric-600" />
                Ownership Questions
              </h3>
              {verification.privateAnswersRedacted && (
                <Badge tone="emerald" icon={<ShieldCheck className="h-3 w-3" />}>
                  Owner answers privately protected
                </Badge>
              )}
            </div>

            {isOwner && verification.status !== 'handover_confirmed' ? (
              <form onSubmit={handleSubmitAnswers} className="mt-4 space-y-4">
                {verification.questions.map((q, idx) => (
                  <div key={q.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <label
                      htmlFor={`q-${q.id}`}
                      className="block text-sm font-semibold text-navy-900"
                    >
                      {idx + 1}. {q.prompt}
                    </label>
                    {q.hint && <p className="mt-0.5 text-xs text-slate-500">Hint: {q.hint}</p>}
                    <textarea
                      id={`q-${q.id}`}
                      rows={2}
                      required
                      value={answers[q.id] ?? ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Enter your private answer (never shared directly with finder)..."
                      className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-electric-600 focus:outline-none"
                    />
                  </div>
                ))}
                <Button type="submit" loading={submitting}>
                  Submit Private Verification Answers
                </Button>
              </form>
            ) : (
              <div className="mt-4 space-y-3">
                {verification.questions.map((q, idx) => (
                  <div key={q.id} className="rounded-xl border border-slate-200 p-3.5">
                    <p className="text-sm font-medium text-slate-800">
                      {idx + 1}. {q.prompt}
                    </p>
                  </div>
                ))}
                {isFinder && (
                  <p className="text-xs text-slate-500">
                    For security, the claimant&apos;s raw answers are hidden from finders.
                    Review the AI verification assessment below or escalate to an admin
                    before confirming handover.
                  </p>
                )}
              </div>
            )}
          </Card>

          {/* AI Assessment & Attempts */}
          {verification.assessment && (
            <Card className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
                  <Sparkles className="h-4 w-4 text-electric-600" />
                  Verification Assessment (AI Estimate)
                </h3>
                <Badge tone="blue">
                  Score: {verification.assessment.score}% · {verification.assessment.confidence} confidence
                </Badge>
              </div>
              <p className="mt-2 text-sm text-slate-700">
                {verification.assessment.summary}
              </p>
              {verification.assessment.inconsistencies.length > 0 && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <p className="font-semibold">Flagged Considerations / Inconsistencies:</p>
                  <ul className="mt-1 list-disc pl-4">
                    {verification.assessment.inconsistencies.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="mt-3 text-[11px] text-slate-500">
                {verification.assessment.disclaimer}
              </p>

              {verification.attempts.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="text-xs font-semibold text-slate-600">
                    Recorded Verification Attempts ({verification.attempts.length})
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {verification.attempts.map((a, idx) => (
                      <p key={idx} className="text-xs text-slate-500">
                        Attempt #{idx + 1} · {new Date(a.attemptedAt).toLocaleString()} ·
                        Estimate: {a.assessmentScore}% ({a.recommendation.replace(/_/g, ' ')})
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          )}

          {/* Mandatory Human Confirmation Action */}
          {(isFinder || isAdmin) && verification.status !== 'handover_confirmed' && (
            <Card className="border-emerald-200 bg-emerald-50/40 p-6">
              <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                Human Confirmation Before Handover
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Only click below once you have verified the claimant in person (or via
                campus desk ID check) and completed the physical item return.
              </p>
              <Button
                className="mt-4"
                onClick={() => setConfirmOpen(true)}
                loading={submitting}
              >
                Confirm Physical Handover Complete
              </Button>
            </Card>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        variant="primary"
        title="Confirm Item Handover"
        message="Are you sure the rightful owner has been verified in person and the item has been handed over? This marks the case as recovered."
        confirmLabel="Yes, Mark Recovered"
        loading={submitting}
        onConfirm={handleConfirmHandover}
        onCancel={() => setConfirmOpen(false)}
      />
    </AppLayout>
  );
}
