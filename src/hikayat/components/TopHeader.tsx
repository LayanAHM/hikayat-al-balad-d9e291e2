import { useState, useRef, useEffect } from 'react';
import {
  BookOpen,
  Compass,
  Map as MapIcon,
  User,
  Sun,
  Moon,
  Globe,
  ChevronDown,
} from 'lucide-react';
import type { AppScreen, LanguageCode, UserProfile } from '../types';
import { LANGUAGES, type UIStrings } from '../data/i18n';

interface TopHeaderProps {
  screen: AppScreen;
  onNavigate: (s: AppScreen) => void;
  lang: LanguageCode;
  onChangeLang: (lang: LanguageCode) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  user: UserProfile | null;
  t: UIStrings;
}

export function TopHeader({
  screen,
  onNavigate,
  lang,
  onChangeLang,
  darkMode,
  onToggleDark,
  user,
  t,
}: TopHeaderProps) {
  const [langOpen, setLangOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const currentLangMeta = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];
  const showMainNav = Boolean(user && screen !== 'login' && screen !== 'location');

  const navItems: { id: AppScreen; label: string; icon: typeof BookOpen }[] = [
    { id: 'shelf', label: t.navShelf, icon: BookOpen },
    { id: 'route', label: t.navRoute, icon: Compass },
    { id: 'map', label: t.navMap, icon: MapIcon },
    { id: 'account', label: t.navAccount, icon: User },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#dfd4c1] bg-[#faf6ee]/95 backdrop-blur-md dark:border-[#35291f] dark:bg-[#19130e]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            dir="rtl"
            onClick={() => onNavigate(user ? 'shelf' : 'login')}
            className="flex min-h-[44px] items-center gap-2.5 text-start transition-opacity hover:opacity-85"
          >
            <svg
              width="28"
              height="32"
              viewBox="0 0 30 34"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect x="3" y="2" width="24" height="5" rx="1" fill="#228268" />
              <rect x="1" y="7" width="28" height="22" rx="2" fill="#1E4620" />
              <path
                d="M8 7v22M15 7v22M22 7v22M1 14h28M1 21h28"
                stroke="#228268"
                strokeWidth="1.6"
              />
              <rect x="0" y="29" width="30" height="3" rx="1" fill="#5D3A21" />
            </svg>
            <span className="font-display text-[21px] font-bold leading-none text-[#5D3A21] whitespace-nowrap md:text-[26px] dark:text-[#E2C29A]">
              {t.appName}
            </span>
          </button>

          {showMainNav && (
            <nav className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  screen === item.id || (screen === 'landmark' && item.id === 'shelf');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={`flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#5D3A21] text-[#faf6ee] dark:bg-[#E2C29A] dark:text-[#19130e]'
                        : 'text-[#5b4737] hover:bg-[#ede3d2] hover:text-[#2a1d13] dark:text-[#c7b7a3] dark:hover:bg-[#2a2018] dark:hover:text-[#f3eadc]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setLangOpen((v) => !v)}
                aria-label={t.languageLabel}
                aria-expanded={langOpen}
                className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#d7cab4] bg-[#fffdf8] px-2.5 py-1.5 text-xs font-medium text-[#3b2c1e] transition-colors hover:bg-[#f0e7d8] dark:border-[#3f3125] dark:bg-[#241b14] dark:text-[#ebd8be] dark:hover:bg-[#2f231a]"
              >
                <Globe className="h-4 w-4 shrink-0 text-[#228268] dark:text-[#4eb396]" />
                <span className="whitespace-nowrap">{currentLangMeta.nativeName}</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-70" />
              </button>

              {langOpen && (
                <div
                  className="absolute end-0 mt-1.5 w-48 overflow-hidden rounded-xl border border-[#d7cab4] bg-[#fffdf8] py-1 shadow-lg dark:border-[#3f3125] dark:bg-[#241b14]"
                  role="menu"
                >
                  {LANGUAGES.map((l) => {
                    const selected = l.code === lang;
                    return (
                      <button
                        key={l.code}
                        type="button"
                        role="menuitem"
                        dir={l.dir}
                        onClick={() => {
                          onChangeLang(l.code);
                          setLangOpen(false);
                        }}
                        className={`flex w-full items-center justify-between px-3.5 py-2.5 text-sm transition-colors ${
                          selected
                            ? 'bg-[#efe4d2] font-semibold text-[#5D3A21] dark:bg-[#35281d] dark:text-[#E2C29A]'
                            : 'text-[#3b2c1e] hover:bg-[#f6efe3] dark:text-[#e5d8c5] dark:hover:bg-[#2d2219]'
                        }`}
                      >
                        <span className={l.isUrdu ? 'font-urdu leading-relaxed' : ''}>
                          {l.nativeName}
                        </span>
                        {selected && <span aria-hidden="true">✓</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleDark}
              aria-label={darkMode ? t.lightMode : t.darkMode}
              title={darkMode ? t.lightMode : t.darkMode}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#d7cab4] bg-[#fffdf8] text-[#4b3827] transition-colors hover:bg-[#f0e7d8] dark:border-[#3f3125] dark:bg-[#241b14] dark:text-[#E2C29A] dark:hover:bg-[#2f231a]"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {showMainNav && (
        <nav
          aria-label="Mobile Navigation"
          className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 border-t border-[#dfd4c1] bg-[#faf6ee]/95 backdrop-blur-md md:hidden dark:border-[#35291f] dark:bg-[#19130e]/95"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              screen === item.id || (screen === 'landmark' && item.id === 'shelf');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition-colors ${
                  active
                    ? 'text-[#5D3A21] dark:text-[#E2C29A]'
                    : 'text-[#75614e] dark:text-[#a89682]'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'stroke-[2.3]' : ''}`} />
                <span className="max-w-full truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
