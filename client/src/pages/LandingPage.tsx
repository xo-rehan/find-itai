import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BellRing,
  Bot,
  CheckCircle2,
  ChevronDown,
  Eye,
  FileSearch,
  Lock,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Users
} from 'lucide-react';
import { Navbar, BrandLogo } from '../components/layout/Navbar';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { apiRequest } from '../lib/api';
import { PlatformStats } from '../types';

const SAMPLE_TESTIMONIALS = [
  {
    quote:
      'Sample Scenario: A student lost a matte-black laptop sleeve near the Engineering Library. Detection Agent extracted sticker cues and matched a found report within minutes.',
    author: 'Aarav M.',
    role: 'Campus Sample Scenario (Illustrative)'
  },
  {
    quote:
      'Sample Scenario: A conference attendee turned in a badge wallet at Hall B. Verification Agent asked two private content questions before safe security desk handover.',
    author: 'Priya S.',
    role: 'Event Sample Scenario (Illustrative)'
  },
  {
    quote:
      'Sample Scenario: Campus security reviewed flagged low-confidence claims in the Admin Console, preventing false handovers while speeding up verified returns.',
    author: 'Campus Desk Lead',
    role: 'Operations Sample Scenario (Illustrative)'
  }
];

const FAQS = [
  {
    q: 'Are AI similarity scores proof of ownership?',
    a: 'No. All AI similarity scores and verification assessments are advisory estimates only. Ownership verification questions and final human confirmation by the finder or campus staff are always required before item handover.'
  },
  {
    q: 'Are private verification answers visible to the finder?',
    a: 'Never. Private ownership answers submitted by the claimant are strictly protected in Firestore and stripped from finder-facing API responses.'
  },
  {
    q: 'What happens if the Gemini API is temporarily unavailable?',
    a: 'FINDIT AI automatically switches to a transparent deterministic fallback engine using structured categories, brands, colours, characteristics, locations, and timestamps so reports and matching remain operational.'
  },
  {
    q: 'Can I edit or withdraw a report after submitting it?',
    a: 'Yes. From the My Reports workspace, you can update permitted details, change status, withdraw a report, or delete it permanently (which also removes uploaded photos from Storage).'
  }
];

