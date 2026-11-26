import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Info,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { CityMap } from './CityMap.tsx';
import type {
  AnalyticsOverview,
  IssueCategory,
  IssueRecord,
  IssueStatus,
} from '../types/qalafix.ts';
import { CATEGORY_STYLE } from '../utils/issueStyles.ts';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  referencedIssues?: IssueRecord[];
  error?: boolean;
}

const SAMPLE_QUESTIONS = [
  'Какие проблемы есть на улице Абая?',
  'Сколько проблем с освещением в Бостандыкском районе?',
  'Какие проблемы ещё не решены?',
  'Какие обращения находятся на проверке?',
];

export const AnalyticsDashboardView: React.FC = () => {
  const { t, lang, issues, setSelectedIssueId } = useApp();

  const [city, setCity] = useState('all');
  const [district, setDistrict] = useState('all');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const [aiInsights, setAiInsights] = useState<{
    summary: string;
    insights: string[];
  } | null>(null);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [insightsError, setInsightsError] = useState('');

  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [askingAi, setAskingAi] = useState(false);

  const uniqueCities = Array.from(new Set(issues.map((i) => i.city)));
  const uniqueDistricts = Array.from(new Set(issues.map((i) => i.district)));

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (city !== 'all') params.set('city', city);
      if (district !== 'all') params.set('district', district);
      if (category !== 'all') params.set('category', category);
      if (status !== 'all') params.set('status', status);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const res = await fetch(`/api/analytics?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setOverview(data.overview);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, [city, district, category, status, dateFrom, dateTo]);

  const handleGenerateInsights = async () => {
    setLoadingInsights(true);
    setInsightsError('');
    try {
      const res = await fetch('/api/ai/analytics-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang,
          filters: { city, district, category, status, dateFrom, dateTo },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setInsightsError(data.message || data.error || t.common.errorGeneric);
        return;
      }
      setAiInsights({ summary: data.summary, insights: data.insights || [] });
    } catch {
      setInsightsError(t.common.errorGeneric);
    } finally {
      setLoadingInsights(false);
    }
  };

  const sendAssistantQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || askingAi) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    setAskingAi(true);

    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed, lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChatMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: data.message || data.error || t.common.errorGeneric,
            error: true,
          },
        ]);
        return;
      }
      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer,
          referencedIssues: data.referencedIssues || [],
        },
      ]);
    } catch {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: t.common.errorGeneric,
          error: true,
        },
      ]);
    } finally {
      setAskingAi(false);
    }
  };

  const resetFilters = () => {
    setCity('all');
    setDistrict('all');
    setCategory('all');
    setStatus('all');
    setDateFrom('');
    setDateTo('');
  };

  const filteredIssuesForHeatmap = issues.filter((item) => {
    if (city !== 'all' && item.city !== city) return false;
    if (district !== 'all' && item.district !== district) return false;
    if (category !== 'all' && item.category !== category) return false;
    if (status !== 'all' && item.status !== status) return false;
    return true;
  });

  const maxCatCount = Math.max(
    1,
    ...(overview?.byCategory.map((c) => c.count) || [1])
  );
  const maxDistrictCount = Math.max(
    1,
    ...(overview?.byDistrict.map((d) => d.count) || [1])
  );
  const maxDateCount = Math.max(
    1,
    ...(overview?.byDate.map((d) => d.count) || [1])
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
            {t.analytics.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{t.analytics.subtitle}</p>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900">
          <Info className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            {t.analytics.demoBanner}
            {overview
              ? ` (${overview.demoCount} демо / ${overview.realCount} польз.)`
              : ''}
          </span>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            {t.report.cityLabel}
          </label>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
          >
            <option value="all">{t.map.allCities}</option>
            {uniqueCities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            {t.report.districtLabel}
          </label>
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
          >
            <option value="all">Все районы</option>
            {uniqueDistricts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            {t.report.categoryLabel}
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
          >
            {(
              [
                'all',
                'roads',
                'lighting',
                'sidewalks',
                'cleanliness',
                'safety',
                'public_spaces',
                'other',
              ] as (IssueCategory | 'all')[]
            ).map((c) => (
              <option key={c} value={c}>
                {t.categories[c]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Статус
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
          >
            {(
              [
                'all',
                'detected',
                'under_review',
                'accepted',
                'in_progress',
                'resolved',
              ] as (IssueStatus | 'all')[]
            ).map((s) => (
              <option key={s} value={s}>
                {t.statuses[s]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            С даты
          </label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
          />
        </div>

        <div className="flex gap-2">
          <div className="flex-1">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              По дату
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-xl bg-white"
            />
          </div>
          <button
            type="button"
            onClick={resetFilters}
            title={t.map.resetFilters}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl h-[34px] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.analytics.totalCard}</div>
          <div className="mt-2 font-mono text-3xl font-bold text-slate-950 tabular-nums">
            {loading || !overview ? '—' : overview.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.analytics.resolvedCard}</div>
          <div className="mt-2 font-mono text-3xl font-bold text-emerald-700 tabular-nums">
            {loading || !overview ? '—' : overview.resolved}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.analytics.reviewCard}</div>
          <div className="mt-2 font-mono text-3xl font-bold text-sky-700 tabular-nums">
            {loading || !overview ? '—' : overview.underReview}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">{t.analytics.progressCard}</div>
          <div className="mt-2 font-mono text-3xl font-bold text-teal-700 tabular-nums">
            {loading || !overview ? '—' : overview.inProgress}
          </div>
        </div>
      </div>

      {/* Main Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category Distribution */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-950">
            {t.analytics.byCategoryTitle}
          </h2>
          <div className="space-y-3">
            {overview?.byCategory.map((row) => {
              const pct = overview.total
                ? Math.round((row.count / overview.total) * 100)
                : 0;
              const widthPct = Math.round((row.count / maxCatCount) * 100);
              return (
                <div key={row.category} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      {t.categories[row.category]}
                    </span>
                    <span className="font-mono text-slate-600 tabular-nums">
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: CATEGORY_STYLE[row.category]?.color || '#0D9488',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* District Breakdown */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-950">
            {t.analytics.byDistrictTitle}
          </h2>
          <div className="space-y-3">
            {overview?.byDistrict.map((d) => {
              const widthPct = Math.round((d.count / maxDistrictCount) * 100);
              const resolvedPct = d.count ? Math.round((d.resolved / d.count) * widthPct) : 0;
              return (
                <div key={d.district} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-800">{d.district}</span>
                    <span className="font-mono text-slate-600 tabular-nums">
                      {d.count} (решено: {d.resolved})
                    </span>
                  </div>
                  <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden relative">
                    <div
                      className="h-full bg-teal-600/30 rounded-full"
                      style={{ width: `${widthPct}%` }}
                    />
                    <div
                      className="h-full bg-emerald-600 rounded-full absolute top-0 left-0"
                      style={{ width: `${resolvedPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Dynamics by Date (SVG Bar Chart) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-950">
            {t.analytics.timelineTitle}
          </h2>
          {overview && overview.byDate.length > 0 ? (
            <div className="overflow-x-auto">
              <div className="min-w-[480px] flex items-end gap-2 h-44 pt-4 pb-2 border-b border-slate-200">
                {overview.byDate.map((pt) => {
                  const hPct = Math.max(8, Math.round((pt.count / maxDateCount) * 100));
                  return (
                    <div
                      key={pt.date}
                      className="flex-1 flex flex-col items-center justify-end gap-1.5 h-full group"
                    >
                      <span className="font-mono text-[10px] text-slate-500">
                        {pt.count}
                      </span>
                      <div
                        className="w-full max-w-[28px] bg-teal-600 rounded-t-md transition-all group-hover:bg-teal-700"
                        style={{ height: `${hPct}%` }}
                        title={`${pt.date}: ${pt.count}`}
                      />
                      <span className="font-mono text-[10px] text-slate-500 rotate-0 truncate max-w-[46px]">
                        {pt.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="py-8 text-xs text-slate-500 text-center">
              Нет данных по выбранному периоду.
            </div>
          )}
        </div>

        {/* Hotspots & Recurring Patterns */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-bold text-slate-950 mb-3">
              {t.analytics.hotspotsTitle}
            </h2>
            <div className="divide-y divide-slate-100 text-xs">
              {overview?.hotspots.map((h, idx) => (
                <div key={idx} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{h.street}</div>
                    <div className="text-slate-500">{h.district}</div>
                  </div>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {h.count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100">
            <h3 className="font-display text-sm font-bold text-slate-900 mb-2">
              {t.analytics.recurringTitle}
            </h3>
            <div className="space-y-1.5 text-xs">
              {overview?.recurringPatterns.map((p, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between text-slate-700"
                >
                  <span>
                    {t.categories[p.category]} · {p.district}
                  </span>
                  <span className="font-mono font-semibold text-amber-700">
                    {p.count}×
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Heatmap Preview + AI Insights + AI City Assistant */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Heatmap + AI Insights */}
        <div className="lg:col-span-6 space-y-6 flex flex-col">
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden h-72">
            <CityMap
              mode="explore"
              issues={filteredIssuesForHeatmap}
              center={[43.254, 76.905]}
              zoom={11.4}
              showHeatmap={true}
              onSelectIssue={(issue) => setSelectedIssueId(issue.id)}
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-teal-600" />
                <h2 className="font-display text-base font-bold text-slate-950">
                  {t.analytics.aiInsightsTitle}
                </h2>
              </div>
              <button
                type="button"
                disabled={loadingInsights}
                onClick={handleGenerateInsights}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {loadingInsights ? t.common.loading : t.analytics.generateAiInsights}
              </button>
            </div>

            {insightsError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{insightsError}</span>
              </div>
            )}

            {aiInsights ? (
              <div className="space-y-3 text-xs text-slate-700">
                <p className="font-medium text-slate-900 leading-relaxed">
                  {aiInsights.summary}
                </p>
                <ul className="space-y-1.5 list-disc pl-4">
                  {aiInsights.insights.map((ins, i) => (
                    <li key={i}>{ins}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Нажмите «{t.analytics.generateAiInsights}», чтобы получить сводку строго по текущим отфильтрованным записям базы данных.
              </p>
            )}
          </div>
        </div>

        {/* Right: AI City Assistant Chat */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between min-h-[520px]">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
              <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center">
                <Bot className="w-5 h-5 text-teal-700" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-950">
                  {t.analytics.assistantTitle}
                </h2>
                <p className="text-xs text-slate-500">
                  {t.analytics.assistantSubtitle}
                </p>
              </div>
            </div>

            {/* Quick Question Chips */}
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendAssistantQuestion(q)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-teal-50 hover:text-teal-800 rounded-lg transition-colors cursor-pointer text-left"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Messages Thread */}
            <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
              {chatMessages.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  {t.analytics.assistantEmpty}
                </div>
              ) : (
                chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3.5 rounded-xl text-xs space-y-2 ${
                      msg.role === 'user'
                        ? 'bg-slate-900 text-white ml-8'
                        : msg.error
                        ? 'bg-rose-50 border border-rose-200 text-rose-800 mr-4'
                        : 'bg-slate-50 border border-slate-200 text-slate-800 mr-4'
                    }`}
                  >
                    <p className="leading-relaxed whitespace-pre-line">{msg.text}</p>
                    {msg.referencedIssues && msg.referencedIssues.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/70 flex flex-wrap gap-1.5">
                        {msg.referencedIssues.map((ref) => (
                          <button
                            key={ref.id}
                            type="button"
                            onClick={() => setSelectedIssueId(ref.id)}
                            className="px-2 py-1 rounded bg-white border border-slate-200 hover:border-teal-500 text-[11px] font-medium text-teal-800 cursor-pointer"
                          >
                            #{ref.id} · {ref.title}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
              {askingAi && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 mr-8">
                  {t.common.loading}
                </div>
              )}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendAssistantQuestion(chatInput);
            }}
            className="pt-4 mt-4 border-t border-slate-100 flex gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={t.analytics.assistantPlaceholder}
              className="flex-1 px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <button
              type="submit"
              disabled={askingAi}
              className="px-4 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t.analytics.assistantAskBtn}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
