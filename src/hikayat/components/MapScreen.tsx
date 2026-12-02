import { useState, useRef, useMemo, type PointerEvent } from 'react';
import { Plus, Minus, Crosshair, Check, Navigation, BookOpen } from 'lucide-react';
import type { Landmark, LanguageCode } from '../types';
import type { UIStrings } from '../data/i18n';
import { estimateWalkMinutes, getDistanceMeters, getGoogleMapsWalkingUrl } from '../utils/geo';
import { formatNumber } from '../utils/numberFormat';

interface MapScreenProps {
  landmarks: Landmark[];
  lang: LanguageCode;
  t: UIStrings;
  originCoords: { lat: number; lng: number } | null;
  nearestId: string | null;
  visitedIds: string[];
  activeRouteIds: string[] | null;
  onLocateUser: (coords: { lat: number; lng: number }) => void;
  onOpenLandmark: (landmarkId: string) => void;
}

const BOUNDS = {
  minLat: 21.4806,
  maxLat: 21.4918,
  minLng: 39.1795,
  maxLng: 39.1922,
};

const CANVAS_W = 1000;
const CANVAS_H = 700;
const ZOOM_STEPS = [1, 1.5, 2, 2.5] as const;

function projectCoords(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * CANVAS_W;
  const y = (1 - (lat - BOUNDS.minLat) / (BOUNDS.maxLat - BOUNDS.minLat)) * CANVAS_H;
  return { x, y };
}

const GRID_COLS = 8;
const GRID_ROWS = 6;
const CELL_W = CANVAS_W / GRID_COLS;
const CELL_H = CANVAS_H / GRID_ROWS;
const STREET_GAP = 18;

