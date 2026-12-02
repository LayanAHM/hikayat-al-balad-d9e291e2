import { useState, useEffect, useRef, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Play,
  Pause,
  Volume2,
  MessageCircle,
  Send,
  Navigation,
  ExternalLink,
  MapPin,
  Footprints,
  Sparkles,
  Loader2,
} from 'lucide-react';
import type { ChatMessage, Landmark, LanguageCode } from '../types';
import { LANGUAGES, type UIStrings } from '../data/i18n';
import {
  estimateWalkMinutes,
  getCompassDirectionKey,
  getDistanceMeters,
  getGoogleMapsWalkingUrl,
} from '../utils/geo';
import { formatNumber } from '../utils/numberFormat';
import { askGuide, getStoryAudio } from '../gemini.functions';

interface LandmarkPageProps {
  landmark: Landmark;
  allLandmarks: Landmark[];
  activeRouteIds: string[] | null;
  visitedIds: string[];
  lang: LanguageCode;
  dir: 'rtl' | 'ltr';
  t: UIStrings;
  originCoords: { lat: number; lng: number } | null;
  isNearest: boolean;
  isVisited: boolean;
  onFinishVisit: (landmarkId: string, nextLandmarkId: string | null) => void;
  onBack: () => void;
}

const clientAudioCache = new Map<string, string>();

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function LandmarkPage({
  landmark,
  allLandmarks,
  activeRouteIds,
  visitedIds,
  lang,
  dir,
  t,
  originCoords,
  isNearest,
  isVisited,
  onFinishVisit,
  onBack,
}: LandmarkPageProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioSrc, setAudioSrc] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const langMeta = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];
  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  // Stop audio when leaving page, changing landmark, or changing language
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setAudioSrc('');
    setIsPlaying(false);
    setAudioLoading(false);
    setAudioError(null);
    setCurrentTime(0);
    setDuration(0);
  }, [landmark.id, lang]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  // Reset chat with greeting message whenever landmark or language changes
  useEffect(() => {
    setMessages([
      {
        id: `greeting-${landmark.id}-${lang}`,
        role: 'assistant',
        text: t.askGuideGreeting.replace('{name}', landmark.name[lang]),
      },
    ]);
    setChatError(null);
  }, [landmark.id, lang, t.askGuideGreeting, landmark.name]);

  const handlePlayPause = async () => {
    setAudioError(null);
    const audio = audioRef.current;
    if (!audio) return;

    if (audioSrc && audio.src) {
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
      } else {
        try {
          await audio.play();
          setIsPlaying(true);
        } catch {
          setAudioError(t.audioError);
          setIsPlaying(false);
        }
      }
      return;
    }

    const cacheKey = `${landmark.id}:${lang}`;
    setAudioLoading(true);
    try {
      let url = clientAudioCache.get(cacheKey);
      if (!url) {
        const { url: signedUrl } = await getStoryAudio({
          data: { landmarkId: landmark.id, lang },
        });
        const res = await fetch(signedUrl);
        if (!res.ok) {
          throw new Error('TTS unavailable');
        }
        const blob = await res.blob();
        url = URL.createObjectURL(blob);
        clientAudioCache.set(cacheKey, url);
      }

      setAudioSrc(url);
      audio.src = url;
      audio.load();
      await audio.play();
      setIsPlaying(true);
    } catch {
      setAudioError(t.audioError);
      setIsPlaying(false);
    } finally {
      setAudioLoading(false);
    }
  };

  const handleSeek = (newTime: number) => {
    if (audioRef.current && Number.isFinite(newTime)) {
      audioRef.current.currentTime = newTime;
      setCurrentTime(newTime);
    }
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || chatLoading) return;

    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: 'user',
      text: trimmed,
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setChatInput('');
    setChatError(null);
    setChatLoading(true);

    try {
      const data = await askGuide({
        data: {
          landmarkId: landmark.id,
          language: lang,
          message: trimmed,
          history: messages
            .filter((m) => !m.id.startsWith('greeting-'))
            .map((m) => ({ role: m.role, text: m.text.slice(0, 600) })),
        },
      });
      setMessages([
        ...nextMessages,
        {
          id: `${Date.now()}-a`,
          role: 'assistant',
          text: data.reply,
        },
      ]);
    } catch {
      setChatError('Connection error.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleSendChat = async (e: FormEvent) => {
    e.preventDefault();
    await sendMessage(chatInput);
  };

  // Determine next stop & whether completing this visit finishes the tour
  const visitedWithCurrent = new Set(visitedIds);
  visitedWithCurrent.add(landmark.id);
  const completesAllLandmarks = visitedWithCurrent.size >= allLandmarks.length;

  let nextStop: Landmark | null = null;
  let isFinalTourStop = false;

  if (activeRouteIds && activeRouteIds.length > 0) {
    const routeIdx = activeRouteIds.indexOf(landmark.id);
    if (routeIdx !== -1 && routeIdx === activeRouteIds.length - 1) {
      isFinalTourStop = true;
      nextStop = null;
    } else if (routeIdx !== -1 && routeIdx + 1 < activeRouteIds.length) {
      nextStop = allLandmarks.find((l) => l.id === activeRouteIds[routeIdx + 1]) || null;
    }
  } else {
    if (completesAllLandmarks) {
      isFinalTourStop = true;
      nextStop = null;
    } else {
      const ordered = [...allLandmarks].sort((a, b) => a.order - b.order);
      const currentIdx = ordered.findIndex((l) => l.id === landmark.id);
      const upcoming = [
        ...ordered.slice(currentIdx + 1),
        ...ordered.slice(0, currentIdx),
      ];
      nextStop = upcoming.find((l) => !visitedWithCurrent.has(l.id)) || upcoming[0] || null;
    }
  }

  const distFromCurrentMeters = nextStop
    ? getDistanceMeters(landmark.lat, landmark.lng, nextStop.lat, nextStop.lng)
    : 0;
  const walkToNextMin = nextStop ? estimateWalkMinutes(distFromCurrentMeters) : 0;
  const dirKey = nextStop
    ? getCompassDirectionKey(landmark.lat, landmark.lng, nextStop.lat, nextStop.lng)
    : 'N';
  const directionText = nextStop
    ? t.directionToward
        .replace('{dir}', t.directions[dirKey])
        .replace('{name}', nextStop.name[lang])
    : '';

  const walkFromUserMin = originCoords
    ? estimateWalkMinutes(
        getDistanceMeters(originCoords.lat, originCoords.lng, landmark.lat, landmark.lng)
      )
    : null;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const suggestions = [
    t.askGuideSuggestion1,
    t.askGuideSuggestion2.replace('{name}', landmark.name[lang]),
    t.askGuideSuggestion3,
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 pb-24 pt-5 sm:px-6 md:pb-14">
      {/* Hidden <audio> element wired directly to playback */}
      <audio
        ref={audioRef}
        className="hidden"
        onLoadedMetadata={() => {
          if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
            setDuration(audioRef.current.duration);
          }
        }}
        onTimeUpdate={() => {
          if (audioRef.current) {
            setCurrentTime(audioRef.current.currentTime || 0);
            if (Number.isFinite(audioRef.current.duration)) {
              setDuration(audioRef.current.duration);
            }
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onError={() => {
          setIsPlaying(false);
          setAudioLoading(false);
          if (audioSrc) {
            setAudioError(t.audioError);
          }
        }}
      />

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#d7cab4] bg-[#fffdf8] px-3.5 py-2 text-sm font-medium text-[#3b2c1e] transition-colors hover:bg-[#efe6d6] dark:border-[#3f3125] dark:bg-[#211a14] dark:text-[#ebd8be] dark:hover:bg-[#2f231a]"
        >
          <BackIcon className="h-4 w-4" />
          <span>{t.backToShelf}</span>
        </button>

        {isVisited && (
          <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#228268]/15 px-3.5 py-1.5 text-xs font-bold text-[#1c6d57] dark:bg-[#228268]/30 dark:text-[#78d2b8]">
            <Check className="h-4 w-4" />
            <span>{t.markedVisited}</span>
          </span>
        )}
      </div>

      {/* Hero image & title */}
      <article className="mt-4 overflow-hidden rounded-2xl border border-[#dcd0bc] bg-[#fffdf8] shadow-xs dark:border-[#382b20] dark:bg-[#211a14]">
        <div className="relative h-60 w-full sm:h-80">
          <img
            src={landmark.image}
            alt={landmark.name[lang]}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#19110a]/85 via-[#19110a]/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-7">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#ecd6b8]">
              {isNearest && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#228268] px-2.5 py-0.5 font-semibold text-white">
                  <MapPin className="h-3 w-3" />
                  {t.nearestBadge}
                </span>
              )}
              {walkFromUserMin !== null && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Footprints className="h-3.5 w-3.5" />
                  {t.walkMinutes.replace('{n}', formatNumber(lang, walkFromUserMin))}
                </span>
              )}
              <span>{landmark.type[lang]}</span>
            </div>
            <h1 className="font-display mt-1.5 text-2xl font-bold sm:text-3xl">
              {landmark.name[lang]}
            </h1>
          </div>
        </div>

        <div className="p-5 sm:p-7">
          {/* Audio Player */}
          <div className="rounded-xl border border-[#e3d7c3] bg-[#faf5ea] p-4 dark:border-[#3c2f23] dark:bg-[#19130e]">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={handlePlayPause}
                disabled={audioLoading}
                aria-label={isPlaying ? t.pauseAudio : t.playAudio}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#228268] text-white transition-colors hover:bg-[#1a6853] disabled:opacity-60"
              >
                {audioLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="h-5 w-5" />
                ) : (
                  <Play className="h-5 w-5 translate-x-0.5" />
                )}
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#5c432c] dark:text-[#dfc39d]">
                    <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#228268] dark:text-[#58c4a5]" />
                    <span>
                      {t.aiVoiceLabel}
                      {langMeta.nativeName}
                    </span>
                  </span>
                  <span className="text-[#75614e] tabular-nums dark:text-[#a89682]">
                    {audioLoading
                      ? t.audioLoading
                      : `${formatAudioTime(currentTime)} / ${formatAudioTime(duration)}`}
                  </span>
                </div>

                <div className="mt-2">
                  <input
                    type="range"
                    min={0}
                    max={duration || 100}
                    step={0.1}
                    value={currentTime}
                    disabled={!duration}
                    onChange={(e) => handleSeek(Number(e.target.value))}
                    aria-label="Audio progress"
                    className="h-2 w-full cursor-pointer accent-[#228268]"
                    style={{
                      background: `linear-gradient(to ${dir === 'rtl' ? 'left' : 'right'}, #228268 ${progressPct}%, #dfd4c1 ${progressPct}%)`,
                    }}
                  />
                </div>
              </div>
            </div>

            {audioError && (
              <p className="mt-2.5 text-xs text-amber-800 dark:text-amber-300">{audioError}</p>
            )}
          </div>

          {/* Story section: "حكاية المكان" */}
          <section className="mt-6">
            <h2 className="font-display text-xl font-bold text-[#5D3A21] dark:text-[#E2C29A]">
              {t.storySectionTitle}
            </h2>
            <p className="mt-3 text-base leading-loose text-[#33251a] dark:text-[#e6dac8]">
              {landmark.story[lang]}
            </p>
          </section>

          {/* Quick Fact (only if present) */}
          {landmark.quickFact && (
            <div className="mt-5 rounded-xl border border-[#dfd0b8] bg-[#f5ede0] p-4 dark:border-[#423325] dark:bg-[#292018]">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#5D3A21] dark:text-[#E2C29A]">
                <Sparkles className="h-3.5 w-3.5 text-[#228268]" />
                <span>{t.quickFactTitle}</span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-[#3b2c1e] dark:text-[#eadcc8]">
                {landmark.quickFact[lang]}
              </p>
            </div>
          )}

          {/* Sources line */}
          <div className="mt-6 border-t border-[#e8decb] pt-4 text-xs text-[#6e5a47] dark:border-[#35291f] dark:text-[#a89682]">
            <span className="font-semibold text-[#4b3827] dark:text-[#d4c3ad]">
              {t.sourcesTitle}:{' '}
            </span>
            <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
              {landmark.sources.map((src, idx) => (
                <a
                  key={`${src.url}-${idx}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline decoration-[#c6b599] underline-offset-4 hover:text-[#228268] dark:hover:text-[#58c4a5]"
                >
                  <span>
                    {src.source} — {src.title}
                  </span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              ))}
            </span>
          </div>

          {/* Ask the guide button + inline chat drawer directly beneath */}
          <div className="mt-6 border-t border-[#e8decb] pt-5 dark:border-[#35291f]">
            <button
              type="button"
              onClick={() => setChatOpen((v) => !v)}
              aria-expanded={chatOpen}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#228268] bg-[#228268]/8 px-4 py-2.5 text-sm font-semibold text-[#1b6954] transition-colors hover:bg-[#228268]/15 dark:border-[#4eb396] dark:bg-[#228268]/20 dark:text-[#86dfc5]"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{t.askGuideBtn}</span>
            </button>

            {chatOpen && (
              <div className="mt-3 rounded-xl border border-[#dcd0bc] bg-[#faf6ee] p-4 dark:border-[#3c2f23] dark:bg-[#19130e]">
                <div className="mb-3 text-xs font-bold text-[#5D3A21] dark:text-[#E2C29A]">
                  {t.askGuideTitle} · {landmark.name[lang]}
                </div>

                <div className="max-h-72 space-y-2.5 overflow-y-auto pe-1">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-[#5D3A21] text-[#faf6ee] dark:bg-[#E2C29A] dark:text-[#19130e]'
                            : 'border border-[#e0d3be] bg-[#fffdf8] text-[#2a1d13] dark:border-[#382b20] dark:bg-[#241b14] dark:text-[#f3eadc]'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="flex justify-start">
                      <div className="inline-flex items-center gap-2 rounded-xl border border-[#e0d3be] bg-[#fffdf8] px-3.5 py-2 text-xs text-[#6e5a47] dark:border-[#382b20] dark:bg-[#241b14] dark:text-[#b4a390]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{t.askGuideThinking}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* 3 tappable suggestion chips under the chat messages */}
                <div className="mt-3 flex flex-wrap gap-2">
                  {suggestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={chatLoading}
                      onClick={() => void sendMessage(q)}
                      className="rounded-full bg-[#E6D9C3] px-3.5 py-1.5 text-xs font-medium text-[#3b2c1e] transition-colors hover:bg-[#dac8ab] disabled:opacity-50 dark:bg-[#3a2d22] dark:text-[#ebd8be] dark:hover:bg-[#49392b]"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                {chatError && (
                  <p className="mt-2 text-xs text-red-700 dark:text-red-400">{chatError}</p>
                )}

                <form onSubmit={handleSendChat} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={t.askGuidePlaceholder}
                    className="min-h-[44px] flex-1 rounded-xl border border-[#d6c9b3] bg-[#fffdf8] px-3.5 py-2 text-sm text-[#2a1d13] outline-none focus:border-[#228268] dark:border-[#423326] dark:bg-[#211a14] dark:text-[#f3eadc]"
                  />
                  <button
                    type="submit"
                    disabled={chatLoading || !chatInput.trim()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#228268] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1a6853] disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    <span className="hidden sm:inline">{t.askGuideSend}</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </article>

      {/* Next stop + "أنهيت الزيارة، المحطة التالية" / "أنهيت الزيارة" */}
      <section className="mt-5 rounded-2xl border border-[#dcd0bc] bg-[#fffdf8] p-5 shadow-xs dark:border-[#382b20] dark:bg-[#211a14]">
        {nextStop ? (
          <>
            <div className="text-xs font-bold text-[#228268] dark:text-[#58c4a5]">
              {t.nextStopTitle}
            </div>

            <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5">
                <img
                  src={nextStop.image}
                  alt={nextStop.name[lang]}
                  className="h-16 w-16 shrink-0 rounded-xl object-cover"
                />
                <div>
                  <h3 className="font-display text-lg font-bold text-[#2a1d13] dark:text-[#f3eadc]">
                    {nextStop.name[lang]}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#62503f] dark:text-[#c7b7a3]">
                    {directionText}
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#5D3A21] tabular-nums dark:text-[#E2C29A]">
                    <Footprints className="h-3.5 w-3.5" />
                    <span>{t.walkMinutes.replace('{n}', formatNumber(lang, walkToNextMin))}</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={getGoogleMapsWalkingUrl(nextStop.lat, nextStop.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#cfbda1] bg-[#f7f1e5] px-4 py-2 text-xs font-semibold text-[#3b2c1e] transition-colors hover:bg-[#ede3d2] dark:border-[#463628] dark:bg-[#2a2018] dark:text-[#ebd8be] dark:hover:bg-[#35291f]"
                >
                  <Navigation className="h-4 w-4" />
                  <span>{t.openInGoogleMaps}</span>
                </a>

                <button
                  type="button"
                  onClick={() => onFinishVisit(landmark.id, nextStop!.id)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#228268] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1a6853]"
                >
                  <Check className="h-4 w-4" />
                  <span>{isFinalTourStop ? t.finishVisitEnd : t.finishVisitNext}</span>
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <div className="text-sm font-semibold text-[#2a1d13] dark:text-[#f3eadc]">
              {landmark.name[lang]}
            </div>
            <button
              type="button"
              onClick={() => onFinishVisit(landmark.id, null)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#228268] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1a6853]"
            >
              <Check className="h-4 w-4" />
              <span>{t.finishVisitEnd}</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
