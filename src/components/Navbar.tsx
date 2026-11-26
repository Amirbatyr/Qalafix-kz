import React, { useState } from 'react';
import { Menu, Shield, User, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { Language } from '../types/qalafix.ts';

export const Navbar: React.FC = () => {
  const {
    lang,
    setLang,
    t,
    activeView,
    setActiveView,
    user,
    logout,
    setAuthModalOpen,
    setReportModalOpen,
    setReportPrefill,
  } = useApp();

  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavSection = (sectionId: string) => {
    setMobileOpen(false);
    if (activeView !== 'home') {
      setActiveView('home');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const openReport = () => {
    setMobileOpen(false);
    setReportPrefill(null);
    setReportModalOpen(true);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand wordmark (single clean element) */}
        <button
          type="button"
          onClick={() => setActiveView('home')}
          className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer"
        >
          <span className="inline-flex w-7 h-7 rounded-lg bg-teal-600 text-white items-center justify-center text-sm font-bold">
            Q
          </span>
          <span>{t.brand}</span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === 'home'
                ? 'text-slate-950 border-teal-600'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            {t.nav.home}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('map')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === 'map'
                ? 'text-slate-950 border-teal-600'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            {t.nav.map}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('forum')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === 'forum'
                ? 'text-slate-950 border-teal-600'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            {t.nav.forum}
          </button>
          <button
            type="button"
            onClick={() => setActiveView('analytics')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === 'analytics'
                ? 'text-slate-950 border-teal-600'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            {t.nav.analytics}
          </button>
          <button
            type="button"
            onClick={() => handleNavSection('about-project')}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-slate-900 transition-colors cursor-pointer"
          >
            {t.nav.about}
          </button>
        </nav>

        {/* Zone 3: Language, Account, Primary Action */}
        <div className="hidden lg:flex items-center gap-3 shrink-0">
          <div
            className="flex items-center bg-slate-100 rounded-lg p-0.5 text-xs font-medium"
            role="group"
            aria-label="Language"
          >
            {(['ru', 'kz', 'en'] as Language[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`px-2 py-1 rounded-md uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  lang === code
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {code}
              </button>
            ))}
          </div>

          {user ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveView('cabinet')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  activeView === 'cabinet'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>{t.nav.cabinet}</span>
              </button>
              {user.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => setActiveView('admin')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                    activeView === 'admin'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5 text-teal-600" />
                  <span>{t.nav.admin}</span>
                </button>
              )}
              <button
                type="button"
                onClick={logout}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.nav.logout}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.login}
            </button>
          )}

          <button
            type="button"
            onClick={openReport}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.nav.report}
          </button>
        </div>

        {/* Mobile menu trigger */}
        <div className="flex lg:hidden items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openReport}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 rounded-lg whitespace-nowrap shrink-0"
          >
            {t.nav.report}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="p-2 text-slate-700 rounded-lg border border-slate-200"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveView('home');
                setMobileOpen(false);
              }}
              className="text-left px-3 py-2 text-sm font-medium rounded-lg hover:bg-slate-50"
            >
              {t.nav.home}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('map');
                setMobileOpen(false);
              }}
              className="text-left px-3 py-2 text-sm font-medium rounded-lg hover:bg-slate-50"
            >
              {t.nav.map}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('forum');
                setMobileOpen(false);
              }}
              className="text-left px-3 py-2 text-sm font-medium rounded-lg hover:bg-slate-50"
            >
              {t.nav.forum}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('analytics');
                setMobileOpen(false);
              }}
              className="text-left px-3 py-2 text-sm font-medium rounded-lg hover:bg-slate-50"
            >
              {t.nav.analytics}
            </button>
            <button
              type="button"
              onClick={() => handleNavSection('how-it-works')}
              className="text-left px-3 py-2 text-sm font-medium rounded-lg hover:bg-slate-50"
            >
              {t.nav.howItWorks}
            </button>
            <button
              type="button"
              onClick={() => handleNavSection('about-project')}
              className="text-left px-3 py-2 text-sm font-medium rounded-lg hover:bg-slate-50"
            >
              {t.nav.about}
            </button>
            {user && (
              <button
                type="button"
                onClick={() => {
                  setActiveView('cabinet');
                  setMobileOpen(false);
                }}
                className="text-left px-3 py-2 text-sm font-medium rounded-lg hover:bg-slate-50"
              >
                {t.nav.cabinet}
              </button>
            )}
            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => {
                  setActiveView('admin');
                  setMobileOpen(false);
                }}
                className="text-left px-3 py-2 text-sm font-medium text-teal-700 rounded-lg hover:bg-teal-50"
              >
                {t.nav.admin}
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
            <div className="flex items-center bg-slate-100 rounded-lg p-0.5 text-xs font-medium">
              {(['ru', 'kz', 'en'] as Language[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`px-2.5 py-1 rounded-md uppercase ${
                    lang === code ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
            {user ? (
              <button
                type="button"
                onClick={() => {
                  logout();
                  setMobileOpen(false);
                }}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg"
              >
                {t.nav.logout} ({user.name})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthModalOpen(true);
                  setMobileOpen(false);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
              >
                {t.nav.login}
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
