import {
  giftDelta,
  isRoseGift,
  laneFromUserId,
  likeDelta,
  parseLaneComment,
} from './race.rules.js';

describe('race rules', () => {
  it('reads a lane from chat', () => {
    expect(parseLaneComment('1')).toBe(0);
    expect(parseLaneComment(' полоса 7 ')).toBe(6);
    expect(parseLaneComment('#3')).toBe(2);
    expect(parseLaneComment('привет')).toBeNull();
    expect(parseLaneComment('8')).toBeNull();
  });

  it('caps like boosts and ignores empty batches', () => {
    expect(likeDelta(0)).toBe(0);
    expect(likeDelta(4)).toBe(4);
    expect(likeDelta(40)).toBe(10);
  });

  it('counts a streak gift only when the combo ends', () => {
    expect(
      giftDelta({ giftType: 1, repeatEnd: 0, repeatCount: 3, diamondCount: 1 }),
    ).toBeNull();
    expect(
      giftDelta({ giftType: 1, repeatEnd: 1, repeatCount: 3, diamondCount: 1 }),
    ).toBe(10);
    expect(
      giftDelta({
        giftType: 2,
        repeatEnd: 0,
        repeatCount: 1,
        diamondCount: 99,
      }),
    ).toBe(198);
  });

  it('recognizes a rose gift by English and Russian names', () => {
    expect(isRoseGift('Rose')).toBe(true);
    expect(isRoseGift(' роза ')).toBe(true);
    expect(isRoseGift('TikTok')).toBe(false);
  });

  it('maps the same viewer to the same fallback lane', () => {
    expect(laneFromUserId('viewer-1')).toBe(laneFromUserId('viewer-1'));
    expect(laneFromUserId('viewer-1')).toBeGreaterThanOrEqual(0);
    expect(laneFromUserId('viewer-1')).toBeLessThan(7);
  });
});
