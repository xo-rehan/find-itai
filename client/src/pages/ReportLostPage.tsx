import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Sparkles, AlertCircle } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ImageUploadField } from '../components/ui/ImageUploadField';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../lib/api';
import { ITEM_CATEGORIES, ItemCategory, ItemReport } from '../types';

interface LostSubmitResponse {
  item: ItemReport;
  matches: Array<{
    id: string;
    similarityScore: number;
    matchingReasons: string[];
  }>;
  pipelineTrace: {
    detection: { status: string; usedGemini: boolean };
    matching: { candidatesEvaluated: number; matchesCreated: number };
  };
  storageWarning?: string;
}

export function ReportLostPage() {
  const { showToast } = useToast();

  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<ItemCategory>('electronics');
  const [description, setDescription] = useState('');
  const [lostDate, setLostDate] = useState('');
  const [lostTime, setLostTime] = useState('');
  const [location, setLocation] = useState('');
  const [brand, setBrand] = useState('');
  const [colour, setColour] = useState('');
  const [characteristics, setCharacteristics] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [preferEmail, setPreferEmail] = useState(true);
  const [preferInApp, setPreferInApp] = useState(true);
  const [phone, setPhone] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [progressStage, setProgressStage] = useState<string>('');
  const [result, setResult] = useState<LostSubmitResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (itemName.trim().length < 2) {
      setError('Please provide the item name (at least 2 characters).');
      return;
    }
    if (description.trim().length < 10) {
      setError('Please provide a detailed description (at least 10 characters).');
      return;
    }
    if (!lostDate || !location.trim()) {
      setError('Approximate lost date and location are required.');
      return;
    }

    const lostAtIso = new Date(`${lostDate}T${lostTime || '12:00'}:00`).toISOString();

    const formData = new FormData();
    formData.append('itemName', itemName.trim());
    formData.append('category', category);
    formData.append('description', description.trim());
    formData.append('lostAt', lostAtIso);
    formData.append('location', location.trim());
    formData.append('brand', brand.trim());
    formData.append('colour', colour.trim());
    formData.append('characteristics', characteristics.trim());
    formData.append('additionalNotes', additionalNotes.trim());
    formData.append(
      'contactPreferences',
      JSON.stringify({
        inApp: preferInApp,
        email: preferEmail,
        phone: phone.trim() || undefined
      })
    );
    if (photo) {
      formData.append('image', photo);
    }

    setSubmitting(true);
    setProgressStage('Saving report, uploading image, and running AI Detection & Matching agents...');
    try {
      const data = await apiRequest<LostSubmitResponse>('/items/lost', {
        method: 'POST',
        body: formData,
        isFormData: true
      });
      setResult(data);
      showToast({
        title: 'Lost item report submitted',
        message: `AI pipeline evaluated ${data.pipelineTrace.matching.candidatesEvaluated} candidates and found ${data.matches.length} potential match(es).`,
        variant: 'success'
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit lost report.');
    } finally {
      setSubmitting(false);
      setProgressStage('');
    }
  };

  return (
    <AppLayout
      title="Report Lost Item"
      subtitle="Submit details and an optional photo so FINDIT AI agents can search for matches"
    >
      {result ? (
        <Card className="p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-navy-900">
                Report Saved &amp; Analyzed
              </h2>
              <p className="text-sm text-slate-600">
                Item: <strong>{result.item.itemName}</strong>
              </p>
            </div>
          </div>

          {result.storageWarning && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900"
            >
              <strong>Storage Notice:</strong> {result.storageWarning}
            </div>
          )}

          {result.item.imageAnalysis && (
            <div className="mt-6 rounded-2xl border border-electric-200 bg-electric-50/40 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
                  <Sparkles className="h-4 w-4 text-electric-600" />
                  AI Detection Agent Summary
                </h3>
                <Badge tone={result.item.imageAnalysis.usedGemini ? 'blue' : 'slate'}>
                  {result.item.imageAnalysis.usedGemini
                    ? 'Gemini Multimodal Analysis'
                    : 'Structured Fallback Analysis'}
                </Badge>
              </div>
              <p className="mt-2 text-sm text-slate-700">
                {result.item.imageAnalysis.summary}
              </p>
              {result.item.imageAnalysis.fallbackReason && (
                <p className="mt-1 text-xs text-slate-500">
                  Note: {result.item.imageAnalysis.fallbackReason}
                </p>
              )}
              {result.item.imageAnalysis.visibleCharacteristics.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {result.item.imageAnalysis.visibleCharacteristics.map((c) => (
                    <Badge key={c} tone="slate">
                      {c}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="mt-6">
            <h3 className="text-base font-bold text-navy-900">
              Potential Matches Found ({result.matches.length})
            </h3>
            {result.matches.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">
                No matching found reports exist yet. As soon as a matching item is
                reported, FINDIT AI will notify you automatically.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {result.matches.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-semibold text-navy-900">
                        Estimated Similarity: {m.similarityScore}% (AI estimate — not proof of ownership)
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        {m.matchingReasons.join(' · ')}
                      </p>
                    </div>
                    <Link to={`/verifications/${m.id}`}>
                      <Button size="sm">Verify Ownership</Button>
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/matches">
              <Button>View All Matches</Button>
            </Link>
            <Button
              variant="outline"
              onClick={() => {
                setResult(null);
                setItemName('');
                setDescription('');
                setPhoto(null);
              }}
            >
              Submit Another Report
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="p-6 sm:p-8">
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="lost-name" className="block text-sm font-medium text-slate-700">
                  Item Name *
                </label>
                <input
                  id="lost-name"
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g., Space Grey MacBook Pro 14"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="lost-category" className="block text-sm font-medium text-slate-700">
                  Category *
                </label>
                <select
                  id="lost-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ItemCategory)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                >
                  {ITEM_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="lost-desc" className="block text-sm font-medium text-slate-700">
                Detailed Description *
              </label>
              <textarea
                id="lost-desc"
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe appearance, sleeve/case, scratches, stickers, or what was inside..."
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
              />
            </div>

            <ImageUploadField file={photo} onChange={setPhoto} />

            <div className="grid gap-5 sm:grid-cols-3">
              <div>
                <label htmlFor="lost-date" className="block text-sm font-medium text-slate-700">
                  Approximate Lost Date *
                </label>
                <input
                  id="lost-date"
                  type="date"
                  required
                  value={lostDate}
                  onChange={(e) => setLostDate(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="lost-time" className="block text-sm font-medium text-slate-700">
                  Approximate Time
                </label>
                <input
                  id="lost-time"
                  type="time"
                  value={lostTime}
                  onChange={(e) => setLostTime(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="lost-location" className="block text-sm font-medium text-slate-700">
                  Last Seen Location *
                </label>
                <input
                  id="lost-location"
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Central Library 2nd Floor"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              <div>
                <label htmlFor="lost-brand" className="block text-sm font-medium text-slate-700">
                  Brand (if applicable)
                </label>
                <input
                  id="lost-brand"
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g., Apple, Dell, Samsonite"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="lost-colour" className="block text-sm font-medium text-slate-700">
                  Primary Colour
                </label>
                <input
                  id="lost-colour"
                  type="text"
                  value={colour}
                  onChange={(e) => setColour(e.target.value)}
                  placeholder="e.g., Matte Black, Navy Blue"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="lost-chars" className="block text-sm font-medium text-slate-700">
                  Distinctive Characteristics (comma-separated)
                </label>
                <input
                  id="lost-chars"
                  type="text"
                  value={characteristics}
                  onChange={(e) => setCharacteristics(e.target.value)}
                  placeholder="e.g., NASA sticker, cracked corner, silver keychain"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="lost-notes" className="block text-sm font-medium text-slate-700">
                Additional Private Notes (used only for verification)
              </label>
              <textarea
                id="lost-notes"
                rows={2}
                value={additionalNotes}
                onChange={(e) => setAdditionalNotes(e.target.value)}
                placeholder="Optional hidden details that help prove ownership..."
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-semibold text-slate-800">Contact Preferences</p>
              <div className="mt-3 flex flex-wrap gap-6 text-sm text-slate-700">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={preferInApp}
                    onChange={(e) => setPreferInApp(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-electric-600"
                  />
                  In-app notifications
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={preferEmail}
                    onChange={(e) => setPreferEmail(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-electric-600"
                  />
                  Email alerts
                </label>
                <input
                  type="tel"
                  aria-label="Optional phone number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Optional phone (kept private)"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </div>

            {submitting && progressStage && (
              <div className="rounded-xl border border-electric-200 bg-electric-50 p-3 text-sm text-electric-900">
                {progressStage}
              </div>
            )}

            <Button type="submit" size="lg" loading={submitting}>
              Submit Lost Report &amp; Run AI Matching
            </Button>
          </form>
        </Card>
      )}
    </AppLayout>
  );
}
