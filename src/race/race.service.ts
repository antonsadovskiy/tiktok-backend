import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Subject } from 'rxjs';
import {
  giftDelta,
  HOST_KEY,
  isRoseGift,
  laneFromUserId,
  likeDelta,
  parseLaneComment,
  sameTikTokUser,
  viewerKey,
  viewerName,
} from './race.rules.js';
import {
  LANE_COUNT,
  LOBBY_WAIT_MS,
  RESULT_HOLD_MS,
  START_SAFETY_MS,
  type RaceLobby,
  type RaceMessage,
  type RacePhase,
  type TikTokStatus,
} from './race.types.js';

export type ChatInput = {
  userId?: string;
  displayId?: string;
  nickname?: string;
  content?: string;
};

export type LikeInput = {
  userId?: string;
  displayId?: string;
  nickname?: string;
  count?: number;
};

export type GiftInput = {
  userId?: string;
  displayId?: string;
  nickname?: string;
  giftType?: number;
  giftName?: string;
  repeatEnd?: number;
  repeatCount?: number;
  diamondCount?: number;
};

@Injectable()
export class RaceService implements OnModuleDestroy {
  readonly events = new Subject<RaceMessage>();
  private readonly lanes = new Map<string, number>();
  private tiktok: TikTokStatus = {
    state: 'idle',
    username: '',
    roomId: '',
    error: '',
  };
  private phase: RacePhase = 'waiting';
  private waitUntil: number | null = null;
  private waitTimer: ReturnType<typeof setTimeout> | null = null;
  private phaseTimer: ReturnType<typeof setTimeout> | null = null;

  onModuleDestroy() {
    this.clearWaitTimer();
    this.clearPhaseTimer();
  }

  status(): TikTokStatus {
    return { ...this.tiktok };
  }

  lobby(): RaceLobby {
    return {
      type: 'lobby',
      phase: this.phase,
      players: this.lanes.size,
      waitUntil: this.waitUntil,
      hostLane: this.lanes.get(HOST_KEY) ?? null,
    };
  }

  setTikTokStatus(next: TikTokStatus) {
    this.tiktok = { ...next };
    this.events.next({ type: 'status', tiktok: this.status() });
  }

  handleChat(input: ChatInput) {
    if (this.phase !== 'waiting') return;
    const lane = parseLaneComment(input.content ?? '');
    if (lane === null) return;
    this.joinLane(
      this.playerKey(input),
      lane,
      this.isHost(input)
        ? this.hostName()
        : viewerName(input.displayId, input.nickname),
    );
  }

  joinHost(lane: number) {
    if (!Number.isInteger(lane) || lane < 0 || lane >= LANE_COUNT) return;
    this.joinLane(HOST_KEY, lane, this.hostName());
  }

  handleLike(input: LikeInput) {
    const delta = likeDelta(input.count ?? 0);
    if (delta <= 0) return;
    this.boost(input, delta, 'like');
  }

  handleGift(input: GiftInput) {
    if (this.phase === 'waiting' && isRoseGift(input.giftName)) {
      this.armRoseTimer();
    }
    const delta = giftDelta(input);
    if (delta === null) return;
    this.boost(input, delta, 'gift', input.giftName);
  }

  forceStart() {
    if (this.phase !== 'waiting') return;
    this.beginStart();
  }

  markRacing() {
    if (this.phase !== 'starting') return;
    this.phase = 'racing';
    this.publishLobby();
  }

  markFinished() {
    if (this.phase !== 'starting' && this.phase !== 'racing') return;
    this.phase = 'results';
    this.clearPhaseTimer();
    this.publishLobby();
    this.phaseTimer = setTimeout(() => this.resetLobby(), RESULT_HOLD_MS);
  }

  resetLobby() {
    this.clearWaitTimer();
    this.clearPhaseTimer();
    this.lanes.clear();
    this.phase = 'waiting';
    this.waitUntil = null;
    this.publishLobby();
  }

  private boost(
    input: LikeInput,
    delta: number,
    source: 'like' | 'gift',
    giftName?: string,
  ) {
    const key = this.playerKey(input);
    const lane = this.lanes.get(key) ?? laneFromUserId(key);
    this.events.next({
      type: 'boost',
      lane,
      delta,
      source,
      user: viewerName(input.displayId, input.nickname),
      giftName,
    });
  }

  private joinLane(key: string, lane: number, user: string) {
    if (this.phase !== 'waiting') return;
    if (this.lanes.has(key)) return;
    this.lanes.set(key, lane);
    this.events.next({
      type: 'join',
      lane,
      user,
    });
    this.publishLobby();
  }

  private playerKey(input: { userId?: string; displayId?: string }) {
    return this.isHost(input)
      ? HOST_KEY
      : viewerKey(input.userId, input.displayId);
  }

  private isHost(input: { displayId?: string }) {
    return sameTikTokUser(input.displayId, this.tiktok.username);
  }

  private hostName() {
    return this.tiktok.username.trim() || 'автор';
  }

  private armRoseTimer() {
    if (this.waitTimer) return;
    this.armWaitTimer();
    this.publishLobby();
  }

  private armWaitTimer() {
    this.clearWaitTimer();
    this.waitUntil = Date.now() + LOBBY_WAIT_MS;
    this.waitTimer = setTimeout(() => this.onWaitElapsed(), LOBBY_WAIT_MS);
  }

  private onWaitElapsed() {
    this.waitTimer = null;
    this.waitUntil = null;
    if (this.phase !== 'waiting') return;
    this.beginStart();
  }

  private beginStart() {
    this.clearWaitTimer();
    this.waitUntil = null;
    this.phase = 'starting';
    this.publishLobby();
    this.events.next({ type: 'start' });
    this.clearPhaseTimer();
    this.phaseTimer = setTimeout(() => this.markFinished(), START_SAFETY_MS);
  }

  private publishLobby() {
    this.events.next(this.lobby());
  }

  private clearWaitTimer() {
    if (!this.waitTimer) return;
    clearTimeout(this.waitTimer);
    this.waitTimer = null;
  }

  private clearPhaseTimer() {
    if (!this.phaseTimer) return;
    clearTimeout(this.phaseTimer);
    this.phaseTimer = null;
  }
}
