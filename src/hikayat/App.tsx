import { useState, useEffect, useMemo } from 'react';
import landmarksRaw from './data/landmarks.json';
import { I18N, LANGUAGES } from './data/i18n';
import type { AppScreen, Landmark, LanguageCode, UserProfile } from './types';
import { getDistanceMeters } from './utils/geo';
import { TopHeader } from './components/TopHeader';
import { LoginScreen } from './components/LoginScreen';
import { LocationScreen } from './components/LocationScreen';
import { BookshelfScreen } from './components/BookshelfScreen';
import { LandmarkPage } from './components/LandmarkPage';
import { SuggestedRouteScreen } from './components/SuggestedRouteScreen';
import { MapScreen } from './components/MapScreen';
import { AccountScreen } from './components/AccountScreen';
import { EndTourScreen } from './components/EndTourScreen';
import {
  loadCurrentUser,
  loadRouteState,
  saveRouteState,
  savePreferredLanguage,
  setLandmarkVisited,
  signOut,
  type RouteState,
} from './backend';

const allLandmarks = landmarksRaw as Landmark[];

export default function App() {
  const [lang, setLang] = useState<LanguageCode>('ar');
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [screen, setScreen] = useState<AppScreen>('login');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [routeState, setRouteState] = useState<RouteState | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);

  const [originCoords, setOriginCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [selectedLandmarkId, setSelectedLandmarkId] = useState<string>(allLandmarks[0].id);
  const [activeRouteIds, setActiveRouteIds] = useState<string[] | null>(null);

  const langMeta = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];
  const t = I18N[lang];

  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute('lang', lang);
    html.setAttribute('dir', langMeta.dir);
    if (darkMode) {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
  }, [lang, langMeta.dir, darkMode]);

  const applyLoadedUser = async (): Promise<boolean> => {
    const loaded = await loadCurrentUser();
    if (!loaded) return false;
    setUser(loaded.user);
    if (loaded.preferredLanguage) setLang(loaded.preferredLanguage);
    setRouteState(await loadRouteState(loaded.user.id));
    return true;
  };

  useEffect(() => {
    let active = true;
    applyLoadedUser()
      .then((found) => {
        if (active && found) setScreen('location');
      })
      .catch(() => {
        // ignore
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleChangeLang = (next: LanguageCode) => {
    setLang(next);
    if (user) void savePreferredLanguage(user.id, next);
  };

  const persistRoute = (patch: Partial<RouteState>) => {
    if (!user) return;
    const next: RouteState = {
      start_mode: routeState?.start_mode ?? 'beginning',
      minutes: routeState?.minutes ?? 60,
      current_index: routeState?.current_index ?? 0,
      ...patch,
    };
    setRouteState(next);
    void saveRouteState(user.id, next);
  };

  const sortedLandmarks = useMemo(() => {
    if (!originCoords) {
      return [...allLandmarks].sort((a, b) => a.order - b.order);
    }
    return [...allLandmarks].sort((a, b) => {
      const da = getDistanceMeters(originCoords.lat, originCoords.lng, a.lat, a.lng);
      const db = getDistanceMeters(originCoords.lat, originCoords.lng, b.lat, b.lng);
      return da - db;
    });
  }, [originCoords]);

  const nearestId = originCoords && sortedLandmarks.length > 0 ? sortedLandmarks[0].id : null;

  const handleAuthSuccess = async () => {
    try {
      await applyLoadedUser();
    } catch {
      // ignore
    }
    setScreen('location');
  };

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch {
      // ignore
    }
    setUser(null);
    setAuthToken(null);
    setOriginCoords(null);
    setActiveRouteIds(null);
    setRouteState(null);
    setScreen('login');
  };

  const markLandmarkVisited = async (landmarkId: string, visited: boolean) => {
    if (!user) return;
    const prevIds = user.visitedIds;
    const nextSet = new Set(prevIds);
    if (visited) {
      nextSet.add(landmarkId);
    } else {
      nextSet.delete(landmarkId);
    }
    const nextIds = Array.from(nextSet);
    setUser({ ...user, visitedIds: nextIds });

    try {
      await setLandmarkVisited(user.id, landmarkId, visited);
    } catch {
      // keep optimistic local state
    }
  };

  // Opening a landmark freely clears activeRouteIds unless triggered by SuggestedRouteScreen
  const handleOpenLandmarkFreely = (landmarkId: string) => {
    setActiveRouteIds(null);
    setSelectedLandmarkId(landmarkId);
    setScreen('landmark');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartRoute = (routeIds: string[], firstLandmarkId: string) => {
    // Returning users continue the route from the stop where they stopped.
    const savedIndex = routeState?.current_index ?? 0;
    let startId = firstLandmarkId;
    if (firstLandmarkId === routeIds[0] && savedIndex > 0 && savedIndex < routeIds.length) {
      startId = routeIds[savedIndex];
    }
    setActiveRouteIds(routeIds);
    setSelectedLandmarkId(startId);
    persistRoute({ current_index: Math.max(0, routeIds.indexOf(startId)) });
    setScreen('landmark');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Triggered when user taps "أنهيت الزيارة، المحطة التالية" or "أنهيت الزيارة"
  const handleFinishVisit = (landmarkId: string, nextLandmarkId: string | null) => {
    if (!user) return;
    const nextSet = new Set(user.visitedIds);
    nextSet.add(landmarkId);
    const updatedVisitedCount = nextSet.size;

    void markLandmarkVisited(landmarkId, true);

    // Case (b): started a suggested route and finished the LAST landmark of that route
    if (activeRouteIds && activeRouteIds.length > 0) {
      const idx = activeRouteIds.indexOf(landmarkId);
      if (idx === activeRouteIds.length - 1 || !nextLandmarkId) {
        setActiveRouteIds(null);
        persistRoute({ current_index: 0 });
        setScreen('endTour');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setSelectedLandmarkId(nextLandmarkId);
      persistRoute({ current_index: Math.max(0, activeRouteIds.indexOf(nextLandmarkId)) });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Case (a): visited ALL landmarks (each marked ✓ via "أنهيت الزيارة، المحطة التالية")
    if (updatedVisitedCount >= allLandmarks.length || !nextLandmarkId) {
      setScreen('endTour');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSelectedLandmarkId(nextLandmarkId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeLandmark =
    allLandmarks.find((l) => l.id === selectedLandmarkId) || sortedLandmarks[0] || allLandmarks[0];

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#f6f1e7] dark:bg-[#16110d]">
        <TopHeader
          screen={screen}
          onNavigate={setScreen}
          lang={lang}
          onChangeLang={handleChangeLang}
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((v) => !v)}
          user={null}
          t={t}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f6f1e7] text-[#261c14] transition-colors dark:bg-[#16110d] dark:text-[#f3eadc]">
      <TopHeader
        screen={screen}
        onNavigate={(nextScreen) => {
          if (!user && nextScreen !== 'login') {
            setScreen('login');
            return;
          }
          // Never navigate to endTour directly via nav
          if (nextScreen === 'endTour') return;
          setScreen(nextScreen);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        lang={lang}
        onChangeLang={handleChangeLang}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((v) => !v)}
        user={user}
        t={t}
      />

      <main>
        {screen === 'login' && (
          <LoginScreen t={t} onAuthSuccess={() => void handleAuthSuccess()} />
        )}

        {screen === 'location' && (
          <LocationScreen
            landmarks={allLandmarks}
            lang={lang}
            t={t}
            onGpsResolved={(coords) => {
              setOriginCoords(coords);
              setScreen('shelf');
            }}
            onPickLandmarkOrigin={(landmarkId) => {
              const found = allLandmarks.find((l) => l.id === landmarkId);
              if (found) {
                setOriginCoords({ lat: found.lat, lng: found.lng });
              }
              setScreen('shelf');
            }}
            onSkip={() => {
              setOriginCoords(null);
              setScreen('shelf');
            }}
          />
        )}

        {screen === 'shelf' && user && (
          <BookshelfScreen
            landmarks={sortedLandmarks}
            lang={lang}
            t={t}
            originCoords={originCoords}
            nearestId={nearestId}
            visitedIds={user.visitedIds}
            onOpenLandmark={handleOpenLandmarkFreely}
          />
        )}

        {screen === 'landmark' && user && (
          <LandmarkPage
            landmark={activeLandmark}
            allLandmarks={sortedLandmarks}
            activeRouteIds={activeRouteIds}
            visitedIds={user.visitedIds}
            lang={lang}
            dir={langMeta.dir}
            t={t}
            originCoords={originCoords}
            isNearest={Boolean(originCoords && nearestId === activeLandmark.id)}
            isVisited={user.visitedIds.includes(activeLandmark.id)}
            onFinishVisit={handleFinishVisit}
            onBack={() => setScreen('shelf')}
          />
        )}

        {screen === 'route' && user && (
          <SuggestedRouteScreen
            landmarks={allLandmarks}
            lang={lang}
            t={t}
            originCoords={originCoords}
            visitedIds={user.visitedIds}
            onStartRoute={handleStartRoute}
            initialStartMode={routeState?.start_mode ?? null}
            initialMinutes={routeState?.minutes ?? null}
            onSettingsChange={(start_mode, minutes) => {
              if (routeState?.start_mode === start_mode && routeState?.minutes === minutes) return;
              persistRoute({ start_mode, minutes, current_index: 0 });
            }}
            onRequestLocation={() => setScreen('location')}
          />
        )}

        {screen === 'map' && user && (
          <MapScreen
            landmarks={sortedLandmarks}
            lang={lang}
            t={t}
            originCoords={originCoords}
            nearestId={nearestId}
            visitedIds={user.visitedIds}
            activeRouteIds={activeRouteIds}
            onLocateUser={(coords) => setOriginCoords(coords)}
            onOpenLandmark={handleOpenLandmarkFreely}
          />
        )}

        {screen === 'account' && user && (
          <AccountScreen
            user={user}
            landmarks={allLandmarks}
            lang={lang}
            t={t}
            onUpgradeGuest={() => {
              void applyLoadedUser();
            }}
            onSignOut={handleSignOut}
            onOpenLandmark={handleOpenLandmarkFreely}
            onChangeLocation={() => setScreen('location')}
          />
        )}

        {screen === 'endTour' && user && (
          <EndTourScreen
            lang={lang}
            t={t}
            visitedCount={user.visitedIds.length}
            totalCount={allLandmarks.length}
            authToken={authToken}
            userId={user.id}
            onBackToShelf={() => setScreen('shelf')}
          />
        )}
      </main>
    </div>
  );
}
