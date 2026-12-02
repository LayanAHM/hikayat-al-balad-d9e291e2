import { useState, useMemo, useEffect } from 'react';
import { Check, Compass, Footprints, Minus, Plus, MapPin, Play } from 'lucide-react';
import type { Landmark, LanguageCode } from '../types';
import type { UIStrings } from '../data/i18n';
import {
  VISIT_MIN,
  WALK_SPEED_METERS_PER_MIN,
  MAX_SINGLE_WALK_MIN,
  getDistanceMeters,
} from '../utils/geo';
import {
  formatNumber,
  formatLandmarksPhrase,
  formatMinutesPhrase,
  formatMetersPhrase,
  getMinuteUnitLabel,
  parseLocalizedDigits,
} from '../utils/numberFormat';

interface SuggestedRouteScreenProps {
  landmarks: Landmark[];
  lang: LanguageCode;
  t: UIStrings;
  originCoords: { lat: number; lng: number } | null;
  visitedIds: string[];
  onStartRoute: (routeIds: string[], firstLandmarkId: string) => void;
  onRequestLocation: () => void;
  initialStartMode?: 'beginning' | 'nearest' | null;
  initialMinutes?: number | null;
  onSettingsChange?: (startMode: 'beginning' | 'nearest', minutes: number) => void;
}

const MIN_MINUTES = 15;
const MAX_MINUTES = 600;
const STEP_MINUTES = 15;

interface Coords {
  lat: number;
  lng: number;
}

interface ComputedStop {
  landmark: Landmark;
  walkFromPrevMinutes: number;
  distanceFromPrevMeters: number;
}

interface CountStopsResult {
  count: number;
  used: number;
  stops: ComputedStop[];
}

function walkMin(a: Coords, b: Coords, label?: string): { minutes: number; meters: number } {
  const meters = getDistanceMeters(a.lat, a.lng, b.lat, b.lng);
  const raw = Math.max(1, Math.round(meters / WALK_SPEED_METERS_PER_MIN));
  if (raw > MAX_SINGLE_WALK_MIN) {
    console.warn(
      `[Route] Walk of ${raw} min (${meters} m) exceeds ${MAX_SINGLE_WALK_MIN} min${label ? ` to ${label}` : ''}; capping at ${MAX_SINGLE_WALK_MIN} min.`
    );
    return { minutes: MAX_SINGLE_WALK_MIN, meters };
  }
  return { minutes: raw, meters };
}

function buildRouteOrder(
  landmarks: Landmark[],
  startMode: 'beginning' | 'nearest',
  originCoords: Coords | null
): Landmark[] {
  const copy = [...landmarks];
  if (startMode === 'beginning' || !originCoords) {
    return copy.sort((a, b) => a.order - b.order);
  }
  const remaining = copy;
  const sequence: Landmark[] = [];
  let cur: Coords = originCoords;
  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = getDistanceMeters(cur.lat, cur.lng, remaining[i].lat, remaining[i].lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const [chosen] = remaining.splice(bestIdx, 1);
    sequence.push(chosen);
    cur = chosen;
  }
  return sequence;
}

function countStops(
  routeOrder: Landmark[],
  limitMinutes: number,
  initialPrev: Coords | null
): CountStopsResult {
  let used = 0;
  let count = 0;
  let prev: Coords | null = initialPrev;
  const stops: ComputedStop[] = [];

  for (const landmark of routeOrder) {
    const leg = prev ? walkMin(prev, landmark, landmark.id) : { minutes: 0, meters: 0 };
    if (used + leg.minutes + VISIT_MIN > limitMinutes) break;
    used += leg.minutes + VISIT_MIN;
    count += 1;
    stops.push({
      landmark,
      walkFromPrevMinutes: leg.minutes,
      distanceFromPrevMeters: leg.meters,
    });
    prev = landmark;
  }

  return { count, used, stops };
}

const ROUTE_COPY: Record<
  LanguageCode,
  {
    customTimeLabel: string;
    presetHour: string;
    presetTwoHours: string;
    presetAll: string;
    estimateLine: (lang: LanguageCode, n: number) => string;
    summaryLine: (lang: LanguageCode, n: number, used: number) => string;
    decreaseLabel: string;
    increaseLabel: string;
  }
