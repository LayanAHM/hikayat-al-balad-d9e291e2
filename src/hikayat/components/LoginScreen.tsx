import { useState, type FormEvent } from 'react';
import type { LanguageCode } from '../types';
import {
  AUTH_ERROR_COPY,
  AuthError,
  continueAsGuest,
  normalizeUsername,
  signInWithUsername,
  signUpWithUsername,
} from '../backend';
import type { UIStrings } from '../data/i18n';

interface LoginScreenProps {
  t: UIStrings;
  onAuthSuccess: () => void;
}

const LOGIN_COPY: Record<
  LanguageCode,
  {
    eyebrow: string;
    titleLine1: string;
    titleLine2: string;
    subtitle: string;
    usernameLabel: string;
    usernamePlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    signInBtn: string;
    createAccountBtn: string;
    guestBtn: string;
    guestNote: string;
    missingFields: string;
  }
> = {
  ar: {
    eyebrow: 'جدة التاريخية · البلد',
    titleLine1: 'كل بيت في البلد',
    titleLine2: 'عنده حكاية',
    subtitle: 'ادخل بحسابك وكمّل جولتك من حيث وقفت، أو ابدأ كضيف على طول.',
    usernameLabel: 'اسم المستخدم',
    usernamePlaceholder: 'مثال: layan_m',
    passwordLabel: 'كلمة المرور',
    passwordPlaceholder: '••••••••',
    signInBtn: 'تسجيل الدخول',
    createAccountBtn: 'إنشاء حساب جديد',
    guestBtn: 'الدخول كضيف',
    guestNote: 'الضيف ما ينحفظ تقدمه. إذا سوّى حساب بعدين ينتقل تقدمه لحسابه.',
    missingFields: 'اكتب اسم المستخدم وكلمة المرور (٦ أحرف على الأقل).',
  },
  en: {
    eyebrow: 'Historic Jeddah · Al-Balad',
    titleLine1: 'Every house in Al-Balad',
    titleLine2: 'has a story',
    subtitle: 'Sign in to continue your tour from where you stopped, or start right away as a guest.',
    usernameLabel: 'Username',
    usernamePlaceholder: 'e.g. layan_m',
    passwordLabel: 'Password',
    passwordPlaceholder: '••••••••',
    signInBtn: 'Sign in',
    createAccountBtn: 'Create new account',
    guestBtn: 'Continue as guest',
    guestNote: 'Guest progress is not saved. If you create an account later, your progress moves to it.',
    missingFields: 'Enter a username and a password (at least 6 characters).',
  },
  ur: {
    eyebrow: 'تاریخی جدہ · البلد',
    titleLine1: 'البلد کے ہر گھر میں',
    titleLine2: 'ایک کہانی ہے',
    subtitle: 'جہاں سے آپ رکے تھے وہاں سے سیر جاری رکھنے کے لیے سائن ان کریں، یا فوراً مہمان کے طور پر شروع کریں۔',
    usernameLabel: 'صارف کا نام',
    usernamePlaceholder: 'مثال: layan_m',
    passwordLabel: 'پاس ورڈ',
    passwordPlaceholder: '••••••••',
    signInBtn: 'سائن ان',
    createAccountBtn: 'نیا اکاؤنٹ بنائیں',
    guestBtn: 'مہمان کے طور پر داخل ہوں',
    guestNote: 'مہمان کی پیش رفت محفوظ نہیں رہتی۔ اگر بعد میں اکاؤنٹ بنائیں تو پیش رفت منتقل ہو جائے گی۔',
    missingFields: 'صارف کا نام اور پاس ورڈ (کم از کم 6 حروف) درج کریں۔',
  },
  id: {
    eyebrow: 'Jeddah Bersejarah · Al-Balad',
    titleLine1: 'Setiap rumah di Al-Balad',
    titleLine2: 'punya sebuah kisah',
    subtitle: 'Masuk untuk melanjutkan tur dari tempat terakhir, atau langsung mulai sebagai tamu.',
    usernameLabel: 'Nama pengguna',
    usernamePlaceholder: 'contoh: layan_m',
    passwordLabel: 'Kata sandi',
    passwordPlaceholder: '••••••••',
    signInBtn: 'Masuk',
    createAccountBtn: 'Buat akun baru',
    guestBtn: 'Masuk sebagai tamu',
    guestNote: 'Progres tamu tidak tersimpan. Jika membuat akun nanti, progres akan dipindahkan.',
    missingFields: 'Masukkan nama pengguna dan kata sandi (minimal 6 karakter).',
  },
  tr: {
    eyebrow: 'Tarihi Cidde · El-Beled',
    titleLine1: "El-Beled'deki her evin",
    titleLine2: 'bir hikayesi var',
    subtitle: 'Kaldığınız yerden devam etmek için giriş yapın veya hemen misafir olarak başlayın.',
    usernameLabel: 'Kullanıcı adı',
    usernamePlaceholder: 'örnek: layan_m',
    passwordLabel: 'Şifre',
    passwordPlaceholder: '••••••••',
    signInBtn: 'Giriş yap',
    createAccountBtn: 'Yeni hesap oluştur',
    guestBtn: 'Misafir olarak gir',
    guestNote: 'Misafir ilerlemesi kaydedilmez. Daha sonra hesap oluşturursanız ilerlemeniz aktarılır.',
    missingFields: 'Kullanıcı adı ve en az 6 karakterlik şifre girin.',
  },
  fr: {
    eyebrow: 'Djeddah historique · Al-Balad',
    titleLine1: 'Chaque maison d’Al-Balad',
    titleLine2: 'a une histoire',
    subtitle: 'Connectez-vous pour reprendre votre visite là où vous l’avez laissée, ou commencez en invité.',
    usernameLabel: 'Nom d’utilisateur',
    usernamePlaceholder: 'ex. : layan_m',
    passwordLabel: 'Mot de passe',
    passwordPlaceholder: '••••••••',
    signInBtn: 'Se connecter',
    createAccountBtn: 'Créer un compte',
    guestBtn: 'Entrer en invité',
    guestNote: 'La progression invité n’est pas conservée. Si vous créez un compte ensuite, elle y sera transférée.',
    missingFields: 'Saisissez un nom d’utilisateur et un mot de passe (6 caractères minimum).',
  },
};

