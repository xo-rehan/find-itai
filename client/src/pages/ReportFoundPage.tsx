import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ImageUploadField } from '../components/ui/ImageUploadField';
import { useToast } from '../contexts/ToastContext';
import { apiRequest } from '../lib/api';
import { ITEM_CATEGORIES, ItemCategory, ItemReport } from '../types';

interface FoundSubmitResponse {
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

export function ReportFoundPage() {
  const { showToast } = useToast();

  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<ItemCategory>('electronics');
  const [description, setDescription] = useState('');
  const [foundDate, setFoundDate] = useState('');
  const [foundTime, setFoundTime] = useState('');
  const [location, setLocation] = useState('');
  const [safeHandoverLocation, setSafeHandoverLocation] = useState(
    'Campus Security / Main Help Desk'
  );
  const [brand, setBrand] = useState('');
  const [colour, setColour] = useState('');
  const [characteristics, setCharacteristics] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<FoundSubmitResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (itemName.trim().length < 2) {
      setError('Please enter the item name.');
      return;
    }
    if (description.trim().length < 10) {
      setError('Please provide a clear non-sensitive description (at least 10 characters).');
      return;
    }
    if (!foundDate || !location.trim()) {
      setError('Found date and found location are required.');
      return;
    }

    const foundAtIso = new Date(`${foundDate}T${foundTime || '12:00'}:00`).toISOString();

    const formData = new FormData();
    formData.append('itemName', itemName.trim());
    formData.append('category', category);
    formData.append('description', description.trim());
    formData.append('foundAt', foundAtIso);
    formData.append('location', location.trim());
    formData.append('safeHandoverLocation', safeHandoverLocation.trim());
    formData.append('brand', brand.trim());
    formData.append('colour', colour.trim());
    formData.append('characteristics', characteristics.trim());
    formData.append('additionalNotes', additionalNotes.trim());
    if (photo) {
      formData.append('image', photo);
    }

    setSubmitting(true);
    try {
      const data = await apiRequest<FoundSubmitResponse>('/items/found', {
        method: 'POST',
        body: formData,
        isFormData: true
      });
      setResult(data);
      showToast({
        title: 'Found item logged',
        message: `Evaluated ${data.pipelineTrace.matching.candidatesEvaluated} lost reports and created ${data.matches.length} candidate match(es).`,
        variant: 'success'
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit found item report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout
      title="Report Found Item"
      subtitle="Log a found item safely — avoid sharing sensitive serial numbers or ID digits publicly"
    >
      {result ? (
        <Card className="p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-navy-900">
                Found Report Saved &amp; Matched
              </h2>
              <p className="text-sm text-slate-600">
                Thank you for helping return <strong>{result.item.itemName}</strong>.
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
            <div className="mt-5 rounded-2xl border border-electric-200 bg-electric-50/40 p-5">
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
            </div>
          )}

          <div className="mt-6">
            <h3 className="text-base font-bold text-navy-900">
              Candidate Lost Reports ({result.matches.length})
            </h3>
            {result.matches.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">
                No matching lost reports right now. We will notify you if an owner files a
                matching report.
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
                        Estimated Similarity: {m.similarityScore}% (AI estimate)
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        {m.matchingReasons.join(' · ')}
                      </p>
                    </div>
                    <Link to={`/verifications/${m.id}`}>
                      <Button size="sm">Track Verification</Button>
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 flex gap-3">
            <Link to="/matches">
              <Button>View AI Matches</Button>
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
              Report Another Found Item
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="p-6 sm:p-8">
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-slate-700">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-electric-600" />
            <p>
              <strong>Privacy Tip:</strong> Do not include full ID numbers, PINs, or
              hidden contents in the public description. Use the private verification
              notes field below so our Verification Agent can test claimants safely.
            </p>
          </div>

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
                <label htmlFor="found-name" className="block text-sm font-medium text-slate-700">
                  Item Name *
                </label>
                <input
                  id="found-name"
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g., Blue Hydro Flask Bottle"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="found-category" className="block text-sm font-medium text-slate-700">
                  Category *
                </label>
                <select
                  id="found-category"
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
              <label htmlFor="found-desc" className="block text-sm font-medium text-slate-700">
                General Description (omit sensitive identifiers) *
              </label>
              <textarea
                id="found-desc"
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe exterior appearance and general condition without disclosing private contents..."
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
              />
            </div>

            <ImageUploadField file={photo} onChange={setPhoto} />

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label htmlFor="found-date" className="block text-sm font-medium text-slate-700">
                  Found Date *
                </label>
                <input
                  id="found-date"
                  type="date"
                  required
                  value={foundDate}
                  onChange={(e) => setFoundDate(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="found-time" className="block text-sm font-medium text-slate-700">
                  Found Time
                </label>
                <input
                  id="found-time"
                  type="time"
                  value={foundTime}
                  onChange={(e) => setFoundTime(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="found-loc" className="block text-sm font-medium text-slate-700">
                  Found Location *
                </label>
                <input
                  id="found-loc"
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Science Quad Bench"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="found-handover" className="block text-sm font-medium text-slate-700">
                  Safe Handover Location
                </label>
                <input
                  id="found-handover"
                  type="text"
                  value={safeHandoverLocation}
                  onChange={(e) => setSafeHandoverLocation(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              <div>
                <label htmlFor="found-brand" className="block text-sm font-medium text-slate-700">
                  Brand
                </label>
                <input
                  id="found-brand"
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="found-colour" className="block text-sm font-medium text-slate-700">
                  Colour
                </label>
                <input
                  id="found-colour"
                  type="text"
                  value={colour}
                  onChange={(e) => setColour(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="found-chars" className="block text-sm font-medium text-slate-700">
                  Distinctive Characteristics
                </label>
                <input
                  id="found-chars"
                  type="text"
                  value={characteristics}
                  onChange={(e) => setCharacteristics(e.target.value)}
                  placeholder="Comma-separated features"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="found-notes" className="block text-sm font-medium text-slate-700">
                Private Verification Notes (kept hidden from public listings)
              </label>
              <textarea
                id="found-notes"
                rows={2}
                value={additionalNotes}
                onChange={(e) => setAdditionalNotes(e.target.value)}
                placeholder="Details only the true owner would know (e.g., lockscreen photo, card inside, engraving)..."
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-electric-600 focus:outline-none"
              />
            </div>

            <Button type="submit" size="lg" loading={submitting}>
              Submit Found Report &amp; Run AI Matching
            </Button>
          </form>
        </Card>
      )}
    </AppLayout>
  );
}
