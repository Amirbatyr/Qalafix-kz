import React, { useEffect, useMemo, useState } from 'react';
import {
  Crosshair,
  Flame,
  MapPin,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { CityMap } from './CityMap.tsx';
import {
  formatDateRu,
  STATUS_DOT_COLOR,
  STATUS_TEXT_COLOR,
} from '../utils/issueStyles.ts';
import type { IssueCategory, IssueStatus } from '../types/qalafix.ts';

interface GeocodeItem {
  displayName: string;
  latitude: number;
  longitude: number;
  city: string;
  district: string;
}

const CITY_CENTERS: Record<string, { lat: number; lng: number; zoom: number }> = {
  all: { lat: 43.254, lng: 76.905, zoom: 11.7 },
  Алматы: { lat: 43.254, lng: 76.905, zoom: 11.7 },
};

const ALMATY_DISTRICTS = [
  { name: 'Алмалинский', lat: 43.2538, lng: 76.9255, zoom: 13.7 },
  { name: 'Бостандыкский', lat: 43.2185, lng: 76.9125, zoom: 13.5 },
  { name: 'Медеуский', lat: 43.2395, lng: 76.9715, zoom: 13.3 },
  { name: 'Ауэзовский', lat: 43.2305, lng: 76.8465, zoom: 13.6 },
  { name: 'Жетысуский', lat: 43.2835, lng: 76.9125, zoom: 13.5 },
  { name: 'Алатауский', lat: 43.2845, lng: 76.8245, zoom: 13.2 },
  { name: 'Наурызбайский', lat: 43.2045, lng: 76.8145, zoom: 13.3 },
  { name: 'Турксибский', lat: 43.3145, lng: 76.9565, zoom: 13.2 },
];

const CATEGORIES: (IssueCategory | 'all')[] = [
  'all',
  'roads',
  'lighting',
  'sidewalks',
  'cleanliness',
  'safety',
  'public_spaces',
];

const STATUSES: (IssueStatus | 'all')[] = [
  'all',
  'detected',
  'under_review',
  'accepted',
  'in_progress',
  'resolved',
];

function haversineMetersClient(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeSearch(str: string): string {
  return str.toLowerCase().replace(/ё/g, 'е').trim();
}

const CATEGORY_ALIASES: Record<string, string> = {
  roads: 'дороги яма выбоина асфальт проезжая трасса колейность',
  lighting: 'освещение фонарь свет темнота столб светильник переход',
  sidewalks: 'тротуар плитка бордюр пешеход пандус коляска дорожка',
  cleanliness: 'чистота мусор контейнер свалка арык ветки урна грязь',
  safety: 'безопасность люк знак светофор ограждение перекресток',
  public_spaces: 'парк сквер скамейка площадка фонтан двор благоустройство',
  other: 'другое инфраструктура',
};

export const MapExplorerView: React.FC = () => {
  const {
    t,
    issues,
    mapFilters,
    setMapFilters,
    resetMapFilters,
    setSelectedIssueId,
  } = useApp();

  const [streetQuery, setStreetQuery] = useState(mapFilters.search || '');
  const [geocodeResults, setGeocodeResults] = useState<GeocodeItem[]>([]);
  const [searchingGeo, setSearchingGeo] = useState(false);
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq?: number;
  } | null>(null);
  const [areaSelectMode, setAreaSelectMode] = useState(false);
  const [areaCenter, setAreaCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [districtFilter, setDistrictFilter] = useState<string>('all');

  const cities = useMemo(
    () => Array.from(new Set(issues.map((i) => i.city))),
    [issues]
  );

  // Sync typing directly into live issue search filter
  useEffect(() => {
    setMapFilters((prev) =>
      prev.search === streetQuery ? prev : { ...prev, search: streetQuery }
    );
  }, [streetQuery, setMapFilters]);

  // Live Almaty street/district suggestions while typing
  useEffect(() => {
    const q = streetQuery.trim();
    if (q.length < 2) {
      setGeocodeResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          setGeocodeResults((data.results || []) as GeocodeItem[]);
        }
      } catch {
        // keep current suggestions silently
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [streetQuery]);

  const filteredIssues = useMemo(() => {
    const q = normalizeSearch(streetQuery);
    const tokens = q.split(/[\s,.-]+/).filter((tok) => tok.length >= 2);

    return issues.filter((item) => {
      if (item.status === 'rejected') return false;
      if (mapFilters.city !== 'all' && item.city !== mapFilters.city) return false;
      if (districtFilter !== 'all' && item.district !== districtFilter) return false;
      if (mapFilters.category !== 'all' && item.category !== mapFilters.category)
        return false;
      if (mapFilters.status !== 'all' && item.status !== mapFilters.status)
        return false;

      if (tokens.length > 0) {
        const hay = normalizeSearch(
          `${item.title} ${item.description} ${item.address} ${item.district} ${item.city} ${t.categories[item.category]} ${CATEGORY_ALIASES[item.category] || ''}`
        );
        if (!tokens.every((tok) => hay.includes(tok))) return false;
      }

      if (areaCenter) {
        const dist = haversineMetersClient(
          areaCenter.lat,
          areaCenter.lng,
          item.latitude,
          item.longitude
        );
        if (dist > 600) return false;
      }

      return true;
    });
  }, [issues, mapFilters, districtFilter, areaCenter, streetQuery, t.categories]);

  const handleStreetSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = streetQuery.trim();
    if (!q) {
      setGeocodeResults([]);
      setFocusTarget({ lat: 43.254, lng: 76.905, zoom: 11.7, seq: Date.now() });
      return;
    }

    setSearchingGeo(true);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      let results: GeocodeItem[] = geocodeResults;
      if (res.ok) {
        const data = await res.json();
        results = (data.results || []) as GeocodeItem[];
        setGeocodeResults(results);
      }

      // Focus camera intelligently: prefer matching issues centroid/first match, else geocode match
      if (filteredIssues.length > 0) {
        const first = filteredIssues[0];
        setFocusTarget({
          lat: first.latitude,
          lng: first.longitude,
          zoom: filteredIssues.length === 1 ? 15.5 : 13.5,
          seq: Date.now(),
        });
      } else if (results[0]) {
        setFocusTarget({
          lat: results[0].latitude,
          lng: results[0].longitude,
          zoom: 14.5,
          seq: Date.now(),
        });
        // Clear text filter if it was purely a street/landmark lookup with no text hit
        setStreetQuery('');
      }
    } finally {
      setSearchingGeo(false);
    }
  };

  const handleSelectGeo = (geo: GeocodeItem) => {
    setFocusTarget({
      lat: geo.latitude,
      lng: geo.longitude,
      zoom: 14.6,
      seq: Date.now(),
    });
    // If geocode item matches a district, zoom cleanly; do NOT lock invisible 600m filter
    setAreaCenter(null);
    setGeocodeResults([]);
    const shortName = geo.displayName.split(',')[0].replace(/^(проспект|улица|ул\.|пр\.|мкр\.|район)\s+/i, '').trim();
    const hasStreetHits = issues.some((it) =>
      normalizeSearch(`${it.address} ${it.district} ${it.title}`).includes(normalizeSearch(shortName))
    );
    setStreetQuery(hasStreetHits ? shortName : '');
  };

  const handleCityChange = (city: string) => {
    setMapFilters((prev) => ({ ...prev, city }));
    const target = CITY_CENTERS[city] || CITY_CENTERS.all;
    setFocusTarget({ ...target, seq: Date.now() });
    setAreaCenter(null);
  };

  const handleReset = () => {
    resetMapFilters();
    setDistrictFilter('all');
    setStreetQuery('');
    setGeocodeResults([]);
    setAreaCenter(null);
    setAreaSelectMode(false);
    setFocusTarget({ lat: 43.254, lng: 76.905, zoom: 11.7, seq: Date.now() });
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Filter & List Sidebar */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          {/* Street & Issue Live Search */}
          <form onSubmit={handleStreetSearch} className="space-y-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={streetQuery}
                  onChange={(e) => setStreetQuery(e.target.value)}
                  placeholder="Улица, район или проблема (напр. Абая, яма, фонарь)"
                  className="w-full pl-9 pr-8 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                {streetQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setStreetQuery('');
                      setGeocodeResults([]);
                    }}
                    aria-label="Очистить поиск"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={searchingGeo}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                {searchingGeo ? '...' : t.map.searchBtn}
              </button>
            </div>

            {/* Quick preset streets across Almaty */}
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {[
                { label: 'Пр. Абая', query: 'Абая', lat: 43.2401, lng: 76.9125 },
                { label: 'Ул. Толе би', query: 'Толе би', lat: 43.2528, lng: 76.9154 },
                { label: 'Пр. Аль-Фараби', query: 'Аль-Фараби', lat: 43.2238, lng: 76.9421 },
                { label: 'Ул. Момышулы', query: 'Момышулы', lat: 43.2748, lng: 76.8295 },
                { label: 'Пр. Сейфуллина', query: 'Сейфуллина', lat: 43.2654, lng: 76.9334 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setStreetQuery(preset.query);
                    setFocusTarget({ lat: preset.lat, lng: preset.lng, zoom: 14, seq: Date.now() });
                  }}
                  className="px-2 py-1 rounded bg-slate-100 text-slate-600 hover:bg-teal-50 hover:text-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {geocodeResults.length > 0 && (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50 max-h-40 overflow-y-auto">
                {geocodeResults.map((geo, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectGeo(geo)}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-white transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span className="truncate text-slate-700">{geo.displayName}</span>
                  </button>
                ))}
              </div>
            )}
          </form>

          {/* District & Map Mode Controls */}
          <div className="grid grid-cols-2 gap-2">
            <select
              value={districtFilter}
              onChange={(e) => {
                const next = e.target.value;
                setDistrictFilter(next);
                if (next === 'all') {
                  setFocusTarget({ lat: 43.254, lng: 76.905, zoom: 11.7, seq: Date.now() });
                } else {
                  const found = ALMATY_DISTRICTS.find((d) => d.name === next);
                  if (found) {
                    setFocusTarget({
                      lat: found.lat,
                      lng: found.lng,
                      zoom: found.zoom,
                      seq: Date.now(),
                    });
                  }
                }
              }}
              className="px-3 py-2 text-xs font-medium border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              <option value="all">Все 8 районов Алматы</option>
              {ALMATY_DISTRICTS.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowHeatmap((v) => !v)}
              className={`px-3 py-2 text-xs font-semibold rounded-xl border inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showHeatmap
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{t.map.heatmapToggle}</span>
            </button>
          </div>

          {cities.length > 1 && (
            <select
              value={mapFilters.city}
              onChange={(e) => handleCityChange(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              <option value="all">{t.map.allCities}</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setAreaSelectMode((v) => !v)}
              className={`flex-1 px-3 py-2 text-xs font-semibold rounded-xl border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                areaSelectMode || areaCenter
                  ? 'bg-teal-50 border-teal-300 text-teal-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>
                {areaCenter ? t.map.areaActive : t.map.selectAreaBtn}
              </span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.map.resetFilters}</span>
            </button>
          </div>

          {areaSelectMode && (
            <div className="p-2.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900">
              {t.map.clickMapToFilter}
            </div>
          )}

          {/* Category Filter */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-500">
              {t.report.categoryLabel}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    setMapFilters((prev) => ({ ...prev, category: cat }))
                  }
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    mapFilters.category === cat
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {t.categories[cat]}
                </button>
              ))}
            </div>
          </div>

          {/* Status Filter */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-500">
              Статус
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() =>
                    setMapFilters((prev) => ({ ...prev, status: st }))
                  }
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    mapFilters.status === st
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {t.statuses[st]}
                </button>
              ))}
            </div>
          </div>

          {/* Issues List inside current filters/area */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                {t.map.foundCount}{' '}
                <span className="font-mono text-slate-950">{filteredIssues.length}</span>
              </span>
              {areaCenter && (
                <button
                  type="button"
                  onClick={() => setAreaCenter(null)}
                  className="text-teal-700 hover:underline cursor-pointer"
                >
                  {t.map.areaRadiusLabel} ×
                </button>
              )}
            </div>

            {filteredIssues.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 text-center">
                {t.map.noIssuesFound}
              </div>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {filteredIssues.map((issue) => (
                  <button
                    key={issue.id}
                    type="button"
                    onClick={() => {
                      setFocusTarget({
                        lat: issue.latitude,
                        lng: issue.longitude,
                        zoom: 16,
                        seq: Date.now(),
                      });
                      setSelectedIssueId(issue.id);
                    }}
                    className="w-full text-left p-3 rounded-xl border border-slate-200 hover:border-teal-400 bg-white transition-colors space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>
                        {t.categories[issue.category]} · {issue.district}
                      </span>
                      <span className="font-mono">{formatDateRu(issue.created_at)}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 line-clamp-1">
                      {issue.title}
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 truncate max-w-[180px]">
                        {issue.address}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${STATUS_TEXT_COLOR[issue.status]}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT_COLOR[issue.status]}`}
                        />
                        {t.statuses[issue.status]}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Main Interactive 3D Map Viewport */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          {/* Quick-fly 8 Almaty Districts Bar (keeps all markers visible unless filtered in sidebar) */}
          <div className="bg-white border border-slate-200 rounded-2xl px-3 py-2.5 flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => {
                setDistrictFilter('all');
                setFocusTarget({ lat: 43.254, lng: 76.905, zoom: 11.7, seq: Date.now() });
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                districtFilter === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-800'
              }`}
            >
              Весь Алматы ({issues.filter((i) => i.status !== 'rejected').length})
            </button>
            {ALMATY_DISTRICTS.map((d) => (
              <button
                key={d.name}
                type="button"
                onClick={() => {
                  setFocusTarget({
                    lat: d.lat,
                    lng: d.lng,
                    zoom: d.zoom,
                    seq: Date.now(),
                  });
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {d.name}
              </button>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm h-[560px] lg:h-[710px]">
            <CityMap
              mode="explore"
              issues={filteredIssues}
              center={[43.254, 76.905]}
              zoom={11.7}
              focusTarget={focusTarget}
              onSelectIssue={(issue) => setSelectedIssueId(issue.id)}
              areaSelectionActive={areaSelectMode}
              areaCenter={areaCenter}
              onSelectAreaCenter={(lat, lng) => {
                setAreaCenter({ lat, lng });
                setAreaSelectMode(false);
              }}
              showHeatmap={showHeatmap}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
