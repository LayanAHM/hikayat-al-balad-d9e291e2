import { useState, type FormEvent } from 'react';
import { Check, LogOut, MapPin, UserPlus, User } from 'lucide-react';
import type { Landmark, LanguageCode, UserProfile } from '../types';
import { AUTH_ERROR_COPY, AuthError, normalizeUsername, upgradeGuest } from '../backend';
import type { UIStrings } from '../data/i18n';
import { formatNumber } from '../utils/numberFormat';

interface AccountScreenProps {
  user: UserProfile;
  landmarks: Landmark[];
  lang: LanguageCode;
  t: UIStrings;
  onUpgradeGuest: () => void;
  onSignOut: () => void;
  onOpenLandmark: (landmarkId: string) => void;
  onChangeLocation: () => void;
}

const LOGIN_USERNAME_LABEL: Record<LanguageCode, string> = {
  ar: 'اسم المستخدم',
  en: 'Username',
  ur: 'صارف کا نام',
  id: 'Nama pengguna',
  tr: 'Kullanıcı adı',
  fr: 'Nom d’utilisateur',
};

export function AccountScreen({
  user,
  landmarks,
  lang,
  t,
  onUpgradeGuest,
  onSignOut,
  onOpenLandmark,
  onChangeLocation,
}: AccountScreenProps) {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visitedLandmarks = landmarks.filter((l) => user.visitedIds.includes(l.id));
  const progressPct = landmarks.length
    ? Math.round((visitedLandmarks.length / landmarks.length) * 100)
    : 0;

  const handleCreateAccountFromGuest = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const clean = normalizeUsername(name);
    try {
      await upgradeGuest(clean, password);
      onUpgradeGuest();
    } catch (err) {
      const kind = err instanceof AuthError ? err.kind : 'connection';
      setError(AUTH_ERROR_COPY[lang][kind]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-6 sm:px-6 md:pb-14">
      <h1 className="font-display text-2xl font-bold text-[#2a1d13] sm:text-3xl dark:text-[#f3eadc]">
        {t.accountTitle}
      </h1>

      {/* Profile Status */}
      <div className="mt-5 rounded-2xl border border-[#dcd0bc] bg-[#fffdf8] p-5 shadow-xs dark:border-[#382b20] dark:bg-[#211a14]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#efe4d2] text-[#6b4423] dark:bg-[#35281d] dark:text-[#d4a373]">
              <User className="h-6 w-6" />
            </div>
            <div>
              {user.isGuest ? (
                <>
                  <h2 className="font-display text-lg font-bold text-[#2a1d13] dark:text-[#f3eadc]">
                    {t.guestStatusTitle}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6e5a47] dark:text-[#b4a390]">
                    {t.guestStatusDesc}
                  </p>
                </>
              ) : (
                <>
                  <div className="text-xs text-[#6e5a47] dark:text-[#b4a390]">{t.signedInAs}</div>
                  <h2 className="font-display text-lg font-bold text-[#2a1d13] dark:text-[#f3eadc]">
                    {user.name}
                  </h2>
                  <div className="text-xs text-[#75614e] dark:text-[#a89682]" dir="ltr">
                    {user.email}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onChangeLocation}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#cfbda1] bg-[#f7f1e5] px-3.5 py-2 text-xs font-semibold text-[#3b2c1e] hover:bg-[#ede3d2] dark:border-[#463628] dark:bg-[#2a2018] dark:text-[#ebd8be]"
            >
              <MapPin className="h-4 w-4" />
              <span>{t.changeLocationBtn}</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#d8c4b8] bg-[#fffdf8] px-3.5 py-2 text-xs font-semibold text-[#7b2d1d] hover:bg-red-50 dark:border-[#4d2f27] dark:bg-[#211a14] dark:text-red-300 dark:hover:bg-red-950/30"
            >
              <LogOut className="h-4 w-4" />
              <span>{t.signOutBtn}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Progress */}
      <div className="mt-5 rounded-2xl border border-[#dcd0bc] bg-[#fffdf8] p-5 shadow-xs dark:border-[#382b20] dark:bg-[#211a14]">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#2a1d13] dark:text-[#f3eadc]">
            {t.progressTitle}
          </h2>
          <span className="text-sm font-bold text-[#6b4423] tabular-nums dark:text-[#d4a373]">
            {formatNumber(lang, visitedLandmarks.length)} / {formatNumber(lang, landmarks.length)}
          </span>
        </div>

        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#ebe2d2] dark:bg-[#32261c]">
          <div
            className="h-full rounded-full bg-[#6b4423] transition-all duration-300 dark:bg-[#c8945c]"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <h3 className="mt-5 text-sm font-semibold text-[#4b3827] dark:text-[#d9cbb7]">
          {t.visitedLandmarksTitle}
        </h3>

        {visitedLandmarks.length === 0 ? (
          <p className="mt-2 text-xs text-[#75614e] dark:text-[#a89682]">{t.noVisitedYet}</p>
        ) : (
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {visitedLandmarks.map((lm) => (
              <button
                key={lm.id}
                type="button"
                onClick={() => onOpenLandmark(lm.id)}
                className="flex items-center gap-3 rounded-xl border border-[#e3d7c3] bg-[#faf6ee] p-2.5 text-start transition-colors hover:border-[#8b5a2b] dark:border-[#382b20] dark:bg-[#19130e]"
              >
                <img
                  src={lm.image}
                  alt={lm.name[lang]}
                  className="h-11 w-11 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-[#2a1d13] dark:text-[#f3eadc]">
                    {lm.name[lang]}
                  </div>
                  <div className="truncate text-xs text-[#75614e] dark:text-[#a89682]">
                    {lm.type[lang]}
                  </div>
                </div>
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600/90 text-white">
                  <Check className="h-3.5 w-3.5" />
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Guest -> Create Account migration */}
      {user.isGuest && (
        <div className="mt-5 rounded-2xl border border-[#cfa878] bg-[#faf3e6] p-5 dark:border-[#5f472d] dark:bg-[#281f16]">
          <div className="flex items-center gap-2 text-base font-bold text-[#5c391b] dark:text-[#e6c294]">
            <UserPlus className="h-5 w-5" />
            <h2 className="font-display">{t.upgradeGuestTitle}</h2>
          </div>

          <form onSubmit={handleCreateAccountFromGuest} className="mt-4 space-y-3.5">
            <div className="grid gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#3b2c1e] dark:text-[#e5d8c5]">
                  {LOGIN_USERNAME_LABEL[lang]}
                </label>
                <input
                  type="text"
                  autoComplete="username"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="layan_m"
                  className="w-full rounded-xl border border-[#d6c9b3] bg-[#fffdf8] px-3 py-2 text-sm text-[#2a1d13] outline-none focus:border-[#8b5a2b] dark:border-[#423326] dark:bg-[#19130e] dark:text-[#f3eadc]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#3b2c1e] dark:text-[#e5d8c5]">
                {t.passwordLabel}
              </label>
              <input
                type="password"
                required
                minLength={6}
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.passwordPlaceholder}
                className="w-full rounded-xl border border-[#d6c9b3] bg-[#fffdf8] px-3 py-2 text-sm text-[#2a1d13] outline-none focus:border-[#8b5a2b] dark:border-[#423326] dark:bg-[#19130e] dark:text-[#f3eadc]"
              />
            </div>

            {error && (
              <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#6b4423] px-4 py-2 text-sm font-semibold text-[#faf6ee] hover:bg-[#57361b] disabled:opacity-60 dark:bg-[#c8945c] dark:text-[#19130e]"
            >
              {loading ? t.authLoading : t.upgradeGuestBtn}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
