import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Flag,
  Search,
  ShieldCheck,
  XCircle
} from 'lucide-react';

type BadgeTone = 'blue' | 'emerald' | 'amber' | 'rose' | 'slate' | 'navy';

const TONE_CLASSES: Record<BadgeTone, string> = {
  blue: 'bg-blue-50 text-blue-800 border-blue-200',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  rose: 'bg-rose-50 text-rose-800 border-rose-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  navy: 'bg-navy-900 text-white border-navy-800'
};

export function Badge({
  children,
  tone = 'slate',
  icon,
  className = ''
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'open':
      return (
        <Badge tone="blue" icon={<Search className="h-3 w-3" />}>
          Open
        </Badge>
      );
    case 'matched':
    case 'potential':
      return (
        <Badge tone="amber" icon={<Eye className="h-3 w-3" />}>
          Potential Match
        </Badge>
      );
    case 'verifying':
    case 'awaiting_owner':
    case 'submitted':
    case 'pending':
      return (
        <Badge tone="blue" icon={<Clock className="h-3 w-3" />}>
          Verification Pending
        </Badge>
      );
    case 'needs_human_review':
      return (
        <Badge tone="amber" icon={<AlertTriangle className="h-3 w-3" />}>
          Needs Review
        </Badge>
      );
    case 'owner_verified':
    case 'confirmed':
      return (
        <Badge tone="emerald" icon={<ShieldCheck className="h-3 w-3" />}>
          Ownership Verified
        </Badge>
      );
    case 'recovered':
    case 'handed_over':
    case 'handover_confirmed':
      return (
        <Badge tone="emerald" icon={<CheckCircle2 className="h-3 w-3" />}>
          Recovered
        </Badge>
      );
    case 'flagged':
      return (
        <Badge tone="rose" icon={<Flag className="h-3 w-3" />}>
          Flagged
        </Badge>
      );
    case 'rejected':
    case 'dismissed':
      return (
        <Badge tone="rose" icon={<XCircle className="h-3 w-3" />}>
          Match Rejected
        </Badge>
      );
    case 'withdrawn':
      return (
        <Badge tone="slate" icon={<XCircle className="h-3 w-3" />}>
          Withdrawn
        </Badge>
      );
    default:
      return <Badge tone="slate">{status}</Badge>;
  }
}
