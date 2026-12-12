import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Badge } from '@appica/ui-react/badge';
import { buttonVariants } from '@appica/ui-react/button';
import { formatCurrency } from '@/lib/currency';
import type { AccountWarningItem } from '@/types/dashboard';

interface WarningCardProps {
    item: AccountWarningItem;
}

export function WarningCard({ item }: WarningCardProps) {
    const { account, monthlyBurn, monthsLeft, severity } = item;
    const currency = account.currency || 'HKD';
    const isCritical = severity === 'critical';

    return (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-background-subtle p-3.5 transition-colors hover:border-border-strong">
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground-intense">
                        {account.apple_id || account.id}
                    </p>
                    <p className="mt-0.5 text-xs text-foreground-muted">
                        訂閱服務{' '}
                        <span className="font-mono tabular-nums">
                            {account.subscriptions?.length ?? 0}
                        </span>{' '}
                        項
                    </p>
                </div>
                <Badge variant={isCritical ? 'error' : 'warning'} size="sm">
                    <span className="font-mono tabular-nums">
                        {monthsLeft < 0 ? '已透支' : `${monthsLeft.toFixed(1)} 個月`}
                    </span>
                </Badge>
            </div>

            <div className="grid grid-cols-1 gap-2 border-t border-border-muted pt-2.5 text-xs sm:grid-cols-2">
                <div>
                    <span className="text-foreground-muted">當前餘額</span>
                    <p
                        className={`mt-0.5 font-mono font-medium tabular-nums ${
                            account.balance < 0 ? 'text-error-emphasis' : 'text-foreground-intense'
                        }`}
                    >
                        {formatCurrency(account.balance, currency)}
                    </p>
                </div>
                <div>
                    <span className="text-foreground-muted">月均消耗</span>
                    <p className="mt-0.5 font-mono font-medium tabular-nums text-foreground">
                        {formatCurrency(monthlyBurn, currency)}
                    </p>
                </div>
            </div>

            <div className="flex justify-end">
                <Link
                    to="/recharge"
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                    前往加值
                    <ArrowUpRight size={14} strokeWidth={1.5} data-icon="end" />
                </Link>
            </div>
        </div>
    );
}
