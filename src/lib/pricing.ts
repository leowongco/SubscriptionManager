/**
 * 訂閱定價與帳號消耗計算工具
 * 統一計算每筆訂閱的當前有效價格（考慮獨立調價生效日）、月均消耗與帳號可用月數（Runway）。
 */

export interface PricingSubscription {
    base_price?: number | null;
    next_price?: number | null;
    effective_date?: string | null;
    cycle?: string | null;
}

export interface PricingAccount {
    balance: number;
    subscriptions?: PricingSubscription[];
}

/**
 * 取得訂閱於指定時間點的當前有效價格
 * 若訂閱設有 next_price 且 effective_date 已於 now 或之前生效，則採用 next_price，否則採用 base_price。
 */
export function getEffectiveSubscriptionPrice(
    sub: PricingSubscription,
    now: Date = new Date()
): number {
    if (
        sub.next_price != null &&
        sub.effective_date &&
        new Date(sub.effective_date) <= now
    ) {
        return Number(sub.next_price) || 0;
    }
    return Number(sub.base_price ?? 0) || 0;
}

/**
 * 取得訂閱折算後的月均消耗金額（原幣別）
 * 年繳訂閱（cycle === 'yearly'）除以 12 換算為月均消耗。
 */
export function getSubscriptionMonthlyBurn(
    sub: PricingSubscription,
    now: Date = new Date()
): number {
    const effectivePrice = getEffectiveSubscriptionPrice(sub, now);
    if (sub.cycle === 'yearly') {
        return effectivePrice / 12;
    }
    return effectivePrice;
}

/**
 * 計算帳號旗下所有訂閱的月均總消耗（帳號原幣別）
 */
export function getAccountMonthlyBurn(
    account: Pick<PricingAccount, 'subscriptions'>,
    now: Date = new Date()
): number {
    if (!account.subscriptions || account.subscriptions.length === 0) {
        return 0;
    }
    return account.subscriptions.reduce(
        (sum, sub) => sum + getSubscriptionMonthlyBurn(sub, now),
        0
    );
}

/**
 * 計算帳號預估可用月數（Runway）
 * 若帳號無訂閱或月均消耗 <= 0，回傳 null 表示無固定月消耗。
 */
export function getAccountRunwayMonths(
    account: PricingAccount,
    now: Date = new Date()
): number | null {
    const monthlyBurn = getAccountMonthlyBurn(account, now);
    if (monthlyBurn <= 0) {
        return null;
    }
    return account.balance / monthlyBurn;
}
