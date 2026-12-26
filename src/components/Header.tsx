import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export type AppView = 'list' | 'form' | 'history' | 'admin';

interface HeaderProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
}

export function Header({ currentView, onNavigate }: HeaderProps) {
  const { authReady, user, profile, isAdmin, isSigningIn, signInWithGoogle, signOutUser } =
    useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [menuOpen]);

  const displayName = profile?.displayName || user?.displayName || user?.email || 'ユーザー';

  return (
    <header className="sticky top-0 z-40 h-16 bg-white/92 backdrop-blur-md border-b border-[#dceaf2]">
      <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Official CSM-Forms logo */}
        <button
          type="button"
          onClick={() => onNavigate('list')}
          aria-label="CSM-Forms ホームへ戻る"
          className="inline-flex items-center hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
        >
          <img
            src="/assets/aistudio/CSM-Forms____03e0ba4d.png"
            alt="CSM-Forms"
            className="h-6 sm:h-7 w-auto object-contain block"
          />
        </button>

        {/* Zone 2: Concise single-line nav links */}
        <nav
          aria-label="メインナビゲーション"
          className="hidden sm:flex items-center gap-6 text-sm font-medium text-[#536878]"
        >
          <button
            type="button"
            onClick={() => onNavigate('list')}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
              currentView === 'list' || currentView === 'form'
                ? 'border-[#0e7fa8] text-[#132533] font-bold'
                : 'border-transparent hover:text-[#132533]'
            }`}
          >
            フォーム一覧
          </button>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
              currentView === 'history'
                ? 'border-[#0e7fa8] text-[#132533] font-bold'
                : 'border-transparent hover:text-[#132533]'
            }`}
          >
            送信履歴
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                currentView === 'admin'
                  ? 'border-[#0e7fa8] text-[#132533] font-bold'
                  : 'border-transparent hover:text-[#132533]'
              }`}
            >
              管理画面
            </button>
          )}
        </nav>

        {/* Zone 3: Single primary action / signed-in account menu */}
        <div className="flex items-center shrink-0" ref={menuRef}>
          {!authReady ? (
            <div className="w-28 h-9 bg-[#edf5f9] leaf-shape-btn animate-pulse" aria-hidden="true" />
          ) : user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                className="inline-flex items-center gap-2 h-9 px-3 bg-[#f2f9fc] hover:bg-[#e2f2f8] border border-[#c7e6f2] text-[#132533] text-xs font-bold leaf-shape-btn transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span className="w-5 h-5 rounded-full bg-[#0e7fa8] text-white text-[11px] flex items-center justify-center shrink-0">
                    {displayName.slice(0, 1)}
                  </span>
                )}
                <span className="max-w-[110px] truncate">{displayName}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#536878] shrink-0" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white border border-[#dceaf2] leaf-shape-sm shadow-lg shadow-[#132533]/8 p-2 z-50">
                  <div className="px-3 py-2.5 border-b border-[#eaf2f7]">
                    <p className="text-sm font-bold text-[#132533] truncate">{displayName}</p>
                    <p className="text-xs text-[#536878] truncate">{user.email}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <img
                        src="/assets/aistudio/CSM-ID_______3c9593d1.png"
                        alt="CSM-ID"
                        className="h-5 w-auto object-contain shrink-0"
                      />
                      {profile?.csmIdCode && (
                        <span className="text-[11px] font-mono tabular-nums text-[#0c6587]">
                          {profile.csmIdCode}
                        </span>
                      )}
                    </div>
                    {isAdmin && (
                      <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#0f6b69]">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        管理者アカウント
                      </p>
                    )}
                  </div>
                  <div className="py-1 sm:hidden border-b border-[#eaf2f7]">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('list');
                      }}
                      className="w-full text-left px-3 py-2 text-sm text-[#2f4354] hover:bg-[#f2f9fc] rounded-lg"
                    >
                      フォーム一覧
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('history');
                      }}
                      className="w-full text-left px-3 py-2 text-sm text-[#2f4354] hover:bg-[#f2f9fc] rounded-lg"
                    >
                      送信履歴
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate('admin');
                        }}
                        className="w-full text-left px-3 py-2 text-sm text-[#2f4354] hover:bg-[#f2f9fc] rounded-lg"
                      >
                        管理画面
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void signOutUser();
                    }}
                    className="w-full mt-1 flex items-center gap-2 px-3 py-2 text-sm text-[#536878] hover:text-[#132533] hover:bg-[#f2f9fc] rounded-lg transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    ログアウト
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={isSigningIn}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 bg-white hover:bg-[#f2f9fc] disabled:opacity-60 border border-[#b9dfee] hover:border-[#58bde0] text-[#132533] text-xs font-bold leaf-shape-btn transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <img
                src="/assets/aistudio/CSM-ID_______3c9593d1.png"
                alt="CSM-ID"
                className="h-5 w-auto object-contain block shrink-0"
              />
              <span>{isSigningIn ? '接続中...' : 'ログイン'}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
