import { LANE_COUNT } from './race.types.js';

export const LIKE_SPEED = 1;
export const LIKE_SPEED_CAP = 10;
export const GIFT_SPEED_PER_DIAMOND = 2;
export const MIN_GIFT_SPEED = 10;

const LANE_COMMENT = /^(?:полоса\s*)?#?([1-7])$/i;

export function parseLaneComment(content: string): number | null {
  const match = content.trim().match(LANE_COMMENT);
  if (!match) return null;
  return Number(match[1]) - 1;
}

export function laneFromUserId(userId: string): number {
  let hash = 0;
  for (let index = 0; index < userId.length; index++) {
    hash = (hash * 31 + userId.charCodeAt(index)) >>> 0;
  }
  return hash % LANE_COUNT;
}

export function likeDelta(count: number): number {
  if (!Number.isFinite(count) || count <= 0) return 0;
  return Math.min(LIKE_SPEED_CAP, Math.floor(count) * LIKE_SPEED);
}

export function isRoseGift(giftName?: string): boolean {
  const name = giftName?.trim().toLowerCase();
  return name === 'rose' || name === 'роза';
}

export function giftDelta(input: {
  giftType?: number;
  repeatEnd?: number;
  repeatCount?: number;
  diamondCount?: number;
}): number | null {
  if (input.giftType === 1 && input.repeatEnd !== 1) return null;
  const diamonds = Math.max(1, input.diamondCount ?? 1);
  const repeats = Math.max(1, input.repeatCount ?? 1);
  return Math.max(MIN_GIFT_SPEED, diamonds * repeats * GIFT_SPEED_PER_DIAMOND);
}

export const HOST_KEY = 'host';

export function viewerKey(userId?: string, displayId?: string): string {
  const key = userId?.trim() || displayId?.trim();
  return key && key.length > 0 ? key : 'unknown';
}

export function sameTikTokUser(left?: string, right?: string): boolean {
  const a = left?.trim().replace(/^@/, '').toLowerCase();
  const b = right?.trim().replace(/^@/, '').toLowerCase();
  return Boolean(a && b && a === b);
}

export function viewerName(displayId?: string, nickname?: string): string {
  return displayId?.trim() || nickname?.trim() || 'зритель';
}
