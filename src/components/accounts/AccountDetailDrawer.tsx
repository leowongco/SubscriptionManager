import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useSWR from 'swr';
import { CalendarClock, Trash2, Users } from 'lucide-react';
import {
    AlertDialog,
    AlertDialogClose,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@appica/ui-react/alert-dialog';
import {
    Drawer,
    DrawerContent,
    DrawerHeader,
    DrawerTitle,
    DrawerDescription,
    DrawerBody,
    DrawerFooter,
    DrawerClose,
} from '@appica/ui-react/drawer';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@appica/ui-react/tabs';
import {
    Timeline,
    TimelineItem,
    TimelineIndicator,
    TimelineContent,
    TimelineTitle,
    TimelineDescription,
    TimelineTime,
} from '@appica/ui-react/timeline';
import { Badge } from '@appica/ui-react/badge';
import { Button } from '@appica/ui-react/button';
import { Meter, MeterLabel, MeterProgress, MeterValue } from '@appica/ui-react/meter';
import { Skeleton } from '@appica/ui-react/skeleton';
import { Spinner } from '@appica/ui-react/spinner';
import { api, type BalanceAdjustmentRecord, type HistoryRecord } from '@/lib/api';
import { formatCurrency, getRegionLabel } from '@/lib/currency';
import { getAccountTypeMeta } from '@/lib/accountType';
import {
    getAccountMonthlyBurn,
    getAccountRunwayMonths,
    getEffectiveSubscriptionPrice,
} from '@/lib/pricing';
import { notify } from '@/lib/toast';
import type { AccountItem, AccountSubscription } from '@/components/accounts/AccountCard';

interface AccountDetailDrawerProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    account: AccountItem | null;
    onAdjustBalance?: (account: AccountItem) => void;
    onSubscriptionDeleted?: () => Promise<void> | void;
}

interface TimelineLedgerEvent {
    id: string;
    kind: 'recharge' | 'deduction' | 'adjustment';
    amount: number;
    created_at: string;
    title: string;
    description?: string;
    operator?: string;
    balanceTransition?: string;
}

