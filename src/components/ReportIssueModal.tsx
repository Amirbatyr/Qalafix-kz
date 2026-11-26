import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  MapPin,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { CityMap } from './CityMap.tsx';
import type {
  AIVisionAnalysis,
  DuplicateCandidate,
  IssueCategory,
  IssuePriority,
  PhotoAuthenticityResult,
} from '../types/qalafix.ts';

const CATEGORIES: IssueCategory[] = [
  'roads',
  'lighting',
  'sidewalks',
  'cleanliness',
  'safety',
  'public_spaces',
  'other',
];

const PRIORITIES: IssuePriority[] = ['low', 'medium', 'high', 'critical'];

export const ReportIssueModal: React.FC = () => {
  const {
    t,
    lang,
    user,
    reportModalOpen,
    setReportModalOpen,
    reportPrefill,
    setAuthModalOpen,
    setSelectedIssueId,
    refreshIssues,
    apiFetch,
    addToast,
  } = useApp();

  const [mode, setMode] = useState<'photo' | 'map'>('photo');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [verifyingPhoto, setVerifyingPhoto] = useState(false);
  const [photoAuth, setPhotoAuth] = useState<PhotoAuthenticityResult | null>(null);
  const [photoAuthError, setPhotoAuthError] = useState('');
  const verifySeqRef = useRef(0);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [aiResult, setAiResult] = useState<AIVisionAnalysis | null>(null);
  const [aiError, setAiError] = useState('');

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<IssueCategory>('roads');
  const [priority, setPriority] = useState<IssuePriority>('medium');
  const [city, setCity] = useState('Алматы');
  const [district, setDistrict] = useState('Алмалинский');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: 43.2401,
    lng: 76.9125,
  });

  const [streetSearch, setStreetSearch] = useState('');
  const [geoSuggestions, setGeoSuggestions] = useState<
    { displayName: string; latitude: number; longitude: number; city: string; district: string }[]
  >([]);
  const [geoHint, setGeoHint] = useState('');
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq?: number;
  } | null>(null);

  const [duplicates, setDuplicates] = useState<DuplicateCandidate[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!reportModalOpen) return;
    setFormError('');
    setAiError('');
    setAiResult(null);
    setPhotoAuth(null);
    setPhotoAuthError('');
    setGeoHint('');
    if (reportPrefill) {
      if (reportPrefill.lat && reportPrefill.lng) {
        setCoords({ lat: reportPrefill.lat, lng: reportPrefill.lng });
        setFocusTarget({
          lat: reportPrefill.lat,
          lng: reportPrefill.lng,
          zoom: 16,
          seq: Date.now(),
        });
      }
      if (reportPrefill.category) {
        setCategory(reportPrefill.category as IssueCategory);
      }
      if (reportPrefill.address) {
        setAddress(reportPrefill.address);
      }
      setMode('map');
    }
  }, [reportModalOpen, reportPrefill]);

  // Live duplicate check when coordinates, category, or title change
  useEffect(() => {
    if (!reportModalOpen) return;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/issues/check-duplicates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            latitude: coords.lat,
            longitude: coords.lng,
            category,
            title,
            description,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setDuplicates(data.candidates || []);
        }
      } catch {
        // ignore network hiccup
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [reportModalOpen, coords.lat, coords.lng, category, title, description]);

  // Live Almaty street autocomplete in Report modal
  useEffect(() => {
    const q = streetSearch.trim();
    if (!reportModalOpen || q.length < 2) {
      setGeoSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          setGeoSuggestions(data.results || []);
        }
      } catch {
        // ignore
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [reportModalOpen, streetSearch]);

  if (!reportModalOpen) return null;

  const runPhotoAuthenticityCheck = async (file: File) => {
    const seq = ++verifySeqRef.current;
    setVerifyingPhoto(true);
    setPhotoAuth(null);
    setPhotoAuthError('');
    try {
      const form = new FormData();
      form.append('photo', file);
      form.append('lang', lang);
      const res = await fetch('/api/ai/verify-photo', {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (seq !== verifySeqRef.current) return;
      if (data.authenticity) {
        setPhotoAuth(data.authenticity as PhotoAuthenticityResult);
      }
      if (!res.ok) {
        setPhotoAuthError(data.message || data.error || t.common.errorGeneric);
      }
    } catch {
      if (seq === verifySeqRef.current) {
        setPhotoAuthError(t.common.errorGeneric);
      }
    } finally {
      if (seq === verifySeqRef.current) {
        setVerifyingPhoto(false);
      }
    }
  };

  const handleFileChange = (file: File | null) => {
    verifySeqRef.current++;
    setPhotoFile(file);
    setAiResult(null);
    setAiError('');
    setPhotoAuth(null);
    setPhotoAuthError('');
    setFormError('');
    if (file) {
      const url = URL.createObjectURL(file);
      setPhotoPreview(url);
      runPhotoAuthenticityCheck(file);
    } else {
      setPhotoPreview('');
      setVerifyingPhoto(false);
    }
  };

  const handleAnalyzePhoto = async () => {
    if (!photoFile) return;
    setAnalyzingAi(true);
    setAiError('');
    try {
      const form = new FormData();
      form.append('photo', photoFile);
      form.append('lang', lang);
      const res = await fetch('/api/ai/analyze-photo', {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.authenticity) {
          setPhotoAuth(data.authenticity as PhotoAuthenticityResult);
        }
        setAiError(data.message || data.error || t.common.errorGeneric);
        return;
      }
      const analysis = data.analysis as AIVisionAnalysis;
      setAiResult(analysis);
      if (analysis.authenticity) {
        setPhotoAuth(analysis.authenticity);
        setPhotoAuthError('');
      }
      if (analysis.title) setTitle(analysis.title);
      if (analysis.category) setCategory(analysis.category);
      if (analysis.description) setDescription(analysis.description);
      if (analysis.preliminaryPriority) setPriority(analysis.preliminaryPriority);
    } catch {
      setAiError(t.common.errorGeneric);
    } finally {
      setAnalyzingAi(false);
    }
  };

  const applyGeoPick = (item: {
    displayName: string;
    latitude: number;
    longitude: number;
    city: string;
    district: string;
  }) => {
    setCoords({ lat: item.latitude, lng: item.longitude });
    setFocusTarget({
      lat: item.latitude,
      lng: item.longitude,
      zoom: 16,
      seq: Date.now(),
    });
    setAddress(item.displayName);
    if (item.city) setCity(item.city);
    if (item.district) setDistrict(item.district);
    setGeoSuggestions([]);
    setGeoHint('');
  };

  const handleGeoLookup = async () => {
    if (!streetSearch.trim()) return;
    setGeoHint('');
    const res = await fetch(
      `/api/geocode?q=${encodeURIComponent(streetSearch.trim())}`
    );
    if (res.ok) {
      const data = await res.json();
      const first = data.results?.[0];
      if (first) {
        applyGeoPick(first);
      } else {
        setGeoHint('Улица не найдена — поставьте метку вручную на 3D-карте.');
      }
    }
  };

  const isPhotoRejected = Boolean(
    photoFile &&
      photoAuth &&
      (!photoAuth.isRealPhoto ||
        photoAuth.isAiGenerated ||
        photoAuth.authenticityVerdict !== 'authentic')
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (isPhotoRejected) {
      setFormError(`${t.report.photoRejectedTitle}. ${t.report.photoReplaceHint}`);
      return;
    }
    if (title.trim().length < 4 || description.trim().length < 10 || address.trim().length < 3) {
      setFormError(
        'Заполните название (от 4 символов), адрес и подробное описание (от 10 символов).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const form = new FormData();
      form.append('title', title.trim());
      form.append('description', description.trim());
      form.append('category', category);
      form.append('priority', priority);
      form.append('city', city.trim());
      form.append('district', district.trim());
      form.append('address', address.trim());
      form.append('latitude', String(coords.lat));
      form.append('longitude', String(coords.lng));
      form.append('lang', lang);
      form.append('source_type', mode === 'photo' && photoFile ? 'citizen_photo' : 'citizen_map');
      if (photoFile) {
        form.append('photo', photoFile);
      }

      const res = await apiFetch('/api/issues', {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.authenticity) {
          setPhotoAuth(data.authenticity as PhotoAuthenticityResult);
        }
        setFormError(data.error || t.common.errorGeneric);
        return;
      }

      addToast(t.report.successToast, 'success');
      await refreshIssues();
      setReportModalOpen(false);
      setTitle('');
      setDescription('');
      setAddress('');
      setPhotoFile(null);
      setPhotoPreview('');
      setPhotoAuth(null);
      setPhotoAuthError('');
      setAiResult(null);
      if (data.issue?.id) {
        setSelectedIssueId(data.issue.id);
      }
    } catch {
      setFormError(t.common.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <h2 className="font-display text-lg font-bold text-slate-950">
            {t.report.modalTitle}
          </h2>
          <button
            type="button"
            onClick={() => setReportModalOpen(false)}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6">
          {!user && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
              <span>{t.report.loginRequired}</span>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-3 py-1.5 font-semibold text-white bg-slate-900 rounded-lg cursor-pointer"
              >
                {t.nav.login}
              </button>
            </div>
          )}

          {/* Mode Tabs: Option A vs Option B */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setMode('photo')}
              className={`py-2.5 px-4 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                mode === 'photo'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="w-4 h-4 text-teal-600" />
              <span>{t.report.optionA}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('map')}
              className={`py-2.5 px-4 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                mode === 'map'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapPin className="w-4 h-4 text-teal-600" />
              <span>{t.report.optionB}</span>
            </button>
          </div>

          {/* Photo Upload + AI Vision Section */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="text-xs font-semibold text-slate-700 flex items-center gap-2">
                <Upload className="w-4 h-4 text-teal-600" />
                <span>{t.report.uploadPhotoLabel}</span>
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-white file:text-slate-800 hover:file:bg-slate-100"
              />
            </div>

            {photoPreview && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-5 aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-white">
                  <img
                    src={photoPreview}
                    alt="Preview"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="md:col-span-7 space-y-3">
                  {/* Automatic AI Anti-Fake Photo Authenticity Status */}
                  {verifyingPhoto && (
                    <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-teal-600 animate-spin shrink-0" />
                      <span>{t.report.photoChecking}</span>
                    </div>
                  )}

                  {!verifyingPhoto && isPhotoRejected && photoAuth && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-900 space-y-2">
                      <div className="flex items-start gap-2 font-bold">
                        <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span>
                          {t.report.photoRejectedTitle} ({photoAuth.confidence}%)
                        </span>
                      </div>
                      <p className="text-rose-800">{photoAuth.reason}</p>
                      {photoAuth.detectedSignals.length > 0 && (
                        <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-rose-700">
                          {photoAuth.detectedSignals.map((sig, i) => (
                            <li key={i}>{sig}</li>
                          ))}
                        </ul>
                      )}
                      <p className="text-[11px] font-semibold text-rose-900">
                        {t.report.photoReplaceHint}
                      </p>
                    </div>
                  )}

                  {!verifyingPhoto && photoAuth && !isPhotoRejected && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                      <div className="flex items-center gap-2 font-semibold">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>
                          {t.report.photoAuthentic} ({photoAuth.confidence}%)
                        </span>
                      </div>
                      {photoAuth.reason && (
                        <p className="text-[11px] text-emerald-800">{photoAuth.reason}</p>
                      )}
                    </div>
                  )}

                  {!verifyingPhoto && photoAuthError && !isPhotoRejected && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{photoAuthError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={analyzingAi || verifyingPhoto || isPhotoRejected}
                    onClick={handleAnalyzePhoto}
                    className="px-4 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {analyzingAi ? t.report.analyzingAi : t.report.analyzeWithAi}
                    </span>
                  </button>

                  {aiError && !isPhotoRejected && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{aiError}</span>
                    </div>
                  )}

                  {aiResult && (
                    <div className="p-3.5 rounded-xl bg-white border border-teal-200 text-xs space-y-1.5">
                      <div className="font-bold text-teal-800">
                        {t.report.aiResultTitle}
                      </div>
                      <div className="text-slate-700">
                        <span className="font-semibold">{aiResult.issueType}</span> ·{' '}
                        {aiResult.preliminarySeverity}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {aiResult.disclaimer || t.report.aiDisclaimerDefault}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Map Picker */}
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                {t.report.pickOnMapHint}{' '}
                <span className="font-mono text-slate-500">
                  ({coords.lat.toFixed(5)}, {coords.lng.toFixed(5)})
                </span>
              </span>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={streetSearch}
                  onChange={(e) => setStreetSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleGeoLookup();
                    }
                  }}
                  placeholder={t.report.searchStreetPlaceholder}
                  className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                <button
                  type="button"
                  onClick={handleGeoLookup}
                  className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {geoSuggestions.length > 0 && (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50 max-h-32 overflow-y-auto">
                {geoSuggestions.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => applyGeoPick(item)}
                    className="w-full text-left px-3 py-1.5 text-xs hover:bg-white transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span className="truncate text-slate-700">{item.displayName}</span>
                    <span className="ml-auto text-[10px] text-slate-400 shrink-0">{item.district}</span>
                  </button>
                ))}
              </div>
            )}
            {geoHint && (
              <p className="text-[11px] text-amber-700">{geoHint}</p>
            )}
            <div className="h-56 rounded-xl border border-slate-200 overflow-hidden">
              <CityMap
                mode="picker"
                center={[coords.lat, coords.lng]}
                zoom={14}
                focusTarget={focusTarget}
                pickerCoords={coords}
                onPickLocation={(lat, lng) => setCoords({ lat, lng })}
              />
            </div>
          </div>

          {/* Duplicate Detection Alert */}
          {duplicates.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">{t.report.duplicateAlertTitle}</div>
                  <div className="text-amber-800">{t.report.duplicateAlertDesc}</div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {duplicates.map((dup) => (
                  <button
                    key={dup.id}
                    type="button"
                    onClick={() => setSelectedIssueId(dup.id)}
                    className="text-left p-2.5 rounded-lg bg-white border border-amber-200 hover:border-amber-400 text-xs space-y-0.5 cursor-pointer"
                  >
                    <div className="font-semibold text-slate-900 line-clamp-1">
                      #{dup.id} · {dup.title}
                    </div>
                    <div className="text-slate-500 flex justify-between">
                      <span className="truncate">{dup.address}</span>
                      <span className="font-mono shrink-0 ml-2">
                        {dup.distance_meters} м
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Form Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.report.titleLabel}
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Например: Повреждение тротуарного покрытия на ул. Абая"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.report.categoryLabel}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t.categories[c]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.report.priorityLabel}
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as IssuePriority)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {t.priorities[p]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.report.cityLabel}
              </label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.report.districtLabel}
              </label>
              <input
                type="text"
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.report.addressLabel}
              </label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Проспект Абая, 85"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t.report.descriptionLabel}
              </label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Опишите проблему, ориентиры и влияние на безопасность пешеходов или транспорта..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {formError}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setReportModalOpen(false)}
              className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting || verifyingPhoto || isPhotoRejected}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl disabled:opacity-50 cursor-pointer"
            >
              {submitting ? t.report.submitting : t.report.submitBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
