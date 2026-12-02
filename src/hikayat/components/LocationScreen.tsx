import { useState } from 'react';
import { MapPin, Navigation, ListFilter } from 'lucide-react';
import type { Landmark, LanguageCode } from '../types';
import type { UIStrings } from '../data/i18n';

interface LocationScreenProps {
  landmarks: Landmark[];
  lang: LanguageCode;
  t: UIStrings;
  onGpsResolved: (coords: { lat: number; lng: number }) => void;
  onPickLandmarkOrigin: (landmarkId: string) => void;
  onSkip: () => void;
}

export function LocationScreen({
  landmarks,
  lang,
  t,
  onGpsResolved,
  onPickLandmarkOrigin,
  onSkip,
}: LocationScreenProps) {
  const [locating, setLocating] = useState(false);
  const [showManualList, setShowManualList] = useState(false);
  const [denied, setDenied] = useState(false);

  const requestGps = () => {
    if (!('geolocation' in navigator)) {
      setDenied(true);
      setShowManualList(true);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onGpsResolved({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        setLocating(false);
        setDenied(true);
        setShowManualList(true);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
      <div className="rounded-2xl border border-[#dcd0bc] bg-[#fffdf8] p-6 shadow-xs sm:p-8 dark:border-[#382b20] dark:bg-[#211a14]">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#efe4d2] text-[#6b4423] dark:bg-[#35281d] dark:text-[#d4a373]">
          <MapPin className="h-6 w-6" />
        </div>

        <h1 className="font-display mt-4 text-2xl font-bold text-[#2a1d13] sm:text-3xl dark:text-[#f3eadc]">
          {t.locationTitle}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#62503f] dark:text-[#c7b7a3]">
          {t.locationSubtitle}
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={requestGps}
            disabled={locating}
            className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#6b4423] px-5 py-2.5 text-sm font-semibold text-[#faf6ee] transition-colors hover:bg-[#57361b] disabled:opacity-60 dark:bg-[#c8945c] dark:text-[#19130e] dark:hover:bg-[#d8a773]"
          >
            <Navigation className="h-4 w-4" />
            <span>{locating ? t.locatingBtn : t.allowLocationBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowManualList(true)}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#cfbda1] bg-[#f7f1e5] px-4 py-2.5 text-sm font-medium text-[#3b2c1e] transition-colors hover:bg-[#ede3d2] dark:border-[#463628] dark:bg-[#2a2018] dark:text-[#ebd8be] dark:hover:bg-[#35291f]"
          >
            <ListFilter className="h-4 w-4" />
            <span>{t.chooseManuallyBtn}</span>
          </button>
        </div>

        {showManualList && (
          <div className="mt-6 border-t border-[#e5dac6] pt-5 dark:border-[#382b20]">
            {denied && (
              <p className="mb-4 rounded-xl border border-amber-300/70 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                {t.locationDeniedHint}
              </p>
            )}

            <div className="grid gap-2.5 sm:grid-cols-2">
              {landmarks.map((lm) => (
                <button
                  key={lm.id}
                  type="button"
                  onClick={() => onPickLandmarkOrigin(lm.id)}
                  className="flex min-h-[54px] items-center gap-3 rounded-xl border border-[#e3d7c3] bg-[#faf6ee] p-2.5 text-start transition-colors hover:border-[#8b5a2b] hover:bg-[#f2eadb] dark:border-[#382b20] dark:bg-[#19130e] dark:hover:border-[#c8945c] dark:hover:bg-[#281f17]"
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
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 text-center">
          <button
            type="button"
            onClick={onSkip}
            className="text-xs font-medium text-[#75614e] underline-offset-4 hover:underline dark:text-[#a89682]"
          >
            {t.skipLocationBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
