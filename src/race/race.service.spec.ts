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
        waitUntil: Date.now() + LOBBY_WAIT_MS,
        minPlayers: 2,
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
    const waitUntil = race.lobby().waitUntil;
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
      waitUntil,
    });
  });

  it('ignores a gift while the streak is still running', () => {
    race.handleGift({
      userId: '42',
      displayId: 'misha',
      giftType: 1,
      giftName: 'Rose',
      repeatEnd: 0,
      repeatCount: 4,
      diamondCount: 1,
    });
    expect(events).toEqual([]);
  });

  it('does not start after 15s when only one viewer chose a lane', () => {
    race.handleChat({ userId: '1', displayId: 'anna', content: '1' });
    vi.advanceTimersByTime(LOBBY_WAIT_MS);

    expect(events.some((event) => event.type === 'start')).toBe(false);
    expect(race.lobby()).toMatchObject({
      phase: 'waiting',
      players: 1,
      waitUntil: null,
    });
  });

  it('starts the countdown 15s after the last lane choice when two viewers joined', () => {
    race.handleChat({ userId: '1', displayId: 'anna', content: '1' });
    race.handleChat({ userId: '2', displayId: 'boris', content: '2' });
    vi.advanceTimersByTime(LOBBY_WAIT_MS - 1);
    expect(events.some((event) => event.type === 'start')).toBe(false);

    vi.advanceTimersByTime(1);
    expect(events.at(-2)).toMatchObject({
      type: 'lobby',
      phase: 'starting',
      players: 2,
      waitUntil: null,
    });
    expect(events.at(-1)).toEqual({ type: 'start' });
  });

  it('restarts the 15s wait when another viewer chooses a lane', () => {
    race.handleChat({ userId: '1', displayId: 'anna', content: '1' });
    race.handleChat({ userId: '2', displayId: 'boris', content: '2' });
    vi.advanceTimersByTime(10_000);
    race.handleChat({ userId: '3', displayId: 'kira', content: '3' });
    vi.advanceTimersByTime(LOBBY_WAIT_MS - 1);
    expect(events.some((event) => event.type === 'start')).toBe(false);

    vi.advanceTimersByTime(1);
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

  it('resets the lobby after the race and waits for lane choices again', () => {
    race.handleChat({ userId: '1', displayId: 'anna', content: '1' });
    race.handleChat({ userId: '2', displayId: 'boris', content: '2' });
    vi.advanceTimersByTime(LOBBY_WAIT_MS);
    race.markFinished();
    race.handleChat({ userId: '3', displayId: 'kira', content: '4' });
    expect(race.lobby().players).toBe(2);

    vi.advanceTimersByTime(RESULT_HOLD_MS);
    expect(race.lobby()).toMatchObject({
      phase: 'waiting',
      players: 0,
      waitUntil: null,
    });

    race.handleChat({ userId: '3', displayId: 'kira', content: '4' });
    expect(race.lobby()).toMatchObject({
      phase: 'waiting',
      players: 1,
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
        waitUntil: Date.now() + LOBBY_WAIT_MS,
        minPlayers: 2,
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

  it('starts after the host and one viewer both chose a lane', () => {
    race.joinHost(0);
    race.handleChat({ userId: '1', displayId: 'anna', content: '1' });
    vi.advanceTimersByTime(LOBBY_WAIT_MS);

    expect(events.some((event) => event.type === 'start')).toBe(true);
    expect(race.lobby()).toMatchObject({
      phase: 'starting',
      players: 2,
      hostLane: 0,
    });
  });
});