export function LandingPage() {
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    apiRequest<PlatformStats>('/stats')
      .then(setStats)
      .catch(() => setStats(null));
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar />

      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-electric-600/20 blur-3xl"
        />
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="lg:col-span-7"
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-electric-500/40 bg-electric-500/15 px-3.5 py-1 text-xs font-semibold text-electric-100">
                <Sparkles className="h-3.5 w-3.5" />
                Autonomous Multi-Agent Lost &amp; Found Detective
              </span>
              <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
                Lost something?{' '}
                <span className="bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
                  Let AI find it.
                </span>
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                FINDIT AI connects lost-item reports with found-item submissions across
                universities, campuses, and large events using Gemini multimodal image
                understanding, explainable weighted matching, and privacy-first ownership
                verification.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link to="/report-lost">
                  <Button size="lg" className="w-full sm:w-auto" icon={<FileSearch className="h-5 w-5" />}>
                    Report Lost Item
                  </Button>
                </Link>
                <Link to="/report-found">
                  <Button
                    size="lg"
                    variant="outline"
                    className="w-full border-slate-600 bg-navy-800/80 text-white hover:bg-navy-700 sm:w-auto"
                    icon={<PackageCheck className="h-5 w-5" />}
                  >
                    Report Found Item
                  </Button>
                </Link>
              </div>
            </motion.div>

            {/* Right Problem/Solution Pipeline Preview */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-navy-700 bg-navy-800/70 p-6 shadow-2xl backdrop-blur">
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                  Coordinated AI-Agent Pipeline
                </p>
                <div className="mt-4 space-y-3">
                  {[
                    {
                      step: '01 · Detection Agent',
                      desc: 'Inspects uploaded photos via Gemini Vision to extract visible traits, colour, and brand.'
                    },
                    {
                      step: '02 · Matching Agent',
                      desc: 'Pre-filters candidates and computes explainable weighted similarity estimates.'
                    },
                    {
                      step: '03 · Verification Agent',
                      desc: 'Generates private item-specific questions to protect against false claims.'
                    },
                    {
                      step: '04 · Notification & Handover',
                      desc: 'Alerts both parties and enforces human confirmation before handover.'
                    }
                  ].map((node) => (
                    <div
                      key={node.step}
                      className="rounded-xl border border-navy-700/80 bg-navy-900/70 p-3.5"
                    >
                      <p className="text-sm font-semibold text-white">{node.step}</p>
                      <p className="mt-0.5 text-xs text-slate-300">{node.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* REAL DATABASE PLATFORM STATISTICS */}
      <section className="border-b border-slate-200 bg-white py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Live Platform Metrics
            </h2>
            <span className="text-xs text-slate-500">
              {stats?.databaseConnected
                ? 'Synced directly from Cloud Firestore records'
                : 'Awaiting live Firebase database connection'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              { label: 'Lost Reports', value: stats?.totalLostReports ?? 0 },
              { label: 'Found Reports', value: stats?.totalFoundReports ?? 0 },
              { label: 'AI Candidate Matches', value: stats?.totalMatches ?? 0 },
              { label: 'Confirmed Recoveries', value: stats?.totalRecovered ?? 0 }
            ].map((stat) => (
              <Card key={stat.label} className="p-5">
                <p className="text-2xl font-extrabold text-navy-900 sm:text-3xl">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-600 sm:text-sm">
                  {stat.label}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* PROBLEM & SOLUTION */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="p-7">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-600">
              The Problem
            </span>
            <h2 className="mt-2 text-2xl font-bold text-navy-900">
              Campus &amp; event lost-and-found desks are fragmented
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Reports sit in disconnected spreadsheets, chat groups, and physical bins.
              Vague descriptions fail keyword searches, and posting sensitive item details
              publicly risks fraudulent claims.
            </p>
          </Card>
          <Card className="border-electric-200 bg-gradient-to-br from-white to-electric-50/50 p-7">
            <span className="text-xs font-bold uppercase tracking-wider text-electric-600">
              The FINDIT AI Solution
            </span>
            <h2 className="mt-2 text-2xl font-bold text-navy-900">
              Structured multimodal detection + private verification
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              When a report is filed, specialized AI agents analyze visible image cues,
              narrow down candidates by category, compute transparent weighted scores, and
              verify ownership privately before human-confirmed handover.
            </p>
          </Card>
        </div>
      </section>

      {/* HOW IT WORKS & WEIGHTED MATCHING */}
      <section id="how-it-works" className="bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-extrabold text-navy-900">
              How FINDIT AI Works
            </h2>
            <p className="mt-2 text-slate-600">
              A transparent five-stage recovery workflow designed for high precision and
              zero guesswork.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                icon: Eye,
                title: '1. Multimodal Report Capture',
                desc: 'Upload a photo and item details. Detection Agent extracts visible brand, colour, and wear cues without inventing unobservable details.'
              },
              {
                icon: Bot,
                title: '2. Weighted AI Matching',
                desc: 'Matching Agent filters by category and scores Characteristics (30%), Description (25%), Visual Cues (20%), Location (15%), and Time (10%).'
              },
              {
                icon: ShieldCheck,
                title: '3. Private Verification & Handover',
                desc: 'Claimants answer targeted questions privately. Finders or campus admins always perform final human confirmation before handover.'
              }
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.title} className="p-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-electric-50 text-electric-600">
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-navy-900">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {item.desc}
                  </p>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* FEATURE CARDS */}
      <section id="ai-agents" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-3xl font-extrabold text-navy-900">
          Built for Real Campus Security &amp; Privacy
        </h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: Lock,
              title: 'Zero Private Answer Leaks',
              desc: 'Owner verification responses are restricted in Firestore rules and stripped from finder API payloads.'
            },
            {
              icon: Sparkles,
              title: 'Explainable Score Breakdown',
              desc: 'Every candidate match shows exact weight contributions and explicitly labels scores as AI estimates.'
            },
            {
              icon: BellRing,
              title: 'Deduplicated Notifications',
              desc: 'Notification Agent alerts owners and finders on matches, verification reviews, and handover updates.'
            },
            {
              icon: Users,
              title: 'Role-Based Admin Console',
              desc: 'Authorized staff can review flagged reports, inspect low-confidence verifications, and monitor logs.'
            },
            {
              icon: CheckCircle2,
              title: 'Human-in-the-Loop Handover',
              desc: 'AI never independently transfers ownership—human confirmation is enforced before marking recovered.'
            },
            {
              icon: ShieldCheck,
              title: 'Resilient Gemini Fallback',
              desc: 'If Gemini hits rate limits or outages, deterministic structured matching keeps workflows online.'
            }
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <Card key={feat.title} className="p-6">
                <Icon className="h-6 w-6 text-electric-600" />
                <h3 className="mt-3 text-base font-bold text-navy-900">{feat.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{feat.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* CLEARLY LABELED SAMPLE / DEMO TESTIMONIALS */}
      <section className="bg-navy-900 py-16 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                Sample / Demo Use Cases Only
              </span>
              <h2 className="mt-1 text-3xl font-extrabold">
                Illustrative Recovery Scenarios
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              Note: Sample scenarios for demonstration; live metrics appear above.
            </p>
          </div>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {SAMPLE_TESTIMONIALS.map((t) => (
              <div
                key={t.author}
                className="rounded-2xl border border-navy-700 bg-navy-800/80 p-6"
              >
                <p className="text-sm leading-relaxed text-slate-200">{t.quote}</p>
                <div className="mt-4 border-t border-navy-700 pt-3">
                  <p className="text-sm font-semibold text-white">{t.author}</p>
                  <p className="text-xs text-blue-300">{t.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ SECTION */}
      <section id="faq" className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-center text-3xl font-extrabold text-navy-900">
          Frequently Asked Questions
        </h2>
        <div className="mt-8 space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <Card key={item.q} className="overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between px-6 py-4 text-left font-semibold text-navy-900 hover:bg-slate-50"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-5 w-5 text-slate-500 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100 px-6 py-4 text-sm text-slate-600">
                    {item.a}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </section>

      {/* CTA BANNER */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-gradient-to-r from-electric-600 to-navy-900 p-8 text-white sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-bold">Ready to recover or return an item?</h2>
            <p className="mt-1 text-sm text-blue-100">
              Create your campus account in seconds and let FINDIT AI start matching.
            </p>
          </div>
          <Link to="/register">
            <Button
              size="lg"
              variant="secondary"
              className="bg-white text-navy-900 hover:bg-slate-100"
              icon={<ArrowRight className="h-4 w-4" />}
            >
              Launch FINDIT AI
            </Button>
          </Link>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-slate-200 bg-white py-10">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <BrandLogo />
          <div className="flex flex-wrap gap-6 text-sm text-slate-600">
            <Link to="/report-lost" className="hover:text-electric-600">
              Report Lost
            </Link>
            <Link to="/report-found" className="hover:text-electric-600">
              Report Found
            </Link>
            <Link to="/login" className="hover:text-electric-600">
              Sign In
            </Link>
            <a href="mailto:support@findit-ai.campus" className="hover:text-electric-600">
              support@findit-ai.campus
            </a>
          </div>
          <p className="text-xs text-slate-500">
            PROMPTWARS × NIAT_KKH Hackathon · FINDIT AI
          </p>
        </div>
      </footer>
    </div>
  );
}
