import { describe, it, expect } from 'vitest';
import {
    getEffectiveSubscriptionPrice,
    getSubscriptionMonthlyBurn,
    getAccountMonthlyBurn,
    getAccountRunwayMonths,
} from './pricing';

describe('getEffectiveSubscriptionPrice', () => {
    const now = new Date('2026-06-15T12:00:00.000Z');

    it('無調價設定時回傳 base_price', () => {
        expect(getEffectiveSubscriptionPrice({ base_price: 58 }, now)).toBe(58);
        expect(getEffectiveSubscriptionPrice({ base_price: 58, next_price: null, effective_date: null }, now)).toBe(58);
        expect(getEffectiveSubscriptionPrice({ base_price: null }, now)).toBe(0);
    });

    it('未來調價尚未生效時維持回傳 base_price', () => {
        expect(
            getEffectiveSubscriptionPrice(
                {
                    base_price: 58,
                    next_price: 78,
                    effective_date: '2026-06-16T00:00:00.000Z',
                },
                now
            )
        ).toBe(58);
    });

    it('今日剛好到達或過去已生效的調價回傳 next_price', () => {
        // 剛好等於生效日時間點
        expect(
            getEffectiveSubscriptionPrice(
                {
                    base_price: 58,
                    next_price: 78,
                    effective_date: '2026-06-15T12:00:00.000Z',
                },
                now
            )
        ).toBe(78);

        // 過去已生效日期
        expect(
            getEffectiveSubscriptionPrice(
                {
                    base_price: 58,
                    next_price: 78,
                    effective_date: '2026-05-01',
                },
                now
            )
        ).toBe(78);
    });
});

describe('getSubscriptionMonthlyBurn', () => {
    const now = new Date('2026-06-15T12:00:00.000Z');

    it('月繳訂閱直接回傳有效價格', () => {
        expect(
            getSubscriptionMonthlyBurn(
                { base_price: 68, cycle: 'monthly' },
                now
            )
        ).toBe(68);
    });

    it('年繳訂閱依有效價格除以 12 換算月均消耗', () => {
        expect(
            getSubscriptionMonthlyBurn(
                { base_price: 1200, cycle: 'yearly' },
                now
            )
        ).toBe(100);

        // 年繳且已生效調價
        expect(
            getSubscriptionMonthlyBurn(
                {
                    base_price: 1200,
                    next_price: 1440,
                    effective_date: '2026-06-01',
                    cycle: 'yearly',
                },
                now
            )
        ).toBe(120);
    });
});

describe('getAccountMonthlyBurn', () => {
    const now = new Date('2026-06-15T12:00:00.000Z');

    it('無訂閱時回傳 0', () => {
        expect(getAccountMonthlyBurn({}, now)).toBe(0);
        expect(getAccountMonthlyBurn({ subscriptions: [] }, now)).toBe(0);
    });

    it('多筆訂閱加總（含月繳、年繳與生效/未生效調價）', () => {
        const burn = getAccountMonthlyBurn(
            {
                subscriptions: [
                    // 月繳且已生效調價 -> 80
                    {
                        base_price: 60,
                        next_price: 80,
                        effective_date: '2026-06-01',
                        cycle: 'monthly',
                    },
                    // 年繳且未生效調價 -> 1200 / 12 = 100
                    {
                        base_price: 1200,
                        next_price: 2400,
                        effective_date: '2026-07-01',
                        cycle: 'yearly',
                    },
                ],
            },
            now
        );
        expect(burn).toBe(180);
    });
});

describe('getAccountRunwayMonths', () => {
    const now = new Date('2026-06-15T12:00:00.000Z');

    it('無訂閱或月均消耗為 0 時回傳 null', () => {
        expect(getAccountRunwayMonths({ balance: 500, subscriptions: [] }, now)).toBeNull();
        expect(
            getAccountRunwayMonths(
                { balance: 500, subscriptions: [{ base_price: 0, cycle: 'monthly' }] },
                now
            )
        ).toBeNull();
    });

    it('依多訂閱加總月均消耗計算可用月數', () => {
        const runway = getAccountRunwayMonths(
            {
                balance: 450,
                subscriptions: [
                    { base_price: 50, cycle: 'monthly' },
                    { base_price: 1200, cycle: 'yearly' }, // 100/月
                ],
            },
            now
        );
        expect(runway).toBeCloseTo(3, 5);
    });

    it('負餘額時正確回傳負數可用月數', () => {
        const runway = getAccountRunwayMonths(
            {
                balance: -150,
                subscriptions: [{ base_price: 50, cycle: 'monthly' }],
            },
            now
        );
        expect(runway).toBe(-3);
    });
});
