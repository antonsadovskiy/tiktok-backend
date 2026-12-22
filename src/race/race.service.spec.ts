import { RaceService } from './race.service.js';
import {
  LOBBY_WAIT_MS,
  RESULT_HOLD_MS,
  type RaceMessage,
} from './race.types.js';

describe('RaceService', () => {
  let race: RaceService;
  let events: RaceMessage[];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T19:00:00.000Z'));
    race = new RaceService();
    events = [];
    race.events.subscribe((event) => events.push(event));
  });

  afterEach(() => {
    race.onModuleDestroy();
    vi.useRealTimers();
  });

  it('joins a lane from chat and then boosts that lane', () => {
    race.handleChat({
      userId: '42',
      displayId: 'misha',
      content: '3',
    });
    race.handleLike({ userId: '42', displayId: 'misha', count: 5 });

    expect(events).toEqual([
      { type: 'join', lane: 2, user: 'misha' },
      {
        type: 'lobby',
        phase: 'waiting',
        players: 1,
        waitUntil: null,
        hostLane: null,
      },
      {
        type: 'boost',
        lane: 2,
        delta: 5,
        source: 'like',
        user: 'misha',
        giftName: undefined,
      },
    ]);
  });

  it('keeps the first lane choice and ignores a later change', () => {
    race.handleChat({ userId: '42', displayId: 'misha', content: '3' });
    events.length = 0;

    race.handleChat({ userId: '42', displayId: 'misha', content: '5' });
    race.handleLike({ userId: '42', displayId: 'misha', count: 2 });

    expect(events).toEqual([
      {
        type: 'boost',
        lane: 2,
        delta: 2,
        source: 'like',
        user: 'misha',
        giftName: undefined,
      },
    ]);
    expect(race.lobby()).toMatchObject({
      players: 1,
      waitUntil: null,
    });
  });

  it('ignores a gift while the streak is still running', () => {
    race.handleGift({
      userId: '42',
      displayId: 'misha',
      giftType: 1,
      giftName: 'TikTok',
      repeatEnd: 0,
      repeatCount: 4,
      diamondCount: 1,
    });
    expect(events).toEqual([]);
  });

  it('does not start after lane choices alone', () => {
    race.handleChat({ userId: '1', displayId: 'anna', content: '1' });
    race.handleChat({ userId: '2', displayId: 'boris', content: '2' });
    vi.advanceTimersByTime(LOBBY_WAIT_MS);

    expect(events.some((event) => event.type === 'start')).toBe(false);
    expect(race.lobby()).toMatchObject({
      phase: 'waiting',
      players: 2,
      waitUntil: null,
    });
  });

  it('starts the countdown 15s after a rose gift', () => {
    race.handleChat({ userId: '1', displayId: 'anna', content: '1' });
    race.handleGift({
      userId: '8',
      displayId: 'mira',
      giftType: 1,
      giftName: 'Rose',
      repeatEnd: 1,
      repeatCount: 1,
      diamondCount: 1,
    });
    expect(race.lobby()).toMatchObject({
      phase: 'waiting',
      waitUntil: Date.now() + LOBBY_WAIT_MS,
    });

    vi.advanceTimersByTime(LOBBY_WAIT_MS - 1);
    expect(events.some((event) => event.type === 'start')).toBe(false);

    vi.advanceTimersByTime(1);
    expect(events.at(-2)).toMatchObject({
      type: 'lobby',
      phase: 'starting',
      waitUntil: null,
    });
    expect(events.at(-1)).toEqual({ type: 'start' });
  });

  it('starts the rose countdown even while a rose streak is still running', () => {
    race.handleGift({
      userId: '8',
      displayId: 'mira',
      giftType: 1,
      giftName: 'Роза',
      repeatEnd: 0,
      repeatCount: 3,
      diamondCount: 1,
    });

    expect(race.lobby().waitUntil).toBe(Date.now() + LOBBY_WAIT_MS);
    expect(events.some((event) => event.type === 'boost')).toBe(false);
  });

  it('does not restart the 15s wait when another rose arrives', () => {
    race.handleGift({
      userId: '8',
      displayId: 'mira',
      giftType: 1,
      giftName: 'Rose',
      repeatEnd: 1,
      repeatCount: 1,
      diamondCount: 1,
    });
    const waitUntil = race.lobby().waitUntil;
    vi.advanceTimersByTime(10_000);
    race.handleGift({
      userId: '9',
      displayId: 'leo',
      giftType: 1,
      giftName: 'Rose',
      repeatEnd: 1,
      repeatCount: 1,
      diamondCount: 1,
    });

    expect(race.lobby().waitUntil).toBe(waitUntil);
    vi.advanceTimersByTime(LOBBY_WAIT_MS - 10_000);
    expect(events.some((event) => event.type === 'start')).toBe(true);
  });

  it('starts immediately from the dev force start', () => {
    race.forceStart();
    expect(race.lobby()).toMatchObject({
      phase: 'starting',
      players: 0,
      waitUntil: null,
    });
    expect(events.at(-1)).toEqual({ type: 'start' });
  });

  it('resets the lobby after the race and waits for a rose again', () => {
    race.handleChat({ userId: '1', displayId: 'anna', content: '1' });
    race.handleGift({
      userId: '8',
      displayId: 'mira',
      giftType: 1,
      giftName: 'Rose',
      repeatEnd: 1,
      repeatCount: 1,
      diamondCount: 1,
    });
    vi.advanceTimersByTime(LOBBY_WAIT_MS);
    race.markFinished();
    race.handleChat({ userId: '3', displayId: 'kira', content: '4' });
    expect(race.lobby().players).toBe(1);

    vi.advanceTimersByTime(RESULT_HOLD_MS);
    expect(race.lobby()).toMatchObject({
      phase: 'waiting',
      players: 0,
      waitUntil: null,
    });

    race.handleChat({ userId: '3', displayId: 'kira', content: '4' });
    vi.advanceTimersByTime(LOBBY_WAIT_MS);
    expect(race.lobby()).toMatchObject({
      phase: 'waiting',
      players: 1,
      waitUntil: null,
    });
  });

  it('lets the stream host join a lane from the overlay', () => {
    race.setTikTokStatus({
      state: 'connected',
      username: 'boyilineboy',
      roomId: 'room-1',
      error: '',
    });
    events.length = 0;

    race.joinHost(3);
    race.joinHost(5);
    race.handleLike({
      userId: '99',
      displayId: 'boyilineboy',
      count: 4,
    });

    expect(events).toEqual([
      { type: 'join', lane: 3, user: 'boyilineboy' },
      {
        type: 'lobby',
        phase: 'waiting',
        players: 1,
        waitUntil: null,
        hostLane: 3,
      },
      {
        type: 'boost',
        lane: 3,
        delta: 4,
        source: 'like',
        user: 'boyilineboy',
        giftName: undefined,
      },
    ]);
  });

  it('counts the host chat as the same player as the overlay pick', () => {
    race.setTikTokStatus({
      state: 'connected',
      username: 'Boyilineboy',
      roomId: 'room-1',
      error: '',
    });
    race.handleChat({
      userId: '99',
      displayId: 'boyilineboy',
      content: '2',
    });
    race.joinHost(6);

    expect(race.lobby()).toMatchObject({
      players: 1,
      hostLane: 1,
    });
  });
});
