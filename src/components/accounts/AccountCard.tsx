import { Pencil, Trash2 } from 'lucide-react';
import { Card } from '@appica/ui-react/card';
import { Badge } from '@appica/ui-react/badge';
import { Button } from '@appica/ui-react/button';
import { Meter, MeterLabel, MeterProgress, MeterValue } from '@appica/ui-react/meter';
import { Separator } from '@appica/ui-react/separator';
import { formatCurrency, getRegionLabel } from '@/lib/currency';
import { getAccountTypeMeta, type AccountType } from '@/lib/accountType';
import {
    getAccountMonthlyBurn,
    getAccountRunwayMonths,
    getEffectiveSubscriptionPrice,
} from '@/lib/pricing';

export interface AccountMember {
    id: string;
    name?: string;
    email?: string;
}

export interface AccountSubscription {
    id: string;
    service_name: string;
    account_id?: string;
    telegram_group_id?: string | null;
    service_account?: string | null;
    base_price: number;
    next_price?: number | null;
    effective_date?: string | null;
    currency: string;
    cycle: string;
    members?: AccountMember[];
}

export interface AccountItem {
    id: string;
    apple_id: string;
    account_type?: AccountType;
    balance: number;
    currency?: string;
    group_name?: string;
    subscriptions?: AccountSubscription[];
}

interface AccountCardProps {
    account: AccountItem;
    onAdjustBalance: (account: AccountItem) => void;
    onViewDetails: (account: AccountItem) => void;
    onEdit: (account: AccountItem) => void;
    onDelete: (account: AccountItem) => void;
}

export function AccountCard({
    account,
    onAdjustBalance,
    onViewDetails,
    onEdit,
    onDelete,
}: AccountCardProps) {
    const typeMeta = getAccountTypeMeta(account.account_type);
    const TypeIcon = typeMeta.icon;
    const currency = account.currency || 'HKD';
    const balance = Number(account.balance) || 0;
    const now = new Date();
    const monthlyBurn = getAccountMonthlyBurn(account, now);
    const runway = getAccountRunwayMonths(account, now);

    const subs = account.subscriptions ?? [];
    const displaySubscriptions = subs.slice(0, 3);
    const remainingCount = subs.length - displaySubscriptions.length;

    const balanceToneClass =
        balance < 0
            ? 'text-error-emphasis'
            : runway !== null && runway < 2
              ? 'text-warning-emphasis'
              : 'text-foreground-intense';

    return (
        <Card className="h-full">
            <div className="flex h-full flex-col justify-between gap-4 p-4">
                <div className="space-y-4">
                    {/* 頂部識別與地區幣別 */}
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 text-xs text-foreground-muted">
                                <TypeIcon size={14} className="shrink-0" />
                                <span>{typeMeta.label}</span>
                            </div>
                            <h3 className="truncate font-mono text-base font-semibold text-foreground-intense">
                                {account.apple_id || '未設定帳號'}
                            </h3>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                            <Badge variant="outline" size="sm">
                                <span className="font-mono tabular-nums">{currency}</span>
                            </Badge>
                        </div>
                    </div>

                    {/* 當前餘額與月消耗 */}
                    <div className="rounded-lg border border-border-muted bg-background-subtle p-3">
                        <div className="flex items-baseline justify-between gap-2">
                            <span className="text-xs text-foreground-muted">
                                當前餘額（{getRegionLabel(currency)}）
                            </span>
                            <span className={`font-mono text-xl font-semibold tabular-nums ${balanceToneClass}`}>
                                {formatCurrency(balance, currency)}
                            </span>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-xs">
                            <span className="text-foreground-muted">預估月消耗</span>
                            <span className="font-mono font-medium tabular-nums text-foreground">
                                {formatCurrency(monthlyBurn, currency)}
                            </span>
                        </div>
                    </div>

                    {/* Runway 安全水位 Meter */}
                    {runway !== null ? (
                        <Meter
                            value={Math.min(Math.max(runway, 0), 6)}
                            min={0}
                            max={6}
                            low={2}
                            high={4}
                            optimum={6}
                            aria-valuetext={runway < 0 ? '已透支' : `${runway.toFixed(1)} 個月`}
                        >
                            <MeterLabel className="text-xs font-normal text-foreground-muted">
                                資金安全水位（6 個月基準）
                            </MeterLabel>
                            <MeterValue className="font-mono text-xs font-medium tabular-nums">
                                {() => (runway < 0 ? '已透支' : `${runway.toFixed(1)} 個月`)}
                            </MeterValue>
                            <MeterProgress />
                        </Meter>
                    ) : (
                        <p className="text-xs text-foreground-muted">尚無固定月消耗訂閱</p>
                    )}

                    {/* 訂閱服務清單摘要 */}
                    {displaySubscriptions.length > 0 && (
                        <div className="space-y-1.5">
                            <Separator />
                            <p className="pt-1 text-xs font-medium text-foreground-muted">
                                關聯訂閱（<span className="font-mono tabular-nums">{subs.length}</span>）
                            </p>
                            <ul className="space-y-1">
                                {displaySubscriptions.map((sub) => {
                                    const effectivePrice = getEffectiveSubscriptionPrice(sub, now);
                                    return (
                                        <li
                                            key={sub.id}
                                            className="flex items-center justify-between gap-2 text-xs"
                                        >
                                            <span className="truncate text-foreground">
                                                {sub.service_name}
                                            </span>
                                            <span className="shrink-0 font-mono tabular-nums text-foreground-muted">
                                                {formatCurrency(effectivePrice, sub.currency || currency)}/
                                                {sub.cycle === 'yearly' ? '年' : '月'}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                            {remainingCount > 0 && (
                                <p className="text-xs text-foreground-subtle">
                                    另有 <span className="font-mono tabular-nums">{remainingCount}</span> 項訂閱
                                </p>
                            )}
                        </div>
                    )}
                </div>

                {/* 操作列 */}
                <div className="flex flex-wrap items-center gap-1.5 border-t border-border-muted pt-3">
                    <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => onAdjustBalance(account)}
                    >
                        調整餘額
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onViewDetails(account)}
                    >
                        查看詳情
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onEdit(account)}
                        aria-label="編輯帳號"
                    >
                        <Pencil size={16} strokeWidth={1.5} />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => onDelete(account)}
                        aria-label="刪除帳號"
                    >
                        <Trash2 size={16} strokeWidth={1.5} className="text-error-emphasis" />
                    </Button>
                </div>
            </div>
        </Card>
    );
}