function formatDateTime(value: string): string {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function buildTimelineEvents(
    historyList: HistoryRecord[],
    adjustments: BalanceAdjustmentRecord[],
    currency: string
): TimelineLedgerEvent[] {
    const unmatchedAdj = [...adjustments];

    const events: TimelineLedgerEvent[] = historyList.map((rec) => {
        let matchedAdj: BalanceAdjustmentRecord | undefined;
        if (rec.type === 'adjustment') {
            const recTime = new Date(rec.created_at).getTime();
            const idx = unmatchedAdj.findIndex((adj) => {
                const adjTime = new Date(adj.created_at).getTime();
                return (
                    Math.abs(adjTime - recTime) <= 10_000 &&
                    Math.abs(adj.adjustment_amount - rec.amount) < 0.005
                );
            });
            if (idx !== -1) matchedAdj = unmatchedAdj.splice(idx, 1)[0];
        }

        const kindLabel =
            rec.type === 'recharge' ? '禮品卡加值' : rec.type === 'deduction' ? '自動扣款' : '手動調帳';
        const signedAmount = `${rec.amount >= 0 ? '+' : ''}${formatCurrency(rec.amount, currency)}`;

        return {
            id: `hist-${rec.id}`,
            kind: rec.type,
            amount: rec.amount,
            created_at: rec.created_at,
            title: `${kindLabel} ${signedAmount}`,
            description: matchedAdj?.reason || rec.memo || undefined,
            operator: matchedAdj?.operator,
            balanceTransition: matchedAdj
                ? `${formatCurrency(matchedAdj.old_balance, currency)} → ${formatCurrency(matchedAdj.new_balance, currency)}`
                : undefined,
        };
    });

    for (const adj of unmatchedAdj) {
        const signed = `${adj.adjustment_amount >= 0 ? '+' : ''}${formatCurrency(adj.adjustment_amount, currency)}`;
        events.push({
            id: `adj-${adj.id}`,
            kind: 'adjustment',
            amount: adj.adjustment_amount,
            created_at: adj.created_at,
            title: `手動調帳 ${signed}`,
            description: adj.reason,
            operator: adj.operator,
            balanceTransition: `${formatCurrency(adj.old_balance, currency)} → ${formatCurrency(adj.new_balance, currency)}`,
        });
    }

    return events.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function AccountDetailDrawer({
    open,
    onOpenChange,
    account,
    onAdjustBalance,
    onSubscriptionDeleted,
}: AccountDetailDrawerProps) {
    const navigate = useNavigate();
    const [deleteSubTarget, setDeleteSubTarget] = useState<AccountSubscription | null>(null);
    const [deletingSub, setDeletingSub] = useState(false);

    const currency = account?.currency || 'HKD';
    const swrKey = open && account ? ['account-detail-ledger', account.id, currency] : null;

    const { data: events = [], isLoading: loadingHistory } = useSWR(
        swrKey,
        async ([, accountId, cur]) => {
            const [historyRes, adjustmentsRes] = await Promise.all([
                api.getHistory({ account_id: accountId, limit: 50 }),
                api.getBalanceAdjustments(accountId),
            ]);
            return buildTimelineEvents(historyRes ?? [], adjustmentsRes?.data ?? [], cur);
        }
    );

    const now = new Date();
    const typeMeta = getAccountTypeMeta(account?.account_type);
    const monthlyBurn = account ? getAccountMonthlyBurn(account, now) : 0;
    const runway = account ? getAccountRunwayMonths(account, now) : null;
    const subs = account?.subscriptions ?? [];
    const targetMemberCount = deleteSubTarget?.members?.length ?? 0;

    const handleConfirmDeleteSub = async () => {
        if (!deleteSubTarget || deletingSub || targetMemberCount > 0) return;
        setDeletingSub(true);
        try {
            await api.removeSubscription(deleteSubTarget.id);
            notify.success('訂閱已刪除', deleteSubTarget.service_name);
            setDeleteSubTarget(null);
            await onSubscriptionDeleted?.();
        } finally {
            setDeletingSub(false);
        }
    };

    return (
        <>
            <Drawer side="right" open={open} onOpenChange={onOpenChange}>
                <DrawerContent frame={false} className="w-full max-w-lg" closeLabel="關閉詳情抽屜">
                    <DrawerHeader className="border-b border-border pb-4">
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="soft" size="sm">{typeMeta.label}</Badge>
                            <Badge variant="outline" size="sm">
                                <span className="font-mono tabular-nums">{currency}</span>
                            </Badge>
                        </div>
                        <DrawerTitle className="mt-1 truncate font-mono text-xl font-semibold">
                            {account?.apple_id || '未設定帳號'}
                        </DrawerTitle>
                        <DrawerDescription>
                            {getRegionLabel(currency)}儲值帳號 · 關聯訂閱與收支時間軸
                        </DrawerDescription>
                    </DrawerHeader>

                    <DrawerBody className="flex-1 space-y-5 overflow-y-auto py-5">
                        {account && (
                            <>
                                <div className="space-y-3 rounded-lg border border-border bg-background-subtle p-4">
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        <div>
                                            <p className="text-xs text-foreground-muted">當前餘額</p>
                                            <p className={`mt-0.5 font-mono text-xl font-semibold tabular-nums ${account.balance < 0 ? 'text-error-emphasis' : 'text-foreground-intense'}`}>
                                                {formatCurrency(account.balance, currency)}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-xs text-foreground-muted">預估月均消耗</p>
                                            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-foreground">
                                                {formatCurrency(monthlyBurn, currency)}
                                            </p>
                                        </div>
                                    </div>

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
                                        <p className="text-xs text-foreground-muted">此帳號尚無固定月消耗訂閱</p>
                                    )}
                                </div>

                                <Tabs defaultValue="subscriptions" variant="line" className="gap-4">
                                    <TabsList className="w-full justify-start overflow-x-auto border-b border-border">
                                        <TabsTrigger value="subscriptions">
                                            關聯訂閱與成員（<span className="font-mono tabular-nums">{subs.length}</span>）
                                        </TabsTrigger>
                                        <TabsTrigger value="history">收支與調帳紀錄</TabsTrigger>
                                    </TabsList>

                                    <TabsContent value="subscriptions" className="space-y-3">
                                        {subs.length === 0 ? (
                                            <div className="rounded-lg border border-border-muted bg-background-subtle px-4 py-6 text-center text-sm text-foreground-muted">
                                                此帳號目前未綁定任何訂閱服務
                                            </div>
                                        ) : (
                                            subs.map((sub) => {
                                                const effectivePrice = getEffectiveSubscriptionPrice(sub, now);
                                                const hasUpcomingChange = sub.next_price != null && sub.effective_date && new Date(sub.effective_date) > now;
                                                const subCurrency = sub.currency || currency;
                                                const members = sub.members ?? [];

                                                return (
                                                    <div key={sub.id} className="space-y-2.5 rounded-lg border border-border bg-background-subtle p-3.5">
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div className="min-w-0 flex-1">
                                                                <p className="truncate text-sm font-medium text-foreground-intense">{sub.service_name}</p>
                                                                {sub.service_account && (
                                                                    <p className="mt-0.5 truncate font-mono text-xs text-foreground-muted">
                                                                        服務帳號：{sub.service_account}
                                                                    </p>
                                                                )}
                                                            </div>
                                                            <div className="flex shrink-0 items-start gap-2">
                                                                <div className="text-end">
                                                                    <p className="font-mono text-sm font-semibold tabular-nums text-foreground-intense">
                                                                        {formatCurrency(effectivePrice, subCurrency)}
                                                                    </p>
                                                                    <p className="text-xs text-foreground-muted">
                                                                        {sub.cycle === 'yearly' ? '年繳' : '月繳'}
                                                                    </p>
                                                                </div>
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon-sm"
                                                                    aria-label={`刪除訂閱 ${sub.service_name}`}
                                                                    className="text-foreground-muted hover:text-error-emphasis"
                                                                    onClick={() => setDeleteSubTarget(sub)}
                                                                >
                                                                    <Trash2 size={16} strokeWidth={1.5} />
                                                                </Button>
                                                            </div>
                                                        </div>

                                                        {hasUpcomingChange && (
                                                            <div className="flex items-center gap-1.5 rounded-md border border-warning-soft bg-warning-subtle px-2.5 py-1.5 text-xs text-foreground">
                                                                <CalendarClock size={16} strokeWidth={1.5} className="shrink-0 text-warning-emphasis" />
                                                                <span>
                                                                    將於 <span className="font-mono tabular-nums">{String(sub.effective_date).slice(0, 10)}</span> 調整為{' '}
                                                                    <span className="font-mono font-medium tabular-nums">{formatCurrency(Number(sub.next_price), subCurrency)}</span>
                                                                </span>
                                                            </div>
                                                        )}

                                                        <div className="border-t border-border-muted pt-2">
                                                            <div className="mb-1.5 flex items-center gap-1.5 text-xs text-foreground-muted">
                                                                <Users size={14} strokeWidth={1.5} />
                                                                <span>分攤成員（<span className="font-mono tabular-nums">{members.length}</span>）</span>
                                                            </div>
                                                            {members.length === 0 ? (
                                                                <p className="text-xs text-foreground-subtle">尚未指派分攤成員</p>
                                                            ) : (
                                                                <div className="flex flex-wrap gap-1.5">
                                                                    {members.map((m) => (
                                                                        <Badge key={m.id} variant="outline" size="xs">
                                                                            {m.name || m.email || m.id}
                                                                        </Badge>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </TabsContent>

                                    <TabsContent value="history">
                                        {loadingHistory ? (
                                            <div className="space-y-3">
                                                <Skeleton className="h-14 w-full rounded-md" />
                                                <Skeleton className="h-14 w-full rounded-md" />
                                                <Skeleton className="h-14 w-full rounded-md" />
                                            </div>
                                        ) : events.length === 0 ? (
                                            <div className="rounded-lg border border-border-muted bg-background-subtle px-4 py-6 text-center text-sm text-foreground-muted">
                                                尚無收支與調帳紀錄
                                            </div>
                                        ) : (
                                            <Timeline size="sm">
                                                {events.map((ev) => {
                                                    const variant =
                                                        ev.kind === 'recharge' ? 'success' : ev.kind === 'deduction' ? 'warning' : ev.amount >= 0 ? 'success' : 'error';
                                                    return (
                                                        <TimelineItem key={ev.id}>
                                                            <TimelineIndicator variant={variant} />
                                                            <TimelineContent>
                                                                <TimelineTitle className="font-mono tabular-nums">{ev.title}</TimelineTitle>
                                                                {(ev.description || ev.operator || ev.balanceTransition) && (
                                                                    <TimelineDescription className="space-y-0.5 text-xs">
                                                                        {ev.description && <p>{ev.description}</p>}
                                                                        {ev.balanceTransition && (
                                                                            <p className="font-mono tabular-nums">餘額變化：{ev.balanceTransition}</p>
                                                                        )}
                                                                        {ev.operator && <p>操作人：{ev.operator}</p>}
                                                                    </TimelineDescription>
                                                                )}
                                                                <TimelineTime className="font-mono tabular-nums">
                                                                    {formatDateTime(ev.created_at)}
                                                                </TimelineTime>
                                                            </TimelineContent>
                                                        </TimelineItem>
                                                    );
                                                })}
                                            </Timeline>
                                        )}
                                    </TabsContent>
                                </Tabs>
                            </>
                        )}
                    </DrawerBody>

                    <DrawerFooter className="flex-row flex-wrap justify-end gap-2 border-t border-border px-6 pb-5 pt-4">
                        {account && onAdjustBalance && (
                            <Button variant="outline" onClick={() => onAdjustBalance(account)}>
                                調整餘額
                            </Button>
                        )}
                        <DrawerClose render={<Button variant="primary">關閉</Button>} />
                    </DrawerFooter>
                </DrawerContent>
            </Drawer>

            <AlertDialog
                open={deleteSubTarget !== null}
                onOpenChange={(nextOpen) => {
                    if (!nextOpen && !deletingSub) setDeleteSubTarget(null);
                }}
            >
                <AlertDialogContent frame={false}>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {targetMemberCount > 0 ? '無法直接刪除訂閱' : '確認刪除訂閱項目'}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {targetMemberCount > 0 ? (
                                <>
                                    此訂閱「{deleteSubTarget?.service_name}」目前仍有{' '}
                                    <span className="font-mono font-medium tabular-nums text-foreground-intense">
                                        {targetMemberCount}
                                    </span>{' '}
                                    位分攤成員，無法直接刪除。請先前往「訂閱關係對應」移除所有成員後再試。
                                </>
                            ) : (
                                `確定要從帳號「${account?.apple_id || ''}」刪除訂閱「${deleteSubTarget?.service_name || ''}」嗎？此操作無法復原。`
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogClose render={<Button variant="outline" disabled={deletingSub}>取消</Button>} />
                        {targetMemberCount > 0 ? (
                            <Button
                                variant="primary"
                                onClick={() => {
                                    setDeleteSubTarget(null);
                                    onOpenChange(false);
                                    navigate('/mapping');
                                }}
                            >
                                前往訂閱對應
                            </Button>
                        ) : (
                            <Button variant="destructive" onClick={handleConfirmDeleteSub} disabled={deletingSub}>
                                {deletingSub && <Spinner currentColor data-icon="start" />}
                                確認刪除
                            </Button>
                        )}
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