export function MapScreen({
  landmarks,
  lang,
  t,
  originCoords,
  nearestId,
  visitedIds,
  activeRouteIds,
  onLocateUser,
  onOpenLandmark,
}: MapScreenProps) {
  const [selectedId, setSelectedId] = useState<string>(nearestId || landmarks[0]?.id || '');
  const [zoomIdx, setZoomIdx] = useState<number>(0);
  const [locating, setLocating] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    scrollLeft: 0,
    scrollTop: 0,
  });

  const zoom = ZOOM_STEPS[zoomIdx];
  const isZoomedIn = zoom >= 1.5;

  const selectedIndex = landmarks.findIndex((l) => l.id === selectedId);
  const selectedLandmark = selectedIndex >= 0 ? landmarks[selectedIndex] : landmarks[0];
  const userPin = originCoords ? projectCoords(originCoords.lat, originCoords.lng) : null;

  const routeStops = useMemo(() => {
    if (activeRouteIds && activeRouteIds.length > 1) {
      return activeRouteIds
        .map((id) => landmarks.find((l) => l.id === id))
        .filter((l): l is Landmark => Boolean(l));
    }
    return [...landmarks].sort((a, b) => a.order - b.order);
  }, [activeRouteIds, landmarks]);

  const routePathD = useMemo(() => {
    if (routeStops.length < 2) return '';
    const pts = routeStops.map((l) => projectCoords(l.lat, l.lng));
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      d += ` L ${pts[i].x} ${pts[i - 1].y} L ${pts[i].x} ${pts[i].y}`;
    }
    return d;
  }, [routeStops]);

  const scrollToNormalizedPoint = (normX: number, normY: number) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      const targetLeft = normX * el.scrollWidth - el.clientWidth / 2;
      const targetTop = normY * el.scrollHeight - el.clientHeight / 2;
      el.scrollTo({
        left: Math.max(0, targetLeft),
        top: Math.max(0, targetTop),
        behavior: 'smooth',
      });
    });
  };

  const handleLocateMe = () => {
    const centerOnCoords = (coords: { lat: number; lng: number }) => {
      const p = projectCoords(coords.lat, coords.lng);
      setZoomIdx((idx) => Math.max(idx, 1)); // ensure at least 150%
      setTimeout(() => {
        scrollToNormalizedPoint(p.x / CANVAS_W, p.y / CANVAS_H);
      }, 80);
    };

    if (!('geolocation' in navigator)) {
      if (originCoords) centerOnCoords(originCoords);
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        onLocateUser(coords);
        centerOnCoords(coords);
      },
      () => {
        setLocating(false);
        if (originCoords) centerOnCoords(originCoords);
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  // Mouse drag-to-pan on desktop while preserving native finger touch scrolling on mobile
  const handleMouseDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    if ((e.target as HTMLElement).closest('button')) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
    };
  };

  const handleMouseMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || e.pointerType !== 'mouse') return;
    const el = scrollContainerRef.current;
    if (!el) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    el.scrollLeft = dragRef.current.scrollLeft - dx;
    el.scrollTop = dragRef.current.scrollTop - dy;
  };

  const handleMouseUp = () => {
    dragRef.current.active = false;
  };

  const selectedDistMeters =
    originCoords && selectedLandmark
      ? getDistanceMeters(
          originCoords.lat,
          originCoords.lng,
          selectedLandmark.lat,
          selectedLandmark.lng
        )
      : null;

  const selectedWalkMin =
    selectedDistMeters !== null ? estimateWalkMinutes(selectedDistMeters) : null;

  const isSelectedNearest = Boolean(
    originCoords && nearestId && selectedLandmark && nearestId === selectedLandmark.id
  );

  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-24 pt-6 sm:px-6 md:pb-12">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#5D3A21] sm:text-3xl dark:text-[#E2C29A]">
          {t.mapTitle}
        </h1>
        <p className="mt-1 text-sm text-[#62503f] dark:text-[#c7b7a3]">{t.mapSubtitle}</p>
      </div>

      {/* Mobile: stacked (map then card); Desktop: map + card side by side */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Map Card: radius 24px, #F1E8D8 / dark #1E1712, height 440px mobile / 620px desktop */}
        <div className="relative overflow-hidden rounded-[24px] border border-[#dfd2bc] bg-[#F1E8D8] shadow-xs lg:col-span-8 dark:border-[#382b20] dark:bg-[#1E1712]">
          {/* Fixed Controls (do not scroll with map) */}
          <div className="absolute left-3 top-3 z-30 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setZoomIdx((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))}
              disabled={zoomIdx >= ZOOM_STEPS.length - 1}
              aria-label={t.zoomIn}
              title={t.zoomIn}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#d6c9b3] bg-[#fffdf8]/95 text-[#5D3A21] shadow-sm transition-colors hover:bg-[#f4ecdd] disabled:opacity-45 dark:border-[#423326] dark:bg-[#2a2018]/95 dark:text-[#E2C29A]"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoomIdx((i) => Math.max(0, i - 1))}
              disabled={zoomIdx <= 0}
              aria-label={t.zoomOut}
              title={t.zoomOut}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#d6c9b3] bg-[#fffdf8]/95 text-[#5D3A21] shadow-sm transition-colors hover:bg-[#f4ecdd] disabled:opacity-45 dark:border-[#423326] dark:bg-[#2a2018]/95 dark:text-[#E2C29A]"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleLocateMe}
              disabled={locating}
              aria-label={t.locateMe}
              title={t.locateMe}
              className="mt-1 flex h-11 w-11 items-center justify-center rounded-xl border border-[#d6c9b3] bg-[#fffdf8]/95 text-[#228268] shadow-sm transition-colors hover:bg-[#f4ecdd] dark:border-[#423326] dark:bg-[#2a2018]/95 dark:text-[#58c4a5]"
            >
              <Crosshair className={`h-4 w-4 ${locating ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Top-right North Badge "ش" */}
          <div
            aria-label="North"
            className="font-display absolute right-3 top-3 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-[#d6c9b3] bg-[#fffdf8]/95 text-sm font-bold text-[#5D3A21] shadow-sm dark:border-[#423326] dark:bg-[#2a2018]/95 dark:text-[#E2C29A]"
          >
            {t.northBadge}
          </div>

          {/* Bottom center disclaimer pill */}
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center px-3">
            <span className="rounded-full border border-[#d6c9b3]/90 bg-[#fffdf8]/95 px-3.5 py-1 text-[11px] font-medium text-[#5D3A21] shadow-xs dark:border-[#423326] dark:bg-[#261d15]/95 dark:text-[#E2C29A]">
              {t.mapDisclaimer}
            </span>
          </div>

          {/* Scrollable & Zoomable Grid Map */}
          <div
            ref={scrollContainerRef}
            dir="ltr"
            onPointerDown={handleMouseDown}
            onPointerMove={handleMouseMove}
            onPointerUp={handleMouseUp}
            onPointerLeave={handleMouseUp}
            className="h-[440px] w-full overflow-auto select-none lg:h-[620px] md:cursor-grab md:active:cursor-grabbing"
          >
            <div
              className="relative transition-[width,height] duration-200 ease-out"
              style={{
                width: `${zoom * 100}%`,
                height: `${zoom * 100}%`,
              }}
            >
              <svg
                viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
                className="h-full w-full"
                preserveAspectRatio="none"
              >
                <rect
                  x="0"
                  y="0"
                  width={CANVAS_W}
                  height={CANVAS_H}
                  className="fill-[#F1E8D8] dark:fill-[#1E1712]"
                />

                {/* Clean illustrated grid: beige building blocks (#E1D3BB / #D8C8AB, rx=8) separated by light streets */}
                {Array.from({ length: GRID_ROWS }).map((_, r) =>
                  Array.from({ length: GRID_COLS }).map((__, c) => {
                    const bx = c * CELL_W + STREET_GAP / 2;
                    const by = r * CELL_H + STREET_GAP / 2;
                    const bw = CELL_W - STREET_GAP;
                    const bh = CELL_H - STREET_GAP;
                    const alt = (r + c) % 2 === 0;
                    return (
                      <rect
                        key={`${r}-${c}`}
                        x={bx}
                        y={by}
                        width={bw}
                        height={bh}
                        rx={8}
                        ry={8}
                        className={
                          alt
                            ? 'fill-[#E1D3BB] dark:fill-[#2D231B]'
                            : 'fill-[#D8C8AB] dark:fill-[#261D16]'
                        }
                      />
                    );
                  })
                )}

                {/* Suggested route: dashed green line #228268 orthogonal along streets */}
                {routePathD && (
                  <path
                    d={routePathD}
                    fill="none"
                    stroke="#228268"
                    strokeWidth="3.5"
                    strokeDasharray="7 6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </svg>

              {/* Landmark Markers */}
              {landmarks.map((lm, index) => {
                const pos = projectCoords(lm.lat, lm.lng);
                const isSelected = selectedLandmark?.id === lm.id;
                const isVisited = visitedIds.includes(lm.id);

                return (
                  <button
                    key={lm.id}
                    type="button"
                    onClick={() => setSelectedId(lm.id)}
                    style={{
                      left: `${(pos.x / CANVAS_W) * 100}%`,
                      top: `${(pos.y / CANVAS_H) * 100}%`,
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex min-h-[44px] min-w-[44px] flex-col items-center justify-center transition-transform ${
                      isSelected ? 'z-20 scale-110' : 'z-10 hover:scale-105'
                    }`}
                  >
                    <span
                      className={`flex h-[30px] w-[30px] items-center justify-center rounded-full border-2 text-xs font-bold shadow-sm tabular-nums ${
                        isSelected
                          ? 'border-[#5D3A21] bg-[#5D3A21] text-[#FFFBF4] dark:border-[#E2C29A] dark:bg-[#E2C29A] dark:text-[#19130E]'
                          : isVisited
                          ? 'border-[#228268] bg-[#228268] text-white'
                          : 'border-[#228268] bg-[#FFFBF4] text-[#228268] dark:bg-[#19130E] dark:text-[#78d2b8]'
                      }`}
                    >
                      {isVisited ? (
                        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                      ) : (
                        formatNumber(lang, index + 1)
                      )}
                    </span>

                    {/* On mobile: show label only for selected marker unless zoomed in; on desktop: show all */}
                    <span
                      dir="auto"
                      className={`mt-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold shadow-xs ${
                        isSelected || isZoomedIn ? 'inline-block' : 'hidden md:inline-block'
                      } ${
                        isSelected
                          ? 'bg-[#5D3A21] text-[#FFFBF4] dark:bg-[#E2C29A] dark:text-[#19130E]'
                          : 'bg-[#FFFBF4]/95 text-[#3B2C1E] dark:bg-[#19130E]/95 dark:text-[#ebd8be]'
                      }`}
                    >
                      {lm.name[lang]}
                    </span>
                  </button>
                );
              })}

              {/* "أنت هنا": blue dot #739DB8 with light blue halo + label chip (only if location allowed) */}
              {userPin && (
                <div
                  style={{
                    left: `${(Math.max(40, Math.min(CANVAS_W - 40, userPin.x)) / CANVAS_W) * 100}%`,
                    top: `${(Math.max(40, Math.min(CANVAS_H - 40, userPin.y)) / CANVAS_H) * 100}%`,
                  }}
                  className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#739DB8]/30">
                    <span className="h-3.5 w-3.5 rounded-full border-2 border-white bg-[#739DB8] shadow-sm" />
                  </span>
                  <span
                    dir="auto"
                    className="mt-1 whitespace-nowrap rounded-full bg-[#739DB8] px-2 py-0.5 text-[10px] font-bold text-white shadow-xs"
                  >
                    {t.youAreHere}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Selected Landmark Card: below map on MOBILE, next to map on DESKTOP */}
        {selectedLandmark && (
          <div className="rounded-[20px] border border-[#dcd0bc] bg-[#fffdf8] p-4 shadow-xs sm:p-5 lg:col-span-4 dark:border-[#382b20] dark:bg-[#211a14]">
            <div className="flex items-start gap-3.5">
              <img
                src={selectedLandmark.image}
                alt={selectedLandmark.name[lang]}
                className="h-[76px] w-[84px] shrink-0 rounded-[14px] object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[#228268] tabular-nums dark:text-[#58c4a5]">
                  {isSelectedNearest
                    ? t.nearestStationLabel.replace('{n}', formatNumber(lang, selectedIndex + 1))
                    : t.stationLabel.replace('{n}', formatNumber(lang, selectedIndex + 1))}
                </div>
                <h2 className="font-display mt-0.5 text-xl font-bold leading-snug text-[#5D3A21] dark:text-[#E2C29A]">
                  {selectedLandmark.name[lang]}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6e5a47] tabular-nums dark:text-[#b4a390]">
                  <span>{selectedLandmark.type[lang]}</span>
                  {selectedDistMeters !== null && selectedWalkMin !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t.metersAway.replace('{m}', formatNumber(lang, selectedDistMeters, true))} (
                        {t.walkMinutes.replace('{n}', formatNumber(lang, selectedWalkMin))})
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row lg:flex-col">
              <button
                type="button"
                onClick={() => onOpenLandmark(selectedLandmark.id)}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-[12px] bg-[#228268] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1a6853]"
              >
                <BookOpen className="h-4 w-4" />
                <span>{t.discoverStoryBtn}</span>
              </button>

              <a
                href={getGoogleMapsWalkingUrl(selectedLandmark.lat, selectedLandmark.lng)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-[12px] border border-[#cfbda1] bg-[#f7f1e5] px-4 py-2.5 text-sm font-semibold text-[#3b2c1e] transition-colors hover:bg-[#ede3d2] dark:border-[#463628] dark:bg-[#2a2018] dark:text-[#ebd8be] dark:hover:bg-[#35291f]"
              >
                <Navigation className="h-4 w-4" />
                <span>{t.openInGoogleMaps}</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