const NAV_SHELF_TO_LANG: Record<string, LanguageCode> = {
  المعالم: 'ar',
  Landmarks: 'en',
  مقامات: 'ur',
  Situs: 'id',
  Mekanlar: 'tr',
  Monuments: 'fr',
};

function getLangFromStrings(t: UIStrings): LanguageCode {
  return NAV_SHELF_TO_LANG[t.navShelf] ?? 'ar';
}

export function LoginScreen({ t, onAuthSuccess }: LoginScreenProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loadingAction, setLoadingAction] = useState<'signin' | 'register' | 'guest' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const lang = getLangFromStrings(t);
  const copy = LOGIN_COPY[lang];

  const validate = () => {
    const clean = normalizeUsername(username);
    if (clean.length < 2 || password.length < 6) {
      setError(copy.missingFields);
      return null;
    }
    return clean;
  };

  const showAuthError = (err: unknown) => {
    const kind = err instanceof AuthError ? err.kind : 'connection';
    setError(AUTH_ERROR_COPY[lang][kind]);
  };

  const handleSignIn = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const clean = validate();
    if (!clean) return;
    setError(null);
    setLoadingAction('signin');
    try {
      await signInWithUsername(clean, password);
      onAuthSuccess();
    } catch (err) {
      showAuthError(err);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleRegister = async () => {
    const clean = validate();
    if (!clean) return;
    setError(null);
    setLoadingAction('register');
    try {
      await signUpWithUsername(clean, password, lang);
      onAuthSuccess();
    } catch (err) {
      showAuthError(err);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleGuest = async () => {
    setError(null);
    setLoadingAction('guest');
    try {
      await continueAsGuest(lang);
      onAuthSuccess();
    } catch (err) {
      showAuthError(err);
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <div className="min-h-[calc(100vh-65px)] bg-[#F4EDE1] px-4 py-5 transition-colors md:px-8 md:py-12 dark:bg-[#16110D]">
      <div className="mx-auto grid max-w-[1240px] grid-cols-1 gap-6 md:grid-cols-12 md:items-center md:gap-12">
        {/* Hero photo: top on mobile (220px), left column on desktop (540px) */}
        <div className="md:order-2 md:col-span-6">
          <img
            src="/images/landmarks/al-balad-intro.jpg"
            alt={t.appName}
            className="h-[220px] w-full rounded-[24px] object-cover shadow-xs md:h-[540px]"
          />
        </div>

        {/* Text + Form column: below photo on mobile, right column on desktop */}
        <div className="md:order-1 md:col-span-6">
          <div className="md:max-w-[440px]">
            <p className="text-xs font-medium text-[#7B6B5B] dark:text-[#A89682]">
              {copy.eyebrow}
            </p>

            <h1 className="font-display mt-2 text-[32px] font-bold leading-[1.1] text-[#5D3A21] md:text-[48px] dark:text-[#E2C29A]">
              <span className="block">{copy.titleLine1}</span>
              <span className="block">{copy.titleLine2}</span>
            </h1>

            <p className="mt-3 text-sm leading-relaxed text-[#6E6053] dark:text-[#B9A795]">
              {copy.subtitle}
            </p>

            <form onSubmit={handleSignIn} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="mb-1.5 block text-sm font-medium text-[#3B2C1E] dark:text-[#E5D8C5]"
                >
                  {copy.usernameLabel}
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={copy.usernamePlaceholder}
                  className="h-[50px] w-full rounded-[12px] border border-[#E2D4BE] bg-[#FFFBF4] px-3.5 text-sm text-[#2A1D13] placeholder-[#9D8E7E] outline-none focus:border-[#5D3A21] dark:border-[#3A2E24] dark:bg-[#221A14] dark:text-[#F3EADC] dark:placeholder-[#7C6B5B] dark:focus:border-[#E2C29A]"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-sm font-medium text-[#3B2C1E] dark:text-[#E5D8C5]"
                >
                  {copy.passwordLabel}
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={copy.passwordPlaceholder}
                  className="h-[50px] w-full rounded-[12px] border border-[#E2D4BE] bg-[#FFFBF4] px-3.5 text-sm text-[#2A1D13] placeholder-[#9D8E7E] outline-none focus:border-[#5D3A21] dark:border-[#3A2E24] dark:bg-[#221A14] dark:text-[#F3EADC] dark:placeholder-[#7C6B5B] dark:focus:border-[#E2C29A]"
                />
              </div>

              {error && (
                <p className="rounded-[10px] border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loadingAction !== null}
                className="flex h-[52px] w-full items-center justify-center rounded-[12px] bg-[#5D3A21] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#4b2e1a] disabled:opacity-60 dark:bg-[#C8945C] dark:text-[#19130E] dark:hover:bg-[#d8a671]"
              >
                {loadingAction === 'signin' ? t.authLoading : copy.signInBtn}
              </button>

              <div className="flex flex-wrap gap-[12px]">
                <button
                  type="button"
                  disabled={loadingAction !== null}
                  onClick={() => void handleRegister()}
                  className="flex min-h-[48px] flex-1 min-w-[140px] items-center justify-center rounded-[12px] border-[1.5px] border-[#5D3A21] bg-transparent px-3 text-sm font-semibold text-[#5D3A21] transition-colors hover:bg-[#5D3A21]/8 disabled:opacity-60 dark:border-[#E2C29A] dark:text-[#E2C29A] dark:hover:bg-[#E2C29A]/10"
                >
                  {loadingAction === 'register' ? t.authLoading : copy.createAccountBtn}
                </button>

                <button
                  type="button"
                  disabled={loadingAction !== null}
                  onClick={() => void handleGuest()}
                  className="flex min-h-[48px] flex-1 min-w-[140px] items-center justify-center rounded-[12px] bg-[#E6D9C3] px-3 text-sm font-semibold text-[#3B2C1E] transition-colors hover:bg-[#dacab0] disabled:opacity-60 dark:bg-[#2C221A] dark:text-[#E2C29A] dark:hover:bg-[#382B20]"
                >
                  {copy.guestBtn}
                </button>
              </div>
            </form>

            <p className="mt-4 text-xs leading-relaxed text-[#7B6B5B] dark:text-[#A89682]">
              {copy.guestNote}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
