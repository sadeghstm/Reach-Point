export interface LatLng {
  lat: number;
  lng: number;
}

export interface DestinationTarget {
  id: string;
  name: string;
  address?: string;
  lat: number;
  lng: number;
  radiusMeters: number;
}

export interface SavedPlace extends DestinationTarget {
  createdAt: number;
  lastUsedAt?: number;
}

export interface GpsReading {
  lat: number;
  lng: number;
  accuracy: number;
  speed: number | null;
  timestamp: number;
  isSimulated?: boolean;
}

export type TripStatus = 'idle' | 'armed' | 'arrived';

export type SoundTone = 'chime' | 'bell' | 'beacon';

export type DistanceUnit = 'metric' | 'imperial';

export type ThemeMode = 'light' | 'dark';

export interface AlertSettings {
  notificationEnabled: boolean;
  soundEnabled: boolean;
  soundTone: SoundTone;
  vibrationEnabled: boolean;
  keepScreenAwake: boolean;
  distanceUnit: DistanceUnit;
  theme: ThemeMode;
}

export interface PlaceSearchResult {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  isCoordinateMatch?: boolean;
}

export type ActiveTab = 'trip' | 'saved' | 'settings';
