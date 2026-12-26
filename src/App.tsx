import { useCallback, useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { FormDetailView } from './components/FormDetailView';
import { FormDirectoryView } from './components/FormDirectoryView';
import { Header, type AppView } from './components/Header';
import { HistoryView } from './components/HistoryView';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DEFAULT_FORMS } from './lib/defaults';
import { fetchPublicForms } from './lib/firestoreService';
import type { StudioForm } from './types/forms';

const RESERVED_PATHS = new Set(['', 'index.html', 'history', 'admin']);

function readRouteFromLocation(): { view: AppView; formId: string | null } {
  const params = new URLSearchParams(window.location.search);
  const formParam = params.get('form')?.trim();
  if (formParam) {
    return { view: 'form', formId: formParam };
  }

  const cleanPath = window.location.pathname.replace(/^\/+|\/+$/g, '');
  if (cleanPath === 'history') return { view: 'history', formId: null };
  if (cleanPath === 'admin') return { view: 'admin', formId: null };
  if (cleanPath && !RESERVED_PATHS.has(cleanPath) && !cleanPath.includes('/')) {
    return { view: 'form', formId: decodeURIComponent(cleanPath) };
  }

  return { view: 'list', formId: null };
}

function FormsAppShell() {
  const { isAdmin, authError, clearAuthError } = useAuth();
  const initialRoute = useMemo(() => readRouteFromLocation(), []);

  const [currentView, setCurrentView] = useState<AppView>(initialRoute.view);
  const [selectedFormId, setSelectedFormId] = useState<string | null>(initialRoute.formId);

  const [forms, setForms] = useState<StudioForm[]>(DEFAULT_FORMS);
  const [formsLoading, setFormsLoading] = useState(true);
  const [formsError, setFormsError] = useState<string | null>(null);

  const loadPublicForms = useCallback(async () => {
    setFormsLoading(true);
    setFormsError(null);
    const { forms: loaded, fromCacheFallback } = await fetchPublicForms();
    setForms(loaded);
    if (fromCacheFallback) {
      setFormsError('一部フォームの最新情報を取得できなかったため、常設フォームのみ表示しています。');
    }
    setFormsLoading(false);
  }, []);

  useEffect(() => {
    void loadPublicForms();
  }, [loadPublicForms]);

  // Sync SPA navigation with browser back/forward buttons
  useEffect(() => {
    const handlePopState = () => {
      const next = readRouteFromLocation();
      setCurrentView(next.view);
      setSelectedFormId(next.formId);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Redirect non-admins away from admin view cleanly
  useEffect(() => {
    if (currentView === 'admin' && !isAdmin) {
      setCurrentView('list');
    }
  }, [currentView, isAdmin]);

  const navigateTo = useCallback((view: AppView, formId: string | null = null) => {
    setCurrentView(view);
    setSelectedFormId(formId);

    const url = new URL(window.location.href);
    url.searchParams.delete('form');

    if (view === 'form' && formId) {
      url.pathname = '/';
      url.searchParams.set('form', formId);
    } else if (view === 'history') {
      url.pathname = '/history';
    } else if (view === 'admin') {
      url.pathname = '/admin';
    } else {
      url.pathname = '/';
    }

    window.history.pushState({}, '', `${url.pathname}${url.search}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const formsById = useMemo(() => {
    const map = new Map<string, StudioForm>();
    for (const def of DEFAULT_FORMS) map.set(def.id, def);
    for (const f of forms) map.set(f.id, f);
    return map;
  }, [forms]);

  const activeForm = selectedFormId ? formsById.get(selectedFormId) ?? null : null;

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        currentView={currentView}
        onNavigate={(view) => navigateTo(view, null)}
      />

      {authError && (
        <div
          role="alert"
          className="max-w-5xl w-full mx-auto px-4 sm:px-6 pt-4"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#fdf6f5] border border-[#ebd0cc] rounded-xl text-xs sm:text-sm text-[#7e3b33]">
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              aria-label="閉じる"
              className="p-1 hover:bg-[#f7e7e5] rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {currentView === 'form' && activeForm ? (
          <FormDetailView
            form={activeForm}
            formsById={formsById}
            onBack={() => navigateTo('list')}
          />
        ) : currentView === 'form' && selectedFormId && !formsLoading ? (
          <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center">
            <div className="bg-white border border-[#dceaf2] leaf-shape p-8">
              <h1 className="text-xl font-bold text-[#132533] mb-2">
                指定されたフォームが見つかりません
              </h1>
              <p className="text-sm text-[#536878] mb-6 leading-relaxed">
                受付が終了しているか、URLが変更された可能性があります。現在受付中の窓口は一覧画面からご確認ください。
              </p>
              <button
                type="button"
                onClick={() => navigateTo('list')}
                className="px-5 py-2.5 text-sm font-bold text-white bg-[#0e7fa8] hover:bg-[#0c6587] leaf-shape-btn transition-colors cursor-pointer"
              >
                フォーム一覧に戻る
              </button>
            </div>
          </div>
        ) : currentView === 'history' ? (
          <HistoryView
            formsById={formsById}
            onBack={() => navigateTo('list')}
          />
        ) : currentView === 'admin' && isAdmin ? (
          <AdminDashboard onFormsMutated={loadPublicForms} />
        ) : (
          <FormDirectoryView
            forms={forms}
            isLoading={formsLoading}
            errorMessage={formsError}
            onRetry={() => void loadPublicForms()}
            onSelectForm={(form) => navigateTo('form', form.id)}
          />
        )}
      </main>

      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <FormsAppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
