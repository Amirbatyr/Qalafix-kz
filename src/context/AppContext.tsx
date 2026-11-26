import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { TRANSLATIONS } from '../i18n/translations.ts';
import type {
  IssueRecord,
  Language,
  UserProfile,
} from '../types/qalafix.ts';

export type ActiveView = 'home' | 'map' | 'forum' | 'analytics' | 'cabinet' | 'admin';

export interface MapFilterState {
  category: string;
  status: string;
  city: string;
  search: string;
}

interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (typeof TRANSLATIONS)['ru'];
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  user: UserProfile | null;
  token: string | null;
  setSession: (user: UserProfile, token: string) => void;
  logout: () => void;
  aiConfigured: boolean;
  issues: IssueRecord[];
  loadingIssues: boolean;
  refreshIssues: () => Promise<void>;
  selectedIssueId: number | null;
  setSelectedIssueId: (id: number | null) => void;
  reportModalOpen: boolean;
  setReportModalOpen: (open: boolean) => void;
  reportPrefill: {
    lat?: number;
    lng?: number;
    category?: string;
    address?: string;
  } | null;
  setReportPrefill: (
    val: { lat?: number; lng?: number; category?: string; address?: string } | null
  ) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  mapFilters: MapFilterState;
  setMapFilters: React.Dispatch<React.SetStateAction<MapFilterState>>;
  resetMapFilters: () => void;
  toasts: ToastItem[];
  addToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  apiFetch: (url: string, options?: RequestInit) => Promise<Response>;
}

const DEFAULT_MAP_FILTERS: MapFilterState = {
  category: 'all',
  status: 'all',
  city: 'all',
  search: '',
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('qalafix_lang');
      if (saved === 'ru' || saved === 'kz' || saved === 'en') return saved;
    } catch {
      // ignore storage errors
    }
    return 'ru';
  });

  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [user, setUser] = useState<UserProfile | null>(null);
  // Session token strictly stored in React memory (never localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean>(true);
  const [issues, setIssues] = useState<IssueRecord[]>([]);
  const [loadingIssues, setLoadingIssues] = useState<boolean>(true);
  const [selectedIssueId, setSelectedIssueId] = useState<number | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState<boolean>(false);
  const [reportPrefill, setReportPrefill] = useState<{
    lat?: number;
    lng?: number;
    category?: string;
    address?: string;
  } | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [mapFilters, setMapFilters] = useState<MapFilterState>(() => {
    try {
      const saved = localStorage.getItem('qalafix_map_filters');
      if (saved) {
        return { ...DEFAULT_MAP_FILTERS, ...JSON.parse(saved) };
      }
    } catch {
      // ignore
    }
    return DEFAULT_MAP_FILTERS;
  });

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem('qalafix_lang', next);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('qalafix_map_filters', JSON.stringify(mapFilters));
    } catch {
      // ignore
    }
  }, [mapFilters]);

  const resetMapFilters = useCallback(() => {
    setMapFilters(DEFAULT_MAP_FILTERS);
  }, []);

  const addToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4200);
    },
    []
  );

  const apiFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const headers = new Headers(options.headers || {});
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      return fetch(url, { ...options, headers });
    },
    [token]
  );

  const refreshIssues = useCallback(async () => {
    setLoadingIssues(true);
    try {
      const res = await apiFetch('/api/issues');
      if (res.ok) {
        const data = await res.json();
        setIssues(data.issues || []);
      }
    } catch (err) {
      console.error('Failed to load issues:', err);
    } finally {
      setLoadingIssues(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setAiConfigured(Boolean(d.aiConfigured)))
      .catch(() => setAiConfigured(false));
  }, []);

  useEffect(() => {
    refreshIssues();
  }, [refreshIssues]);

  const setSession = useCallback((u: UserProfile, tkn: string) => {
    setUser(u);
    setToken(tkn);
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    if (activeView === 'admin' || activeView === 'cabinet') {
      setActiveView('home');
    }
  }, [activeView]);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        t: TRANSLATIONS[lang],
        activeView,
        setActiveView,
        user,
        token,
        setSession,
        logout,
        aiConfigured,
        issues,
        loadingIssues,
        refreshIssues,
        selectedIssueId,
        setSelectedIssueId,
        reportModalOpen,
        setReportModalOpen,
        reportPrefill,
        setReportPrefill,
        authModalOpen,
        setAuthModalOpen,
        mapFilters,
        setMapFilters,
        resetMapFilters,
        toasts,
        addToast,
        apiFetch,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