> = {
  ar: {
    customTimeLabel: 'حدد وقتك',
    presetHour: 'ساعة',
    presetTwoHours: 'ساعتين',
    presetAll: 'عندي وقت',
    estimateLine: (lang, n) =>
      n === 0
        ? 'الوقت ما يكفي لمعلم كامل'
        : `تقدر تزور تقريبًا ${formatLandmarksPhrase(lang, n)}`,
    summaryLine: (lang, n, used) =>
      n === 0
        ? 'الوقت ما يكفي لمعلم كامل'
        : `جولتك: ${formatLandmarksPhrase(lang, n)} في حوالي ${formatMinutesPhrase(lang, used)}`,
    decreaseLabel: 'تقليل الوقت ١٥ دقيقة',
    increaseLabel: 'زيادة الوقت ١٥ دقيقة',
  },
  en: {
    customTimeLabel: 'Set your time',
    presetHour: '1 hour',
    presetTwoHours: '2 hours',
    presetAll: 'Full tour',
    estimateLine: (lang, n) =>
      n === 0
        ? 'Not enough time for a full landmark'
        : `You can visit about ${formatLandmarksPhrase(lang, n)}`,
    summaryLine: (lang, n, used) =>
      n === 0
        ? 'Not enough time for a full landmark'
        : `Your tour: ${formatLandmarksPhrase(lang, n)} in about ${formatMinutesPhrase(lang, used)}`,
    decreaseLabel: 'Decrease time by 15 minutes',
    increaseLabel: 'Increase time by 15 minutes',
  },
  ur: {
    customTimeLabel: 'اپنا وقت مقرر کریں',
    presetHour: '۱ گھنٹہ',
    presetTwoHours: '۲ گھنٹے',
    presetAll: 'مکمل سیر',
    estimateLine: (lang, n) =>
      n === 0
        ? 'ایک مکمل مقام کے لیے وقت کافی نہیں ہے'
        : `آپ تقریباً ${formatLandmarksPhrase(lang, n)} دیکھ سکتے ہیں`,
    summaryLine: (lang, n, used) =>
      n === 0
        ? 'ایک مکمل مقام کے لیے وقت کافی نہیں ہے'
        : `آپ کی سیر: تقریباً ${formatMinutesPhrase(lang, used)} میں ${formatLandmarksPhrase(lang, n)}`,
    decreaseLabel: 'وقت ۱۵ منٹ کم کریں',
    increaseLabel: 'وقت ۱۵ منٹ بڑھائیں',
  },
  id: {
    customTimeLabel: 'Atur waktu Anda',
    presetHour: '1 jam',
    presetTwoHours: '2 jam',
    presetAll: 'Tur penuh',
    estimateLine: (lang, n) =>
      n === 0
        ? 'Waktu tidak cukup untuk satu landmark penuh'
        : `Anda dapat mengunjungi sekitar ${formatLandmarksPhrase(lang, n)}`,
    summaryLine: (lang, n, used) =>
      n === 0
        ? 'Waktu tidak cukup untuk satu landmark penuh'
        : `Tur Anda: ${formatLandmarksPhrase(lang, n)} dalam sekitar ${formatMinutesPhrase(lang, used)}`,
    decreaseLabel: 'Kurangi 15 menit',
    increaseLabel: 'Tambah 15 menit',
  },
  tr: {
    customTimeLabel: 'Sürenizi belirleyin',
    presetHour: '1 saat',
    presetTwoHours: '2 saat',
    presetAll: 'Tam tur',
    estimateLine: (lang, n) =>
      n === 0
        ? 'Tam bir mekan için süre yeterli değil'
        : `Yaklaşık ${formatLandmarksPhrase(lang, n)} ziyaret edebilirsiniz`,
    summaryLine: (lang, n, used) =>
      n === 0
        ? 'Tam bir mekan için süre yeterli değil'
        : `Turunuz: yaklaşık ${formatMinutesPhrase(lang, used)} içinde ${formatLandmarksPhrase(lang, n)}`,
    decreaseLabel: 'Süreyi 15 dakika azalt',
    increaseLabel: 'Süreyi 15 dakika artır',
  },
  fr: {
    customTimeLabel: 'Définissez votre temps',
    presetHour: '1 heure',
    presetTwoHours: '2 heures',
    presetAll: 'Visite complète',
    estimateLine: (lang, n) =>
      n === 0
        ? 'Temps insuffisant pour un monument complet'
        : `Vous pouvez visiter environ ${formatLandmarksPhrase(lang, n)}`,
    summaryLine: (lang, n, used) =>
      n === 0
        ? 'Temps insuffisant pour un monument complet'
        : `Votre visite : ${formatLandmarksPhrase(lang, n)} en environ ${formatMinutesPhrase(lang, used)}`,
    decreaseLabel: 'Réduire de 15 minutes',
    increaseLabel: 'Augmenter de 15 minutes',
  },
};

