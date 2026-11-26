import type { IssueCategory, IssuePriority, IssueStatus } from '../types/qalafix.ts';

export const CATEGORY_STYLE: Record<
  IssueCategory,
  { color: string; bgHex: string; symbol: string }
> = {
  roads: { color: '#D97706', bgHex: '#FEF3C7', symbol: 'R' },
  lighting: { color: '#0284C7', bgHex: '#E0F2FE', symbol: 'L' },
  sidewalks: { color: '#0D9488', bgHex: '#CCFBF1', symbol: 'S' },
  cleanliness: { color: '#16A34A', bgHex: '#DCFCE7', symbol: 'C' },
  safety: { color: '#DC2626', bgHex: '#FEE2E2', symbol: '!' },
  public_spaces: { color: '#2563EB', bgHex: '#DBEAFE', symbol: 'P' },
  other: { color: '#475569', bgHex: '#F1F5F9', symbol: '?' },
};

export const STATUS_DOT_COLOR: Record<IssueStatus, string> = {
  detected: 'bg-amber-500',
  under_review: 'bg-sky-500',
  accepted: 'bg-indigo-600',
  in_progress: 'bg-teal-600',
  resolved: 'bg-emerald-600',
  rejected: 'bg-rose-600',
};

export const STATUS_TEXT_COLOR: Record<IssueStatus, string> = {
  detected: 'text-amber-700',
  under_review: 'text-sky-700',
  accepted: 'text-indigo-700',
  in_progress: 'text-teal-700',
  resolved: 'text-emerald-700',
  rejected: 'text-rose-700',
};

export const PRIORITY_TEXT_COLOR: Record<IssuePriority, string> = {
  low: 'text-slate-600',
  medium: 'text-amber-700',
  high: 'text-orange-700',
  critical: 'text-rose-700',
};

export const TIMELINE_ORDER: IssueStatus[] = [
  'detected',
  'under_review',
  'accepted',
  'in_progress',
  'resolved',
];

export function formatDateRu(isoOrSqlite: string): string {
  if (!isoOrSqlite) return '';
  const normalized = isoOrSqlite.includes('T')
    ? isoOrSqlite
    : isoOrSqlite.replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return isoOrSqlite.slice(0, 10);
  return d.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
