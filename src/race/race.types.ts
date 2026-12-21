export const LANE_COUNT = 7;
export const LOBBY_WAIT_MS = 15_000;
export const MIN_PLAYERS = 2;
export const RESULT_HOLD_MS = 6_000;
/** Если фронт не прислал финиш: отсчёт, гонка и запас на замедление. */
export const START_SAFETY_MS = 50_000;

export type RacePhase = 'waiting' | 'starting' | 'racing' | 'results';

export type TikTokLinkState =
  'idle' | 'connecting' | 'connected' | 'waiting' | 'error';

export type TikTokStatus = {
  state: TikTokLinkState;
  username: string;
  roomId: string;
  error: string;
};

export type RaceBoost = {
  type: 'boost';
  lane: number;
  delta: number;
  source: 'like' | 'gift';
  user: string;
  giftName?: string;
};

export type RaceJoin = {
  type: 'join';
  lane: number;
  user: string;
};

export type RaceStatusMessage = {
  type: 'status';
  tiktok: TikTokStatus;
};

export type RaceLobby = {
  type: 'lobby';
  phase: RacePhase;
  players: number;
  waitUntil: number | null;
  minPlayers: number;
  hostLane: number | null;
};

export type RaceStart = {
  type: 'start';
};

export type RaceMessage =
  | RaceBoost
  | RaceJoin
  | RaceStatusMessage
  | RaceLobby
  | RaceStart;
