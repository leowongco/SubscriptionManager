import useSWR from 'swr';
import { CheckCircle2, ArrowRight } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription } from '@appica/ui-react/card';
import { Badge } from '@appica/ui-react/badge';
import { Skeleton } from '@appica/ui-react/skeleton';
import { api, type BalanceTrendPoint } from '@/lib/api';
import { EXCHANGE_RATES, formatCurrency } from '@/lib/currency';
import {
    getAccountMonthlyBurn,
    getAccountRunwayMonths,
    getSubscriptionMonthlyBurn,
} from '@/lib/pricing';
import { QuickActions } from '@/components/dashboard/QuickActions';
import { WarningCard } from '@/components/dashboard/WarningCard';
import { BalanceTrendChart } from '@/components/dashboard/BalanceTrendChart';
import type {
    AccountWarningItem,
    DashboardAccount,
    UpcomingPriceIncreaseItem,
} from '@/types/dashboard';

function formatHKDNumber(value: number): string {
    return value.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

function formatDate(dateStr: string): string {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toISOString().slice(0, 10);
}

export default function Dashboard() {
    const { data: accounts, isLoading: accountsLoading } = useSWR<DashboardAccount[]>(
        'accounts',
        api.getAccounts
    );
    const { data: trendData, isLoading: trendLoading } = useSWR<BalanceTrendPoint[]>(
        'balance-trend',
        () => api.getBalanceTrend(6)
    );

    const now = new Date();
    const accountList = accounts ?? [];

    // 折合港幣總可用餘額
    const totalBalanceHKD = accountList.reduce((sum, acc) => {
        const rate = EXCHANGE_RATES[acc.currency || 'HKD'] || 1;
        return sum + (Number(acc.balance) || 0) * rate;
    }, 0);

    // 預估每月總支出（納入已生效的 next_price）
    const totalSubscriptionCount = accountList.reduce(
        (count, acc) => count + (acc.subscriptions?.length ?? 0),
        0
    );
    const monthlyExpenseHKD = accountList.reduce((sum, acc) => {
        const subs = acc.subscriptions ?? [];
        const accBurnHKD = subs.reduce((subSum, sub) => {
            const subCurrency = sub.currency || acc.currency || 'HKD';
            const rate = EXCHANGE_RATES[subCurrency] || 1;
            const monthlyBurn = getSubscriptionMonthlyBurn(sub, now);
            return subSum + monthlyBurn * rate;
        }, 0);
        return sum + accBurnHKD;
    }, 0);

    // 低水位預警帳號（Runway < 2 個月）
    const lowBalanceItems: AccountWarningItem[] = accountList
        .map((acc): AccountWarningItem | null => {
            const monthsLeft = getAccountRunwayMonths(acc, now);
            if (monthsLeft === null || monthsLeft >= 2) return null;
            const monthlyBurn = getAccountMonthlyBurn(acc, now);
            return {
                account: acc,
                monthlyBurn,
                monthsLeft,
                severity: monthsLeft < 1 ? 'critical' : 'warning',
            };
        })
        .filter((item): item is AccountWarningItem => item !== null)
        .sort((a, b) => a.monthsLeft - b.monthsLeft);

    // 即將生效調價（effective_date > now 且設有 next_price）
    const upcomingPriceIncreases: UpcomingPriceIncreaseItem[] = accountList
        .flatMap((acc) =>
            (acc.subscriptions ?? [])
                .filter(
                    (sub) =>
                        sub.next_price != null &&
                        sub.effective_date &&
                        new Date(sub.effective_date) > now
                )
                .map((sub) => ({
                    id: sub.id,
                    service_name: sub.service_name,
                    account_id: acc.id,
                    apple_id: acc.apple_id,
                    currency: sub.currency || acc.currency || 'HKD',
                    base_price: Number(sub.base_price) || 0,
                    next_price: Number(sub.next_price) || 0,
                    effective_date: sub.effective_date as string,
                    cycle: sub.cycle,
                }))
        )
        .sort(
            (a, b) =>
                new Date(a.effective_date).getTime() - new Date(b.effective_date).getTime()
        );

    return (
        <div className="space-y-6 pb-8">
            <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground-intense">資金與扣款總覽</h1>
                    <p className="mt-1 text-sm text-foreground-muted">跨區儲值帳號即時餘額、月均消耗推算與調價預警</p>
                </div>
                <QuickActions accounts={accountList} />
            </header>

            <section aria-label="關鍵帳務指標" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                    <div className="space-y-1.5 p-4">
                        <p className="text-xs font-medium text-foreground-muted">折合總可用餘額</p>
                        {accountsLoading ? (
                            <Skeleton className="h-8 w-36 rounded-sm" />
                        ) : (
                            <p className="flex items-baseline gap-1.5">
                                <span className="text-sm font-medium text-foreground-muted">HK$</span>
                                <span className="font-mono text-2xl font-semibold tabular-nums text-foreground-intense">
                                    {formatHKDNumber(totalBalanceHKD)}
                                </span>
                            </p>
                        )}
                        <p className="text-xs text-foreground-muted">
                            共 <span className="font-mono tabular-nums">{accountList.length}</span> 個儲值帳號
                        </p>
                    </div>
                </Card>

                <Card>
                    <div className="space-y-1.5 p-4">
                        <p className="text-xs font-medium text-foreground-muted">預估每月總支出</p>
                        {accountsLoading ? (
                            <Skeleton className="h-8 w-36 rounded-sm" />
                        ) : (
                            <p className="flex items-baseline gap-1.5">
                                <span className="text-sm font-medium text-foreground-muted">≈ HK$</span>
                                <span className="font-mono text-2xl font-semibold tabular-nums text-foreground-intense">
                                    {formatHKDNumber(monthlyExpenseHKD)}
                                </span>
                            </p>
                        )}
                        <p className="text-xs text-foreground-muted">
                            合計 <span className="font-mono tabular-nums">{totalSubscriptionCount}</span> 筆有效訂閱推算
                        </p>
                    </div>
                </Card>

                <Card>
                    <div className="space-y-1.5 p-4">
                        <p className="text-xs font-medium text-foreground-muted">
                            低水位預警帳號
                        </p>
                        {accountsLoading ? (
                            <Skeleton className="h-8 w-20 rounded-sm" />
                        ) : (
                            <div className="flex items-center gap-2">
                                <span className="font-mono text-2xl font-semibold tabular-nums text-foreground-intense">
                                    {lowBalanceItems.length}
                                </span>
                                <span
                                    aria-hidden="true"
                                    className={`size-1.5 rounded-full ${
                                        lowBalanceItems.length > 0 ? 'bg-error' : 'bg-success'
                                    }`}
                                />
                            </div>
                        )}
                        <p className="text-xs text-foreground-muted">
                            {lowBalanceItems.length > 0
                                ? 'Runway 小於 2 個月需補值'
                                : '所有帳號水位正常'}
                        </p>
                    </div>
                </Card>

                <Card>
                    <div className="space-y-1.5 p-4">
                        <p className="text-xs font-medium text-foreground-muted">
                            即將生效調價
                        </p>
                        {accountsLoading ? (
                            <Skeleton className="h-8 w-20 rounded-sm" />
                        ) : (
                            <p className="font-mono text-2xl font-semibold tabular-nums text-foreground-intense">
                                {upcomingPriceIncreases.length}
                            </p>
                        )}
                        <p className="text-xs text-foreground-muted">
                            未來預計變更費率之訂閱
                        </p>
                    </div>
                </Card>
            </section>

            {/* 主視覺區（非對稱 8/4 佈局） */}
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="lg:col-span-8">
                    <BalanceTrendChart data={trendData} loading={trendLoading} />
                </div>

                <div className="flex flex-col gap-6 lg:col-span-4">
                    {/* 低水位預警清單 */}
                    <Card>
                        <CardHeader className="pb-3">
                            <div className="flex items-center justify-between gap-2">
                                <CardTitle render={<h2 />} className="text-base font-semibold">
                                    低水位預警清單
                                </CardTitle>
                                <Badge
                                    variant={lowBalanceItems.length > 0 ? 'error' : 'success'}
                                    size="sm"
                                >
                                    <span className="font-mono tabular-nums">
                                        {lowBalanceItems.length}
                                    </span>
                                </Badge>
                            </div>
                            <CardDescription>
                                剩餘可用月數小於 2 個月之儲值帳號
                            </CardDescription>
                        </CardHeader>

                        <div className="space-y-3 px-4 pb-4">
                            {accountsLoading ? (
                                <Skeleton className="h-24 w-full rounded-md" />
                            ) : lowBalanceItems.length === 0 ? (
                                <div className="flex items-center gap-2 rounded-lg border border-border-muted bg-background-subtle px-3.5 py-4 text-sm text-foreground-muted">
                                    <CheckCircle2
                                        size={16}
                                        strokeWidth={1.5}
                                        className="shrink-0 text-success-emphasis"
                                    />
                                    <span>所有帳號餘額水位充足</span>
                                </div>
                            ) : (
                                lowBalanceItems.map((item) => (
                                    <WarningCard key={item.account.id} item={item} />
                                ))
                            )}
                        </div>
                    </Card>

                    {/* 即將生效調價清單 */}
                    <Card>
                        <CardHeader className="pb-3">
                            <div className="flex items-center justify-between gap-2">
                                <CardTitle render={<h2 />} className="text-base font-semibold">
                                    即將生效調價
                                </CardTitle>
                                <Badge
                                    variant={upcomingPriceIncreases.length > 0 ? 'warning' : 'outline'}
                                    size="sm"
                                >
                                    <span className="font-mono tabular-nums">
                                        {upcomingPriceIncreases.length}
                                    </span>
                                </Badge>
                            </div>
                            <CardDescription>
                                依各訂閱獨立設定之未來費率排程
                            </CardDescription>
                        </CardHeader>

                        <div className="space-y-2.5 px-4 pb-4">
                            {accountsLoading ? (
                                <Skeleton className="h-24 w-full rounded-md" />
                            ) : upcomingPriceIncreases.length === 0 ? (
                                <div className="flex items-center gap-2 rounded-lg border border-border-muted bg-background-subtle px-3.5 py-4 text-sm text-foreground-muted">
                                    <CheckCircle2
                                        size={16}
                                        strokeWidth={1.5}
                                        className="shrink-0 text-success-emphasis"
                                    />
                                    <span>目前無即將生效的調價排程</span>
                                </div>
                            ) : (
                                upcomingPriceIncreases.map((item) => (
                                    <div
                                        key={item.id}
                                        className="rounded-lg border border-border bg-background-subtle p-3"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-medium text-foreground-intense">
                                                    {item.service_name}
                                                </p>
                                                <p className="mt-0.5 truncate font-mono text-xs tabular-nums text-foreground-muted">
                                                    {item.apple_id}
                                                </p>
                                            </div>
                                            <Badge variant="warning" size="sm">
                                                <span className="font-mono tabular-nums">
                                                    {formatDate(item.effective_date)}
                                                </span>
                                            </Badge>
                                        </div>

                                        <div className="mt-2.5 flex items-center justify-between border-t border-border-muted pt-2 text-xs">
                                            <span className="font-mono tabular-nums text-foreground-muted line-through">
                                                {formatCurrency(item.base_price, item.currency)}
                                            </span>
                                            <div className="flex items-center gap-1.5 font-mono font-semibold tabular-nums text-warning-emphasis">
                                                <ArrowRight size={14} strokeWidth={1.5} />
                                                <span>
                                                    {formatCurrency(item.next_price, item.currency)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </Card>
                </div>
            </section>
        </div>
    );
}
