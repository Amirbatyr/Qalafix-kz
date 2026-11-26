import React from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { HomeView } from './components/HomeView.tsx';
import { MapExplorerView } from './components/MapExplorerView.tsx';
import { ForumView } from './components/ForumView.tsx';
import { AnalyticsDashboardView } from './components/AnalyticsDashboardView.tsx';
import { CabinetView } from './components/CabinetView.tsx';
import { AdminPanelView } from './components/AdminPanelView.tsx';
import { IssueDetailModal } from './components/IssueDetailModal.tsx';
import { ReportIssueModal } from './components/ReportIssueModal.tsx';
import { AuthModal } from './components/AuthModal.tsx';

const Shell: React.FC = () => {
  const { activeView, setActiveView, t, toasts } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <Navbar />

      <main className="flex-1">
        {activeView === 'home' && <HomeView />}
        {activeView === 'map' && <MapExplorerView />}
        {activeView === 'forum' && <ForumView />}
        {activeView === 'analytics' && <AnalyticsDashboardView />}
        {activeView === 'cabinet' && <CabinetView />}
        {activeView === 'admin' && <AdminPanelView />}
      </main>

      <footer className="bg-white border-t border-slate-200 py-6">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-slate-900">{t.brand}</span>
            <span aria-hidden="true">·</span>
            <span>{t.slogan}</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveView('map')}
              className="hover:text-slate-900 cursor-pointer"
            >
              {t.nav.map}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('forum')}
              className="hover:text-slate-900 cursor-pointer"
            >
              {t.nav.forum}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('analytics')}
              className="hover:text-slate-900 cursor-pointer"
            >
              {t.nav.analytics}
            </button>
            <span>© 2026 QalaFix KZ</span>
          </div>
        </div>
      </footer>

      <IssueDetailModal />
      <ReportIssueModal />
      <AuthModal />

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-[60] space-y-2 max-w-sm">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold ${
                toast.type === 'error'
                  ? 'bg-rose-600 text-white border-rose-700'
                  : toast.type === 'success'
                  ? 'bg-slate-900 text-white border-slate-800'
                  : 'bg-white text-slate-900 border-slate-200'
              }`}
            >
              {toast.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
