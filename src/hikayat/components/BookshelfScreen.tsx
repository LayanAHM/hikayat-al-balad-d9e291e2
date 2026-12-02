import { useState } from 'react';
import { Check, MapPin } from 'lucide-react';
import type { Landmark, LanguageCode } from '../types';
import type { UIStrings } from '../data/i18n';
import { getFirstSentence } from '../utils/geo';
import { formatNumber } from '../utils/numberFormat';

interface BookshelfScreenProps {
  landmarks: Landmark[];
  lang: LanguageCode;
  t: UIStrings;
  originCoords: { lat: number; lng: number } | null;
  nearestId: string | null;
  visitedIds: string[];
  onOpenLandmark: (landmarkId: string) => void;
}

export function BookshelfScreen({
  landmarks,
  lang,
  t,
  originCoords,
  nearestId,
  visitedIds,
  onOpenLandmark,
}: BookshelfScreenProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [mobileExpandedId, setMobileExpandedId] = useState<string>(landmarks[0]?.id || '');

  const handleMobileTap = (lmId: string) => {
    if (mobileExpandedId === lmId) {
      onOpenLandmark(lmId);
    } else {
      setMobileExpandedId(lmId);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 md:pb-12">
      {/* Header above the shelf */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#5D3A21] sm:text-4xl dark:text-[#E2C29A]">
            {t.shelfTitle}
          </h1>
          <p className="mt-1.5 text-sm text-[#62503f] dark:text-[#c7b7a3]">{t.shelfSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {originCoords && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#228268]/12 px-3.5 py-1.5 text-xs font-semibold text-[#1c6d57] dark:bg-[#228268]/25 dark:text-[#78d2b8]">
              <MapPin className="h-3.5 w-3.5" />
              <span>{t.sortedNearestChip}</span>
            </span>
          )}
          <span className="text-xs font-medium text-[#6e5a47] tabular-nums dark:text-[#b4a390]">
            {t.visitedCountLabel
              .replace('{done}', formatNumber(lang, visitedIds.length))
              .replace('{total}', formatNumber(lang, landmarks.length))}
          </span>
        </div>
      </div>

      {/* Desktop Bookshelf: height 470px, gap 10px, 6px bottom border #A38052 */}
      <div
        className="mt-6 hidden h-[470px] items-end gap-[10px] border-b-[6px] border-[#A38052] md:flex"
        onMouseLeave={() => setHoveredId(null)}
      >
        {landmarks.map((lm, index) => {
          const isHovered = hoveredId === lm.id;
          const isNearest = Boolean(originCoords && nearestId === lm.id && index === 0);
          const isVisited = visitedIds.includes(lm.id);
          const teaser = getFirstSentence(lm.story[lang]);

          return (
            <button
              key={lm.id}
              type="button"
              onMouseEnter={() => setHoveredId(lm.id)}
              onFocus={() => setHoveredId(lm.id)}
              onClick={() => onOpenLandmark(lm.id)}
              style={{
                flex: isHovered ? '0 0 430px' : '1 1 0',
                borderRadius: '999px 999px 10px 10px',
                transition: 'flex 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className="group relative h-full min-w-0 cursor-pointer overflow-hidden text-start focus-visible:outline-2 focus-visible:outline-[#228268]"
            >
              <img
                src={lm.image}
                alt={lm.name[lang]}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />

              {/* Dark gradient from bottom */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, rgba(16, 10, 6, 0.92) 0%, rgba(16, 10, 6, 0.45) 45%, rgba(16, 10, 6, 0.12) 100%)',
                }}
              />

              {/* Top badges: nearest green badge on first card + visited green checkmark */}
              <div className="absolute inset-x-0 top-5 z-10 flex flex-col items-center gap-1.5 px-2">
                {isVisited && (
                  <span
                    title={t.visitedBadge}
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-[#228268] text-white shadow-sm"
                  >
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  </span>
                )}
                {isNearest && (
                  <span className="rounded-full bg-[#228268] px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm whitespace-nowrap">
                    {t.nearestBadge}
                  </span>
                )}
              </div>

              {/* Bottom text: small type + Reem Kufi name + short teaser on hover */}
              <div className="absolute inset-x-0 bottom-0 z-10 p-4 text-white">
                {isHovered ? (
                  <div>
                    <div className="text-[11px] font-medium text-[#ebd2b0]">{lm.type[lang]}</div>
                    <h2 className="font-display mt-1 text-2xl font-bold leading-snug text-white">
                      {lm.name[lang]}
                    </h2>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#f2e5d3]">
                      {teaser}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center text-center">
                    <span className="line-clamp-1 text-[10px] text-[#e6d0b3]/90">
                      {lm.type[lang]}
                    </span>
                    <h2 className="font-display mt-1 line-clamp-2 text-xs font-bold leading-snug text-white">
                      {lm.name[lang]}
                    </h2>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Mobile Bookshelf: horizontal scroll, 380px height, gap 10px, 6px bottom border #A38052, 66px / 250px */}
      <div className="shelf-scroll mt-5 flex h-[380px] items-end gap-[10px] overflow-x-auto border-b-[6px] border-[#A38052] pb-0 md:hidden">
        {landmarks.map((lm, index) => {
          const isActive = mobileExpandedId === lm.id;
          const isNearest = Boolean(originCoords && nearestId === lm.id && index === 0);
          const isVisited = visitedIds.includes(lm.id);
          const teaser = getFirstSentence(lm.story[lang]);

          return (
            <button
              key={lm.id}
              type="button"
              onClick={() => handleMobileTap(lm.id)}
              style={{
                flex: isActive ? '0 0 250px' : '0 0 66px',
                borderRadius: '999px 999px 10px 10px',
                transition: 'flex 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className="relative h-full overflow-hidden text-start"
            >
              <img
                src={lm.image}
                alt={lm.name[lang]}
                className="h-full w-full object-cover"
              />

              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, rgba(16, 10, 6, 0.92) 0%, rgba(16, 10, 6, 0.45) 48%, rgba(16, 10, 6, 0.14) 100%)',
                }}
              />

              <div className="absolute inset-x-0 top-5 z-10 flex flex-col items-center gap-1.5 px-1.5">
                {isVisited && (
                  <span
                    title={t.visitedBadge}
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-[#228268] text-white shadow-sm"
                  >
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  </span>
                )}
                {isNearest && (
                  <span className="rounded-full bg-[#228268] px-2 py-0.5 text-[10px] font-bold text-white shadow-sm whitespace-nowrap">
                    {t.nearestBadge}
                  </span>
                )}
              </div>

              <div className="absolute inset-x-0 bottom-0 z-10 p-3.5 text-white">
                {isActive ? (
                  <div>
                    <div className="text-[11px] font-medium text-[#ebd2b0]">{lm.type[lang]}</div>
                    <h2 className="font-display mt-1 text-xl font-bold leading-snug text-white">
                      {lm.name[lang]}
                    </h2>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#f2e5d3]">
                      {teaser}
                    </p>
                    <span className="mt-2.5 inline-block rounded-full bg-[#228268] px-3 py-1 text-[11px] font-bold text-white">
                      {t.openStoryBtn}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center text-center">
                    <span className="line-clamp-1 text-[9px] text-[#e6d0b3]/90">
                      {lm.type[lang]}
                    </span>
                    <h2 className="font-display mt-1 line-clamp-2 text-[11px] font-bold leading-tight text-white">
                      {lm.name[lang]}
                    </h2>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
