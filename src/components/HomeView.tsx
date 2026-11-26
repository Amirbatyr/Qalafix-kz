import React, { useMemo, useState } from 'react';
import { ArrowRight, Camera, CheckCircle2, Info, MapPin, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { CityMap } from './CityMap.tsx';
import { formatDateRu, STATUS_DOT_COLOR, STATUS_TEXT_COLOR } from '../utils/issueStyles.ts';
import type { IssueRecord } from '../types/qalafix.ts';

const ALMATY_QUICK_TARGETS = [
  { label: 'Весь Алматы', lat: 43.254, lng: 76.905, zoom: 11.7 },
  { label: 'Алмалинский', lat: 43.2538, lng: 76.9255, zoom: 13.7 },
  { label: 'Бостандыкский', lat: 43.2185, lng: 76.9125, zoom: 13.5 },
  { label: 'Медеуский', lat: 43.2395, lng: 76.9715, zoom: 13.3 },
  { label: 'Ауэзовский', lat: 43.2305, lng: 76.8465, zoom: 13.6 },
  { label: 'Жетысуский', lat: 43.2835, lng: 76.9125, zoom: 13.5 },
  { label: 'Алатауский', lat: 43.2845, lng: 76.8245, zoom: 13.2 },
  { label: 'Наурызбайский', lat: 43.2045, lng: 76.8145, zoom: 13.3 },
  { label: 'Турксибский', lat: 43.3145, lng: 76.9565, zoom: 13.2 },
];

export const HomeView: React.FC = () => {
  const {
    t,
    issues,
    loadingIssues,
    setActiveView,
    setSelectedIssueId,
    setReportModalOpen,
    setReportPrefill,
  } = useApp();

  const [heroFocus, setHeroFocus] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq?: number;
  } | null>(null);

  const stats = useMemo(() => {
    const total = issues.length;
    const resolved = issues.filter((i) => i.status === 'resolved').length;
    const inProgress = issues.filter(
      (i) => i.status === 'in_progress' || i.status === 'accepted' || i.status === 'under_review'
    ).length;
    const cities = new Set(issues.map((i) => i.city)).size;
    const hasDemo = issues.some((i) => i.demo_flag);
    return { total, resolved, inProgress, cities, hasDemo };
  }, [issues]);

  const latestFeatured = useMemo(() => {
    const desiredCategories = [
      'roads',
      'lighting',
      'sidewalks',
      'cleanliness',
      'safety',
      'public_spaces',
    ];
    const picked: IssueRecord[] = [];
    const usedUrls = new Set<string>();
    const canPick = (item: IssueRecord) => {
      if (picked.some((p) => p.id === item.id)) return false;
      const url = item.images[0]?.image_url;
      if (url && usedUrls.has(url)) return false;
      return true;
    };
    const pushItem = (item: IssueRecord) => {
      picked.push(item);
      const url = item.images[0]?.image_url;
      if (url) usedUrls.add(url);
    };
    for (const cat of desiredCategories) {
      const match = issues.find((i) => i.category === cat && canPick(i));
      if (match) pushItem(match);
    }
    for (const item of issues) {
      if (picked.length >= 6) break;
      if (canPick(item)) pushItem(item);
    }
    for (const item of issues) {
      if (picked.length >= 6) break;
      if (!picked.some((p) => p.id === item.id)) picked.push(item);
    }
    return picked;
  }, [issues]);

  const almatyIssues = useMemo(
    () => issues.filter((i) => i.city === 'Алматы' && i.status !== 'rejected'),
    [issues]
  );

  return (
    <div className="space-y-16 pb-16">
      {/* Hero Split Section */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Copy */}
            <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
              <div className="space-y-5">
                <p className="text-xs font-semibold tracking-wide text-teal-700">
                  {t.slogan}
                </p>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold text-slate-950 leading-[1.12] tracking-tight text-balance">
                  {t.hero.title}
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  {t.hero.subtitle}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveView('map')}
                    className="px-5 py-3 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>{t.hero.openMap}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReportPrefill(null);
                      setReportModalOpen(true);
                    }}
                    className="px-5 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-teal-600" />
                    <span>{t.hero.reportIssue}</span>
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <div className="text-xs font-medium text-slate-500">
                  {t.hero.quickJump}
                </div>
                <div className="flex flex-wrap gap-2">
                  {ALMATY_QUICK_TARGETS.map((st) => (
                    <button
                      key={st.label}
                      type="button"
                      onClick={() =>
                        setHeroFocus({
                          lat: st.lat,
                          lng: st.lng,
                          zoom: st.zoom,
                          seq: Date.now(),
                        })
                      }
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-teal-50 hover:text-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Interactive Almaty 3D Map */}
            <div className="lg:col-span-7 flex flex-col">
              <div className="flex-1 min-h-[380px] lg:min-h-[450px] rounded-2xl border border-slate-200 overflow-hidden shadow-sm flex flex-col bg-white">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">
                    {t.hero.almatyLiveLabel} ({almatyIssues.length})
                  </span>
                  <span className="hidden sm:inline text-slate-500">
                    {t.hero.clickMarkerHint}
                  </span>
                </div>
                <div className="flex-1 min-h-[340px]">
                  <CityMap
                    mode="hero"
                    issues={almatyIssues}
                    center={[43.254, 76.905]}
                    zoom={11.7}
                    focusTarget={heroFocus}
                    onSelectIssue={(issue) => setSelectedIssueId(issue.id)}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column KPI Strip directly below hero */}
          <div className="mt-10 pt-8 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md">
                <Info className="w-3.5 h-3.5 text-amber-600" />
                <span>{t.stats.demoBadge}</span>
              </div>
              <span className="text-xs text-slate-500">{t.stats.demoNote}</span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                <div className="text-xs font-medium text-slate-500">{t.stats.total}</div>
                <div className="mt-2 font-mono text-3xl font-bold text-slate-950 tabular-nums">
                  {loadingIssues ? '—' : stats.total}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                <div className="text-xs font-medium text-slate-500">{t.stats.inProgress}</div>
                <div className="mt-2 font-mono text-3xl font-bold text-teal-700 tabular-nums">
                  {loadingIssues ? '—' : stats.inProgress}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                <div className="text-xs font-medium text-slate-500">{t.stats.resolved}</div>
                <div className="mt-2 font-mono text-3xl font-bold text-emerald-700 tabular-nums">
                  {loadingIssues ? '—' : stats.resolved}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5">
                <div className="text-xs font-medium text-slate-500">{t.stats.cities}</div>
                <div className="mt-2 font-mono text-3xl font-bold text-slate-950 tabular-nums">
                  {loadingIssues ? '—' : stats.cities}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Latest Issues Grid */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
              {t.home.latestTitle}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">{t.home.latestSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setActiveView('map')}
            className="text-sm font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{t.home.viewAllOnMap}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {latestFeatured.map((issue) => (
            <article
              key={issue.id}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col hover:border-slate-300 transition-colors"
            >
              <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                {issue.images[0] ? (
                  <img
                    src={issue.images[0].image_url}
                    alt={issue.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
                    {issue.address}
                  </div>
                )}
                {issue.demo_flag && (
                  <div className="absolute top-3 left-3 bg-slate-900/80 text-white text-[11px] font-medium px-2 py-0.5 rounded">
                    {t.common.demoTag}
                  </div>
                )}
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  {/* Zero-pill clean inline metadata */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">
                      {t.categories[issue.category]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{issue.district}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{formatDateRu(issue.created_at)}</span>
                  </div>

                  <h3 className="font-display text-base font-bold text-slate-950 leading-snug">
                    {issue.title}
                  </h3>
                  <p className="text-xs text-slate-600 line-clamp-2">{issue.address}</p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <span
                      className={`w-2 h-2 rounded-full ${STATUS_DOT_COLOR[issue.status]}`}
                    />
                    <span className={STATUS_TEXT_COLOR[issue.status]}>
                      {t.statuses[issue.status]}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedIssueId(issue.id)}
                    className="text-xs font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>{t.home.viewDetails}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-4"
      >
        <div className="bg-white border border-slate-200 rounded-2xl p-8 lg:p-10">
          <div className="max-w-2xl mb-8">
            <h2 className="font-display text-2xl font-bold text-slate-950">
              {t.home.howTitle}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">{t.home.howSubtitle}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                {t.home.step1Title}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">{t.home.step1Desc}</p>
            </div>
            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                {t.home.step2Title}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">{t.home.step2Desc}</p>
            </div>
            <div className="space-y-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                {t.home.step3Title}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">{t.home.step3Desc}</p>
            </div>
          </div>
        </div>
      </section>

      {/* About Project */}
      <section
        id="about-project"
        className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-3">
            <h2 className="font-display text-2xl font-bold text-slate-950">
              {t.home.aboutTitle}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">{t.home.aboutDesc1}</p>
            <p className="text-sm text-slate-600 leading-relaxed">{t.home.aboutDesc2}</p>
          </div>
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ShieldCheck className="w-4 h-4 text-teal-600" />
              <span>{t.home.aboutTransparencyTitle}</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {t.home.aboutTransparencyDesc}
            </p>
            <div className="pt-2 flex items-center gap-2 text-xs text-emerald-700 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>OpenStreetMap · Gemini AI · SQLite</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
