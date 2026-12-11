export const VALID_CURRENCIES = ['HKD', 'TRY', 'USD', 'TWD', 'ARS'];

// 匯率轉換基準（以 HKD 為 1，對齊前端 src/lib/currency.ts）
export const EXCHANGE_RATES: Record<string, number> = {
  HKD: 1,
  TRY: 0.23,
  USD: 7.82,
  TWD: 0.24,
  ARS: 0.0076,
};

/**
 * 將指定貨幣金額折合為港幣（HKD）；未列出的幣別預設匯率為 1。
 */
export function convertToHKD(amount: number, currency?: string | null): number {
  const rate = (currency && EXCHANGE_RATES[currency]) || 1;
  return amount * rate;
}
