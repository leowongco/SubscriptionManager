import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CreditCard, LayoutGrid, Plus, Search, Table2 } from 'lucide-react';
import { Button } from '@appica/ui-react/button';
import { ButtonGroup } from '@appica/ui-react/button-group';
import { Input } from '@appica/ui-react/input';
import { Card } from '@appica/ui-react/card';
import { Skeleton } from '@appica/ui-react/skeleton';
import { Spinner } from '@appica/ui-react/spinner';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@appica/ui-react/select';
import {
    AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
    AlertDialogDescription, AlertDialogFooter, AlertDialogClose,
} from '@appica/ui-react/alert-dialog';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { formatCurrency } from '@/lib/currency';
import { getAccountTypeMeta } from '@/lib/accountType';
import { getAccountRunwayMonths } from '@/lib/pricing';
import { AccountCard, type AccountItem } from '@/components/accounts/AccountCard';
import { AccountsTable } from '@/components/accounts/AccountsTable';
import { AccountUpsertDialog } from '@/components/accounts/AccountUpsertDialog';
import { BalanceAdjustDialog } from '@/components/accounts/BalanceAdjustDialog';
import { AccountDetailDrawer } from '@/components/accounts/AccountDetailDrawer';

interface TelegramGroupOption {
    id: string;
    name: string;
}

const BALANCE_FILTER_OPTIONS = [
    { value: 'all', label: '全部' },
    { value: 'low', label: '低水位' },
    { value: 'negative', label: '負餘額' },
] as const;