export function SuggestedRouteScreen({
  landmarks,
  lang,
  t,
  originCoords,
  visitedIds,
  onStartRoute,
  onRequestLocation,
  initialStartMode,
  initialMinutes,
  onSettingsChange,
}: SuggestedRouteScreenProps) {
  const [startMode, setStartMode] = useState<'beginning' | 'nearest'>(
    initialStartMode === 'nearest' && originCoords
      ? 'nearest'
      : initialStartMode === 'beginning'
      ? 'beginning'
      : originCoords
      ? 'nearest'
      : 'beginning'
  );
  const [budgetMinutes, setBudgetMinutes] = useState<number>(
    initialMinutes && initialMinutes >= MIN_MINUTES ? Math.min(MAX_MINUTES, initialMinutes) : 60
  );

  // Persist the visitor's route choices so they can continue later.
  useEffect(() => {
    if (!onSettingsChange || budgetMinutes < MIN_MINUTES) return;
    const timer = setTimeout(() => onSettingsChange(startMode, budgetMinutes), 600);
    return () => clearTimeout(timer);
  }, [startMode, budgetMinutes]);
  const [isInputFocused, setIsInputFocused] = useState<boolean>(false);
  const [editingText, setEditingText] = useState<string>('');

  const copy = ROUTE_COPY[lang];
  const initialPrev = startMode === 'nearest' && originCoords ? originCoords : null;

  const routeOrder = useMemo(
    () => buildRouteOrder(landmarks, startMode, originCoords),
    [landmarks, startMode, originCoords]
  );

  // Full tour duration (all landmarks) for the "عندي وقت" preset
  const fullTourStats = useMemo(
    () => countStops(routeOrder, MAX_MINUTES, initialPrev),
    [routeOrder, initialPrev]
  );

  const allLandmarksMinutes = useMemo(() => {
    const roundedUp = Math.ceil(fullTourStats.used / STEP_MINUTES) * STEP_MINUTES;
    return Math.min(MAX_MINUTES, Math.max(150, roundedUp));
  }, [fullTourStats.used]);

  const plan = useMemo(
    () => countStops(routeOrder, budgetMinutes, initialPrev),
    [routeOrder, budgetMinutes, initialPrev]
  );

  const presetHourStats = useMemo(
    () => countStops(routeOrder, 60, initialPrev),
    [routeOrder, initialPrev]
  );

  const presetTwoHoursStats = useMemo(
    () => countStops(routeOrder, 120, initialPrev),
    [routeOrder, initialPrev]
  );

  const routeIds = useMemo(
    () => plan.stops.map((s) => s.landmark.id),
    [plan.stops]
  );

  const applyMinutes = (nextValue: number) => {
    const clamped = Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, nextValue));
    setIsInputFocused(false);
    setBudgetMinutes(clamped);
  };

  const adjustMinutes = (delta: number) => {
    applyMinutes(budgetMinutes + delta);
  };

  const handleMinutesInputFocus = () => {
    setIsInputFocused(true);
    setEditingText(formatNumber(lang, budgetMinutes));
  };

  const handleMinutesInputChange = (raw: string) => {
    setEditingText(raw);
    const asciiDigits = parseLocalizedDigits(raw).replace(/\D/g, '');
    if (asciiDigits === '') {
      setBudgetMinutes(0);
      return;
    }
    const parsed = parseInt(asciiDigits, 10);
    if (Number.isNaN(parsed)) return;
    setBudgetMinutes(Math.min(MAX_MINUTES, Math.max(0, parsed)));
  };

  const handleMinutesBlur = () => {
    setIsInputFocused(false);
    const asciiDigits = parseLocalizedDigits(editingText).replace(/\D/g, '');
    if (asciiDigits === '') {
      setBudgetMinutes(MIN_MINUTES);
    }
  };

  const displayInputValue = isInputFocused
    ? editingText
    : formatNumber(lang, budgetMinutes);

  const activePreset: '60' | '120' | 'all' | null =
    budgetMinutes === 60
      ? '60'
      : budgetMinutes === 120
      ? '120'
      : budgetMinutes === allLandmarksMinutes
      ? 'all'
      : null;

  return (
    <div className="mx-auto max-w-4xl px-4 pb-24 pt-6 sm:px-6 md:pb-14">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#5D3A21] sm:text-3xl dark:text-[#E2C29A]">
            {t.routeTitle}
          </h1>
          <p className="mt-1 text-sm text-[#62503f] dark:text-[#c7b7a3]">{t.routeSubtitle}</p>
        </div>
      </div>

      {/* Controls Card */}
      <div className="mt-5 rounded-2xl border border-[#dcd0bc] bg-[#fffdf8] p-4 shadow-xs sm:p-5 dark:border-[#382b20] dark:bg-[#211a14]">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#f1e9da] p-1 dark:bg-[#2b221a]">
          <button
            type="button"
            onClick={() => setStartMode('beginning')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors sm:text-sm ${
              startMode === 'beginning'
                ? 'bg-[#fffdf8] text-[#2a1d13] shadow-xs dark:bg-[#3d2f23] dark:text-[#f3eadc]'
                : 'text-[#6e5a47] hover:text-[#2a1d13] dark:text-[#b4a390]'
            }`}
          >
            <Compass className="h-4 w-4 shrink-0" />
            <span>{t.startFromBeginning}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!originCoords) {
                onRequestLocation();
              } else {
                setStartMode('nearest');
              }
            }}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors sm:text-sm ${
              startMode === 'nearest'
                ? 'bg-[#fffdf8] text-[#2a1d13] shadow-xs dark:bg-[#3d2f23] dark:text-[#f3eadc]'
                : 'text-[#6e5a47] hover:text-[#2a1d13] dark:text-[#b4a390]'
            }`}
          >
            <MapPin className="h-4 w-4 shrink-0" />
            <span>{t.startFromNearest}</span>
          </button>
        </div>

        {/* Time Presets + Custom Time Counter */}
        <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex-1">
            <div className="text-xs font-semibold text-[#6e5a47] dark:text-[#b4a390]">
              {t.timeBudgetLabel}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => applyMinutes(60)}
                className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-colors ${
                  activePreset === '60'
                    ? 'border-[#5D3A21] bg-[#5D3A21] text-[#faf6ee] dark:border-[#E2C29A] dark:bg-[#E2C29A] dark:text-[#19130e]'
                    : 'border-[#d6c9b3] bg-[#faf6ee] text-[#3b2c1e] hover:bg-[#efe6d6] dark:border-[#423326] dark:bg-[#19130e] dark:text-[#ebd8be]'
                }`}
              >
                <span className="text-xs font-bold sm:text-sm">{copy.presetHour}</span>
                <span
                  className={`text-[10px] tabular-nums ${
                    activePreset === '60'
                      ? 'text-[#faf6ee]/85 dark:text-[#19130e]/80'
                      : 'text-[#6e5a47] dark:text-[#b4a390]'
                  }`}
                >
                  ≈ {formatLandmarksPhrase(lang, presetHourStats.count)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => applyMinutes(120)}
                className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-colors ${
                  activePreset === '120'
                    ? 'border-[#5D3A21] bg-[#5D3A21] text-[#faf6ee] dark:border-[#E2C29A] dark:bg-[#E2C29A] dark:text-[#19130e]'
                    : 'border-[#d6c9b3] bg-[#faf6ee] text-[#3b2c1e] hover:bg-[#efe6d6] dark:border-[#423326] dark:bg-[#19130e] dark:text-[#ebd8be]'
                }`}
              >
                <span className="text-xs font-bold sm:text-sm">{copy.presetTwoHours}</span>
                <span
                  className={`text-[10px] tabular-nums ${
                    activePreset === '120'
                      ? 'text-[#faf6ee]/85 dark:text-[#19130e]/80'
                      : 'text-[#6e5a47] dark:text-[#b4a390]'
                  }`}
                >
                  ≈ {formatLandmarksPhrase(lang, presetTwoHoursStats.count)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => applyMinutes(allLandmarksMinutes)}
                className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-colors ${
                  activePreset === 'all'
                    ? 'border-[#5D3A21] bg-[#5D3A21] text-[#faf6ee] dark:border-[#E2C29A] dark:bg-[#E2C29A] dark:text-[#19130e]'
                    : 'border-[#d6c9b3] bg-[#faf6ee] text-[#3b2c1e] hover:bg-[#efe6d6] dark:border-[#423326] dark:bg-[#19130e] dark:text-[#ebd8be]'
                }`}
              >
                <span className="text-xs font-bold sm:text-sm">{copy.presetAll}</span>
                <span
                  className={`text-[10px] tabular-nums ${
                    activePreset === 'all'
                      ? 'text-[#faf6ee]/85 dark:text-[#19130e]/80'
                      : 'text-[#6e5a47] dark:text-[#b4a390]'
                  }`}
                >
                  ≈ {formatLandmarksPhrase(lang, fullTourStats.count)}
                </span>
              </button>
            </div>
          </div>

          {/* Custom time counter "حدد وقتك" */}
          <div className="sm:min-w-[230px]">
            <label
              htmlFor="route-custom-minutes"
              className="block text-xs font-semibold text-[#6e5a47] dark:text-[#b4a390]"
            >
              {copy.customTimeLabel}
            </label>
            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[#d6c9b3] bg-[#faf6ee] p-1.5 dark:border-[#423326] dark:bg-[#19130e]">
              <button
                type="button"
                onClick={() => adjustMinutes(-STEP_MINUTES)}
                disabled={budgetMinutes <= MIN_MINUTES}
                aria-label={copy.decreaseLabel}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#efe6d6] text-[#3b2c1e] transition-colors hover:bg-[#e4d6c0] disabled:opacity-45 dark:bg-[#2a2018] dark:text-[#ebd8be]"
              >
                <Minus className="h-4 w-4" />
              </button>

              <div className="flex flex-1 items-center justify-center gap-1.5 px-1">
                <input
                  id="route-custom-minutes"
                  type="text"
                  inputMode="numeric"
                  value={displayInputValue}
                  onFocus={handleMinutesInputFocus}
                  onChange={(e) => handleMinutesInputChange(e.target.value)}
                  onBlur={handleMinutesBlur}
                  className="h-10 w-16 rounded-lg border border-transparent bg-transparent text-center text-base font-bold text-[#2a1d13] tabular-nums outline-none focus:border-[#5D3A21] focus:bg-[#fffdf8] dark:text-[#f3eadc] dark:focus:border-[#E2C29A] dark:focus:bg-[#211a14]"
                />
                <span className="text-xs font-semibold text-[#6e5a47] dark:text-[#b4a390]">
                  {getMinuteUnitLabel(lang, budgetMinutes)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => adjustMinutes(STEP_MINUTES)}
                disabled={budgetMinutes >= MAX_MINUTES}
                aria-label={copy.increaseLabel}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#efe6d6] text-[#3b2c1e] transition-colors hover:bg-[#e4d6c0] disabled:opacity-45 dark:bg-[#2a2018] dark:text-[#ebd8be]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {/* Green line directly under the counter */}
            <p
              className={`mt-2 text-xs font-bold tabular-nums ${
                plan.count === 0
                  ? 'text-[#a25236] dark:text-[#e39378]'
                  : 'text-[#228268] dark:text-[#58c4a5]'
              }`}
            >
              {copy.estimateLine(lang, plan.count)}
            </p>
          </div>
        </div>

        {/* Summary Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e3d7c3] bg-[#f7f1e5] px-4 py-3 dark:border-[#3c2f23] dark:bg-[#19130e]">
          <div className="text-sm font-bold text-[#5D3A21] tabular-nums dark:text-[#E2C29A]">
            {copy.summaryLine(lang, plan.count, plan.used)}
          </div>

          {routeIds.length > 0 && (
            <button
              type="button"
              onClick={() => onStartRoute(routeIds, routeIds[0])}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#228268] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1a6853]"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{t.startRouteBtn}</span>
            </button>
          )}
        </div>
      </div>

      {/* Ordered Stops (only first N landmarks) */}
      <div className="mt-5 space-y-3">
        {plan.stops.map((stop, idx) => {
          const isVisited = visitedIds.includes(stop.landmark.id);
          return (
            <button
              key={stop.landmark.id}
              type="button"
              onClick={() => onStartRoute(routeIds, stop.landmark.id)}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-[#dcd0bc] bg-[#fffdf8] p-3.5 text-start transition-colors hover:border-[#228268] hover:bg-[#faf5ea] dark:border-[#382b20] dark:bg-[#211a14] dark:hover:border-[#4eb396] dark:hover:bg-[#2a2018]"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#228268] text-xs font-bold text-white tabular-nums">
                {formatNumber(lang, idx + 1)}
              </div>

              <img
                src={stop.landmark.image}
                alt={stop.landmark.name[lang]}
                className="h-14 w-14 shrink-0 rounded-xl object-cover"
              />

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h2 className="truncate font-display text-base font-bold text-[#2a1d13] dark:text-[#f3eadc]">
                    {stop.landmark.name[lang]}
                  </h2>
                  {isVisited && (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#228268] text-white">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6e5a47] dark:text-[#b4a390]">
                  <span>{stop.landmark.type[lang]}</span>
                  {stop.walkFromPrevMinutes > 0 && (
                    <span className="inline-flex items-center gap-1 text-[#228268] tabular-nums dark:text-[#58c4a5]">
                      <Footprints className="h-3.5 w-3.5" />
                      {formatMinutesPhrase(lang, stop.walkFromPrevMinutes)}
                      {' · '}
                      {formatMetersPhrase(lang, stop.distanceFromPrevMeters)}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
