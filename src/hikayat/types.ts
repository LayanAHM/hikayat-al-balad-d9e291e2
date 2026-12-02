export type LanguageCode = 'ar' | 'en' | 'ur' | 'id' | 'tr' | 'fr';

export type LocalizedText = Record<LanguageCode, string>;

export interface LandmarkSource {
  kind: 'official' | 'press';
  source: string;
  title: string;
  url: string;
}

export interface Landmark {
  id: string;
  name: LocalizedText;
  type: LocalizedText;
  story: LocalizedText;
  quickFact: LocalizedText | null;
  sources: LandmarkSource[];
  image: string;
  lat: number;
  lng: number;
  order: number;
}

export type AppScreen =
  | 'login'
  | 'location'
  | 'shelf'
  | 'landmark'
  | 'route'
  | 'map'
  | 'account'
  | 'endTour';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  isGuest: boolean;
  visitedIds: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}
