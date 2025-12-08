
export interface GeneratedResponse {
  code: string;
  explanation?: string;
}

export enum AppState {
  IDLE = 'IDLE',
  ANALYZING = 'ANALYZING',
  GENERATING = 'GENERATING',
  COMPLETE = 'COMPLETE',
  ERROR = 'ERROR'
}

export interface Hotspot {
  id: string;
  x: number; // Percentage (0-100)
  y: number; // Percentage (0-100)
  width: number; // Percentage (0-100)
  height: number; // Percentage (0-100)
  targetScreenId: string;
  label?: string; // AI generated description (e.g., "Login Button")
}

export interface ScreenData {
  id: string; // Unique ID for internal tracking
  file: File; // Original file reference
  src: string; // Data URI for preview
  width: number;
  height: number;
  type: string;
  name: string; // User defined name (e.g. "Home", "Login")
  hotspots: Hotspot[]; // User defined interactive zones
}
