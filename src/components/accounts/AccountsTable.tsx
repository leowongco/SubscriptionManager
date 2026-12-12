import { Pencil, Trash2 } from 'lucide-react';
import { Badge } from '@appica/ui-react/badge';
import { Button } from '@appica/ui-react/button';
import { Meter, MeterProgress } from '@appica/ui-react/meter';
import {
    Table,
    TableHeader,
    TableBody,
    TableRow,
    TableHead,
    TableCell,
} from '@appica/ui-react/table';
import { formatCurrency } from '@/lib/currency';
import { getAccountTypeMeta } from '@/lib/accountType';
import { getAccountMonthlyBurn, getAccountRunwayMonths } from '@/lib/pricing';
import type { AccountItem } from '@/components/accounts/AccountCard';

interface AccountsTableProps {
    accounts: AccountItem[];
    onAdjustBalance: (account: AccountItem) => void;
    onViewDetails: (account: AccountItem) => void;
    onEdit: (account: AccountItem) => void;
    onDelete: (account: AccountItem) => void;
}

export function AccountsTable({
    accounts,
    onAdjustBalance,
    onViewDetails,
    onEdit,
    onDelete,
}: AccountsTableProps) {
    return (
        <div className="overflow-x-auto">
            <Table size="md" hoverableRows>
                <TableHeader>
                    <TableRow>
                        <TableHead>帳號識別</TableHead>
                        <TableHead>地區幣別</TableHead>
                        <TableHead className="text-end">訂閱數</TableHead>
                        <TableHead className="text-end">當前餘額</TableHead>
                        <TableHead className="text-end">預估月消耗</TableHead>
                        <TableHead>Runway 水位</TableHead>
                        <TableHead className="text-end">操作</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {accounts.map((acc) => {
                        const meta = getAccountTypeMeta(acc.account_type);
                        const IconComp = meta.icon;
                        const cur = acc.currency || 'HKD';
                        const bal = Number(acc.balance) || 0;
                        const burn = getAccountMonthlyBurn(acc);
                        const runway = getAccountRunwayMonths(acc);
                        const balTone =
                            bal < 0
                                ? 'text-error-emphasis'
                                : runway !== null && runway < 2
                                  ? 'text-warning-emphasis'
                                  : 'text-foreground-intense';

                        return (
                            <TableRow key={acc.id}>
                                <TableCell>
                                    <div className="flex items-center gap-2.5">
                                        <IconComp
                                            size={15}
                                            className="shrink-0 text-foreground-muted"
                                        />
                                        <div className="min-w-0">
                                            <p className="truncate font-mono text-sm font-medium text-foreground-intense">
                                                {acc.apple_id}
                                            </p>
                                            <p className="text-xs text-foreground-muted">{meta.label}</p>
                                        </div>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <Badge variant="outline" size="sm">
                                        <span className="font-mono tabular-nums">{cur}</span>
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-end font-mono tabular-nums">
                                    {acc.subscriptions?.length ?? 0}
                                </TableCell>
                                <TableCell
                                    className={`text-end font-mono font-semibold tabular-nums ${balTone}`}
                                >
                                    {formatCurrency(bal, cur)}
                                </TableCell>
                                <TableCell className="text-end font-mono tabular-nums text-foreground-muted">
                                    {formatCurrency(burn, cur)}
                                </TableCell>
                                <TableCell className="min-w-36">
                                    {runway !== null ? (
                                        <div className="space-y-1">
                                            <div className="flex justify-end font-mono text-xs tabular-nums text-foreground-muted">
                                                {runway < 0 ? '已透支' : `${runway.toFixed(1)} 個月`}
                                            </div>
                                            <Meter
                                                value={Math.min(Math.max(runway, 0), 6)}
                                                min={0}
                                                max={6}
                                                low={2}
                                                high={4}
                                                optimum={6}
                                                aria-label={`${acc.apple_id} 水位`}
                                                aria-valuetext={
                                                    runway < 0
                                                        ? '已透支'
                                                        : `${runway.toFixed(1)} 個月`
                                                }
                                            >
                                                <MeterProgress />
                                            </Meter>
                                        </div>
                                    ) : (
                                        <span className="text-xs text-foreground-subtle">
                                            無固定消耗
                                        </span>
                                    )}
                                </TableCell>
                                <TableCell className="whitespace-nowrap">
                                    <div className="flex shrink-0 items-center justify-end gap-1 whitespace-nowrap">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => onAdjustBalance(acc)}
                                        >
                                            調整餘額
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => onViewDetails(acc)}
                                        >
                                            查看詳情
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label="編輯帳號"
                                            onClick={() => onEdit(acc)}
                                        >
                                            <Pencil size={15} strokeWidth={1.5} />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label="刪除帳號"
                                            onClick={() => onDelete(acc)}
                                        >
                                            <Trash2
                                                size={15}
                                                strokeWidth={1.5}
                                                className="text-error-emphasis"
                                            />
                                        </Button>
                                    </div>
                                </TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </div>
    );
}
