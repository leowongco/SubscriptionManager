import { describe, it, expect } from 'vitest';
import { generateAccountsCsvReport } from './report';

describe('generateAccountsCsvReport', () => {
    const now = new Date('2026-06-15T12:00:00.000Z');

    it('報表開頭包含 UTF-8 BOM 且標題列正確', () => {
        const csv = generateAccountsCsvReport([], now);
        expect(csv.startsWith('\uFEFF')).toBe(true);

        const headerLine = csv.slice(1).split('\r\n')[0];
        expect(headerLine).toBe(
            '帳號名稱,帳號類型,地區貨幣,當前餘額,折合港幣(HKD),訂閱數量,預估月均消耗,預估可用月數(Runway),訂閱服務明細'
        );
    });

    it('含有逗號、雙引號與換行的帳號或服務名稱能正確 CSV 轉義', () => {
        const csv = generateAccountsCsvReport(
            [
                {
                    id: 'acc-escape',
                    apple_id: 'vip, "family"\n@icloud.com',
                    account_type: 'apple',
                    balance: 300,
                    currency: 'HKD',
                    subscriptions: [
                        {
                            id: 'sub-1',
                            service_name: 'YouTube "Premium", Family\r\nPlan',
                            base_price: 100,
                            currency: 'HKD',
                            cycle: 'monthly',
                        },
                    ],
                },
            ],
            now
        );

        const bodyWithoutBom = csv.slice(1);
        // 帳號欄位含逗號、雙引號與換行應以雙引號包覆，且內部雙引號重複為兩個
        expect(bodyWithoutBom).toContain('"vip, ""family""\n@icloud.com"');
        // 服務明細含逗號、雙引號與換行應以雙引號包覆並轉義內部雙引號
        expect(bodyWithoutBom).toContain('"YouTube ""Premium"", Family\r\nPlan (100.00 HKD/月繳)"');
    });

    it('已生效調價會反映於預估月均消耗與 Runway，未生效調價則維持原價', () => {
        const csv = generateAccountsCsvReport(
            [
                {
                    id: 'acc-pricing',
                    apple_id: 'pricing@gmail.com',
                    account_type: 'google',
                    balance: 200,
                    currency: 'USD',
                    subscriptions: [
                        {
                            id: 'sub-effective',
                            service_name: 'Google One',
                            base_price: 20,
                            next_price: 40,
                            effective_date: '2026-06-01',
                            currency: 'USD',
                            cycle: 'monthly',
                        },
                        {
                            id: 'sub-future',
                            service_name: 'YouTube',
                            base_price: 120,
                            next_price: 240,
                            effective_date: '2026-07-01',
                            currency: 'USD',
                            cycle: 'yearly', // 120 / 12 = 10
                        },
                    ],
                },
                {
                    id: 'acc-empty',
                    apple_id: 'idle@icloud.com',
                    account_type: 'other',
                    balance: 50,
                    currency: 'HKD',
                    subscriptions: [],
                },
            ],
            now
        );

        const lines = csv.slice(1).split('\r\n');
        expect(lines).toHaveLength(3);

        // USD 200 * 7.82 = 1564.00 HKD；月均消耗 = 40 + 10 = 50.00；Runway = 200 / 50 = 4.0
        expect(lines[1]).toBe(
            'pricing@gmail.com,Google 帳號,USD,200.00,1564.00,2,50.00,4.0,Google One (40.00 USD/月繳) ; YouTube (120.00 USD/年繳)'
        );

        // 無訂閱帳號應顯示 0.00 消耗與「無消耗 / 無訂閱」
        expect(lines[2]).toBe('idle@icloud.com,其他,HKD,50.00,50.00,0,0.00,無消耗,無訂閱');
    });
});