export default function Accounts() {
    const navigate = useNavigate();
    const [accounts, setAccounts] = useState<AccountItem[]>([]);
    const [groups, setGroups] = useState<TelegramGroupOption[]>([]);
    const [loading, setLoading] = useState(true);

    const [searchQuery, setSearchQuery] = useState('');
    const [filterGroup, setFilterGroup] = useState<string>('all');
    const [balanceFilter, setBalanceFilter] = useState<'all' | 'low' | 'negative'>('all');
    const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

    const [upsertState, setUpsertState] = useState<{ mode: 'create' | 'edit'; account?: AccountItem | null } | null>(null);
    const [adjustTarget, setAdjustTarget] = useState<AccountItem | null>(null);
    const [detailTarget, setDetailTarget] = useState<AccountItem | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<AccountItem | null>(null);
    const [deleting, setDeleting] = useState(false);

    const loadData = useCallback(async () => {
        try {
            setLoading(true);
            const [accountsData, groupsData] = await Promise.all([
                api.getAccounts(),
                api.getTelegramGroups().catch(() => []),
            ]);
            setAccounts(accountsData ?? []);
            setGroups(groupsData ?? []);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const groupItems = useMemo<Record<string, string>>(
        () => ({ all: '全部群組', ...Object.fromEntries(groups.map((g) => [g.id, g.name])) }),
        [groups]
    );

    const stats = useMemo(() => {
        const totalsByCurrency: Record<string, number> = {};
        let lowCount = 0;
        let negativeCount = 0;

        for (const acc of accounts) {
            const cur = acc.currency || 'HKD';
            const bal = Number(acc.balance) || 0;
            totalsByCurrency[cur] = (totalsByCurrency[cur] || 0) + bal;
            if (bal < 0) negativeCount++;
            else {
                const runway = getAccountRunwayMonths(acc);
                if (runway !== null && runway < 2) lowCount++;
            }
        }
        return { totals: Object.entries(totalsByCurrency), lowCount, negativeCount };
    }, [accounts]);

    const filteredAccounts = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return accounts.filter((acc) => {
            const matchesSearch = !q || acc.apple_id?.toLowerCase().includes(q) ||
                acc.group_name?.toLowerCase().includes(q) ||
                (acc.subscriptions ?? []).some((s) => s.service_name?.toLowerCase().includes(q));
            const matchesGroup = filterGroup === 'all' ||
                (acc.subscriptions ?? []).some((s) => s.telegram_group_id === filterGroup);
            const runway = getAccountRunwayMonths(acc);
            const matchesBalance = balanceFilter === 'all'
                ? true
                : balanceFilter === 'negative'
                  ? acc.balance < 0
                  : acc.balance >= 0 && runway !== null && runway < 2;
            return matchesSearch && matchesGroup && matchesBalance;
        });
    }, [accounts, searchQuery, filterGroup, balanceFilter]);

    const activeDetailAccount = useMemo(
        () => (detailTarget ? accounts.find((a) => a.id === detailTarget.id) ?? detailTarget : null),
        [accounts, detailTarget]
    );

    const handleAdjustBalance = async (
        accountId: string,
        data: { adjustment_amount: number; reason: string; operator: string }
    ) => {
        const target = accounts.find((a) => a.id === accountId);
        await api.adjustAccountBalance(accountId, data);
        notify.success(
            '餘額調整成功',
            `${data.adjustment_amount >= 0 ? '增加' : '減少'} ${formatCurrency(Math.abs(data.adjustment_amount), target?.currency)}`
        );
        await loadData();
    };

    const confirmDelete = async () => {
        if (!deleteTarget || deleting) return;
        setDeleting(true);
        try {
            await api.deleteAccount(deleteTarget.id);
            notify.success('帳號已刪除', deleteTarget.apple_id);
            if (detailTarget?.id === deleteTarget.id) setDetailTarget(null);
            setDeleteTarget(null);
            await loadData();
        } finally {
            setDeleting(false);
        }
    };

    const hasActiveFilter = Boolean(searchQuery || filterGroup !== 'all' || balanceFilter !== 'all');

    return (
        <div className="space-y-6 pb-8">
            <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground-intense">儲值帳號管理</h1>
                    <p className="mt-1 text-sm text-foreground-muted">管理跨區儲值帳號、即時餘額水位與關聯訂閱服務</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" onClick={() => navigate('/recharge')}>
                        <CreditCard size={16} strokeWidth={1.5} data-icon="start" />
                        批次加值
                    </Button>
                    <Button variant="primary" onClick={() => setUpsertState({ mode: 'create' })}>
                        <Plus size={16} strokeWidth={1.5} data-icon="start" />
                        新增帳號
                    </Button>
                </div>
            </header>

            <section aria-label="帳號帳務摘要" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card><div className="space-y-1 p-4">
                    <p className="text-xs font-medium text-foreground-muted">總帳號數</p>
                    <p className="font-mono text-2xl font-semibold tabular-nums text-foreground-intense">{accounts.length}</p>
                </div></Card>
                <Card><div className="space-y-1 p-4">
                    <p className="text-xs font-medium text-foreground-muted">各幣別總餘額明細</p>
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        {stats.totals.length === 0 ? (
                            <span className="font-mono text-lg font-semibold tabular-nums text-foreground-intense">{formatCurrency(0)}</span>
                        ) : (
                            stats.totals.map(([cur, sum]) => (
                                <span key={cur} className="font-mono text-sm font-semibold tabular-nums text-foreground-intense">
                                    {formatCurrency(sum, cur)}
                                </span>
                            ))
                        )}
                    </div>
                </div></Card>
                <Card><div className="space-y-1 p-4">
                    <p className="text-xs font-medium text-foreground-muted">低水位帳號</p>
                    <p className="font-mono text-2xl font-semibold tabular-nums text-warning-emphasis">{stats.lowCount}</p>
                </div></Card>
                <Card><div className="space-y-1 p-4">
                    <p className="text-xs font-medium text-foreground-muted">負餘額帳號</p>
                    <p className="font-mono text-2xl font-semibold tabular-nums text-error-emphasis">{stats.negativeCount}</p>
                </div></Card>
            </section>

            <div className="flex flex-col gap-3 rounded-lg border border-border bg-background-subtle p-3.5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
                    <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onClear={() => setSearchQuery('')}
                        clearable
                        placeholder="搜尋帳號或備註"
                        startSlot={<Search size={16} strokeWidth={1.5} className="text-foreground-muted" />}
                        className="w-full sm:max-w-xs"
                    />
                    <div className="w-full sm:w-52">
                        <Select
                            value={filterGroup}
                            onValueChange={(val) => setFilterGroup(typeof val === 'string' && val ? val : 'all')}
                            items={groupItems}
                        >
                            <SelectTrigger aria-label="篩選 Telegram 群組"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                {Object.entries(groupItems).map(([id, label]) => (
                                    <SelectItem key={id} value={id}>{label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                    <ButtonGroup size="sm" aria-label="餘額狀態篩選">
                        {BALANCE_FILTER_OPTIONS.map((opt) => (
                            <Button
                                key={opt.value}
                                variant={balanceFilter === opt.value ? 'primary' : 'outline'}
                                aria-pressed={balanceFilter === opt.value}
                                onClick={() => setBalanceFilter(opt.value)}
                            >
                                {opt.label}
                            </Button>
                        ))}
                    </ButtonGroup>

                    <ButtonGroup size="sm" aria-label="檢視模式切換">
                        <Button
                            variant={viewMode === 'table' ? 'primary' : 'outline'}
                            size="icon-sm"
                            aria-label="表格檢視"
                            aria-pressed={viewMode === 'table'}
                            onClick={() => setViewMode('table')}
                        >
                            <Table2 size={16} strokeWidth={1.5} />
                        </Button>
                        <Button
                            variant={viewMode === 'cards' ? 'primary' : 'outline'}
                            size="icon-sm"
                            aria-label="卡片檢視"
                            aria-pressed={viewMode === 'cards'}
                            onClick={() => setViewMode('cards')}
                        >
                            <LayoutGrid size={16} strokeWidth={1.5} />
                        </Button>
                    </ButtonGroup>
                </div>
            </div>

            {loading ? (
                <div className="space-y-3">
                    {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full rounded-md" />)}
                </div>
            ) : filteredAccounts.length === 0 ? (
                <div className="rounded-lg border border-border bg-background-subtle px-6 py-12 text-center">
                    <p className="text-sm font-medium text-foreground-intense">
                        {hasActiveFilter ? '沒有符合條件的儲值帳號' : '尚未建立任何儲值帳號'}
                    </p>
                    <p className="mt-1 text-xs text-foreground-muted">
                        {hasActiveFilter ? '請調整關鍵字、群組或餘額狀態篩選條件' : '點擊右上角「新增帳號」建立第一筆帳本資料'}
                    </p>
                </div>
            ) : viewMode === 'table' ? (
                <AccountsTable
                    accounts={filteredAccounts}
                    onAdjustBalance={setAdjustTarget}
                    onViewDetails={setDetailTarget}
                    onEdit={(acc) => setUpsertState({ mode: 'edit', account: acc })}
                    onDelete={setDeleteTarget}
                />
            ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {filteredAccounts.map((acc) => (
                        <AccountCard
                            key={acc.id}
                            account={acc}
                            onAdjustBalance={setAdjustTarget}
                            onViewDetails={setDetailTarget}
                            onEdit={(item) => setUpsertState({ mode: 'edit', account: item })}
                            onDelete={setDeleteTarget}
                        />
                    ))}
                </div>
            )}

            {upsertState && (
                <AccountUpsertDialog
                    key={`${upsertState.mode}-${upsertState.account?.id ?? 'new'}`}
                    open
                    mode={upsertState.mode}
                    account={upsertState.account}
                    onOpenChange={(o) => !o && setUpsertState(null)}
                    onSaved={loadData}
                />
            )}

            <AlertDialog open={deleteTarget !== null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
                <AlertDialogContent frame={false}>
                    <AlertDialogHeader>
                        <AlertDialogTitle>確認刪除儲值帳號</AlertDialogTitle>
                        <AlertDialogDescription>
                            確定要刪除{getAccountTypeMeta(deleteTarget?.account_type).label}「
                            <span className="font-mono font-medium text-foreground-intense">{deleteTarget?.apple_id}</span>
                            」嗎？此操作無法復原。
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogClose render={<Button variant="outline" disabled={deleting}>取消</Button>} />
                        <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>
                            {deleting && <Spinner currentColor data-icon="start" />}
                            確認刪除
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <BalanceAdjustDialog
                open={adjustTarget !== null}
                onOpenChange={(o) => !o && setAdjustTarget(null)}
                account={adjustTarget}
                onConfirm={handleAdjustBalance}
            />

            <AccountDetailDrawer
                open={activeDetailAccount !== null}
                onOpenChange={(o) => !o && setDetailTarget(null)}
                account={activeDetailAccount}
                onAdjustBalance={(acc) => {
                    setDetailTarget(null);
                    setAdjustTarget(acc);
                }}
                onSubscriptionDeleted={loadData}
            />
        </div>
    );
}
