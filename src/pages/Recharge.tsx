import { useMemo, useState } from 'react';
import useSWR from 'swr';
import { format } from 'date-fns';
import { ChevronLeft, ChevronRight, CreditCard, History as HistoryIcon } from 'lucide-react';
import { Badge } from '@appica/ui-react/badge';
import { Button } from '@appica/ui-react/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@appica/ui-react/card';
import { Field, FieldLabel } from '@appica/ui-react/field';
import { Input } from '@appica/ui-react/input';
import { Loader } from '@appica/ui-react/loader';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@appica/ui-react/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@appica/ui-react/table';
import { Textarea } from '@appica/ui-react/textarea';
import AccountSelector from '@/components/recharge/AccountSelector';
import RechargePreview from '@/components/recharge/RechargePreview';
import RechargeProgress from '@/components/recharge/RechargeProgress';
import { useAuth } from '@/context/AuthContext';
import type { AccountType } from '@/lib/accountType';
import { api, type HistoryRecord } from '@/lib/api';
import { REGION_NAMES, formatCurrency } from '@/lib/currency';
import { notify } from '@/lib/toast';
import type { BatchRechargeResponse, RechargeAccount, RechargePreview as RechargePreviewType, RechargeProgress as RechargeProgressType } from '@/types/recharge';

interface ApiAccountItem {
  id: string;
  apple_id: string | null;
  account_type?: AccountType;
  balance?: number;
  currency?: string | null;
  subscriptions?: Array<{ telegram_group_id?: string | null; telegram_group_name?: string | null }>;
}

const ALL_SENTINEL = '__all__';
const ITEMS_PER_PAGE = 10;
const CURRENCY_FILTER_ITEMS: Record<string, string> = {
  [ALL_SENTINEL]: '全部地區幣別',
  ...Object.fromEntries(Object.entries(REGION_NAMES).map(([code, name]) => [code, `${name}（${code}）`])),
};
const HISTORY_TYPE_META: Record<HistoryRecord['type'], { label: string; variant: 'success' | 'info' | 'warning' }> = {
  recharge: { label: '禮品卡加值', variant: 'success' },
  deduction: { label: '自動扣款', variant: 'info' },
  adjustment: { label: '人工調帳', variant: 'warning' },
};

export default function Recharge() {
  const { username } = useAuth();
  const { data: accounts, isLoading: accountsLoading, mutate: mutateAccounts } = useSWR<ApiAccountItem[]>('accounts', api.getAccounts);
  const { data: telegramGroups = [] } = useSWR<Array<{ id: string; name: string }>>('telegram-groups', api.getTelegramGroups);
  const { data: history, mutate: mutateHistory } = useSWR<HistoryRecord[]>('history', () => api.getHistory());

  const [selectedGroupId, setSelectedGroupId] = useState(ALL_SENTINEL);
  const [searchQuery, setSearchQuery] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState(ALL_SENTINEL);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('禮品卡加值');
  const [operatorInput, setOperatorInput] = useState<string | null>(null);
  const [giftCard, setGiftCard] = useState('');
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [showPreview, setShowPreview] = useState(false);
  const [rechargeProgress, setRechargeProgress] = useState<RechargeProgressType | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const operator = operatorInput ?? (username || '');

  const groupItems = useMemo(() => {
    const map: Record<string, string> = { [ALL_SENTINEL]: '全部群組' };
    for (const g of telegramGroups) map[g.id] = g.name;
    return map;
  }, [telegramGroups]);

  // 一律取 account.currency 作為帳號鎖定幣別，不再誤讀旗下訂閱幣別
  const processedAccounts: RechargeAccount[] = useMemo(() => {
    if (!accounts) return [];
    return accounts.map((acc) => {
      const subWithGroup = acc.subscriptions?.find((s) => Boolean(s.telegram_group_id));
      const tgId = subWithGroup?.telegram_group_id ?? null;
      const tgName = subWithGroup?.telegram_group_name || (tgId ? telegramGroups.find((g) => g.id === tgId)?.name ?? null : null);
      return {
        id: acc.id, apple_id: acc.apple_id, account_type: acc.account_type,
        balance: acc.balance || 0, currency: acc.currency || 'HKD',
        telegram_group_id: tgId, telegram_group_name: tgName,
      };
    });
  }, [accounts, telegramGroups]);

  const accountCurrencyById = useMemo(
    () => new Map(processedAccounts.map((acc) => [acc.id, acc.currency])),
    [processedAccounts]
  );

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return processedAccounts.filter((acc) => {
      if (selectedGroupId !== ALL_SENTINEL && acc.telegram_group_id !== selectedGroupId) return false;
      if (currencyFilter !== ALL_SENTINEL && acc.currency !== currencyFilter) return false;
      return !q || (acc.apple_id || '').toLowerCase().includes(q);
    });
  }, [processedAccounts, selectedGroupId, currencyFilter, searchQuery]);

  const previews: RechargePreviewType[] = useMemo(() => {
    const amountNum = parseFloat(amount) || 0;
    return selectedAccountIds
      .map((id) => {
        const account = processedAccounts.find((a) => a.id === id);
        if (!account) return null;
        return {
          account_id: id, apple_id: account.apple_id, current_balance: account.balance,
          recharge_amount: amountNum, new_balance: account.balance + amountNum, currency: account.currency,
        };
      })
      .filter((p): p is RechargePreviewType => p !== null);
  }, [selectedAccountIds, processedAccounts, amount]);

  const totalAmount = previews.reduce((sum, p) => sum + p.recharge_amount, 0);
  const totalPages = Math.max(1, Math.ceil((history?.length || 0) / ITEMS_PER_PAGE));
  const historyPageItems = useMemo(() => {
    if (!history) return [];
    const start = (Math.min(currentPage, totalPages) - 1) * ITEMS_PER_PAGE;
    return history.slice(start, start + ITEMS_PER_PAGE);
  }, [history, currentPage, totalPages]);

  const handlePreviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return notify.error('金額格式錯誤', '請輸入大於 0 的加值金額');
    if (selectedAccountIds.length === 0) return notify.error('尚未選擇帳號', '請至少勾選一個儲值帳號');
    if (!reason.trim()) return notify.error('缺少加值原因', '請輸入加值原因以便留存稽核紀錄');
    if (!operator.trim()) return notify.error('缺少操作者名稱', '請輸入操作者名稱');
    setShowPreview(true);
  };

  const handleConfirmRecharge = async () => {
    setIsProcessing(true);
    setRechargeProgress({ total: selectedAccountIds.length, completed: 0, success: 0, failed: 0, results: [], isProcessing: true });

    try {
      const response = (await api.batchRechargeByGroup({
        account_ids: selectedAccountIds, amount: parseFloat(amount),
        reason: reason.trim(), operator: operator.trim(), gift_card: giftCard.trim() || undefined,
      })) as BatchRechargeResponse;

      const enrichedResults = (response.results || []).map((r) => ({
        ...r, currency: accountCurrencyById.get(r.account_id) || 'HKD',
      }));
      const successCount = response.success ?? enrichedResults.filter((r) => r.success).length;
      const failedCount = response.failed ?? enrichedResults.filter((r) => !r.success).length;

      setRechargeProgress({
        total: selectedAccountIds.length, completed: enrichedResults.length,
        success: successCount, failed: failedCount, results: enrichedResults, isProcessing: false,
      });

      if (successCount === selectedAccountIds.length) notify.success('批次加值完成', `已成功為 ${successCount} 個帳號入帳`);
      else if (successCount > 0) notify.warning('部分帳號加值成功', `成功 ${successCount} 筆，失敗 ${failedCount} 筆`);
      else notify.error('加值失敗', '所有選定帳號皆未能完成加值');

      await Promise.all([mutateAccounts(), mutateHistory()]);
    } catch {
      setRechargeProgress(null);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleResetFlow = () => {
    setShowPreview(false);
    setRechargeProgress(null);
    setSelectedAccountIds([]);
    setAmount('');
    setGiftCard('');
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground-intense">批次禮品卡加值</h1>
        <p className="mt-1 text-sm text-foreground-muted">按地區幣別或 Telegram 收款群組批次登錄禮品卡入帳，同步寫入帳本明細與稽核軌跡。</p>
      </div>

      {!showPreview && !rechargeProgress && (
        <>
          <Card frame={false} inset={false} className="border-border bg-background-subtle rounded-xl">
            <CardHeader className="border-b border-border p-5">
              <CardTitle render={<h2 />} className="text-base font-semibold">帳號篩選條件</CardTitle>
              <CardDescription className="text-xs">先鎖定單一地區幣別或群組，可避免跨貨幣混選。</CardDescription>
            </CardHeader>
            <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-3">
              <Field name="filter_group">
                <FieldLabel>Telegram 收款群組</FieldLabel>
                <Select value={selectedGroupId} onValueChange={(val) => { if (typeof val === 'string' && val) setSelectedGroupId(val); }} items={groupItems}>
                  <SelectTrigger><SelectValue placeholder="全部群組" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_SENTINEL}>全部群組</SelectItem>
                    {telegramGroups.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field name="filter_currency">
                <FieldLabel>帳號地區幣別</FieldLabel>
                <Select value={currencyFilter} onValueChange={(val) => { if (typeof val === 'string' && val) setCurrencyFilter(val); }} items={CURRENCY_FILTER_ITEMS}>
                  <SelectTrigger><SelectValue placeholder="全部地區幣別" /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(CURRENCY_FILTER_ITEMS).map(([code, label]) => <SelectItem key={code} value={code}>{label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field name="filter_search">
                <FieldLabel>帳號關鍵字</FieldLabel>
                <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="搜尋 Apple ID / 帳號名稱..." clearable onClear={() => setSearchQuery('')} />
              </Field>
            </div>
          </Card>

          <AccountSelector accounts={filteredAccounts} selectedIds={selectedAccountIds} onSelectionChange={setSelectedAccountIds} loading={accountsLoading} />

          <Card frame={false} inset={false} className="border-border bg-background-subtle rounded-xl">
            <CardHeader className="border-b border-border p-5">
              <CardTitle render={<h2 />} className="text-base font-semibold">加值金額與稽核資訊</CardTitle>
              <CardDescription className="text-xs">設定單一帳號入帳面額與操作人員，進入預覽畫面再次核對後送出。</CardDescription>
            </CardHeader>
            <form onSubmit={handlePreviewSubmit}>
              <div className="space-y-4 p-5">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <Field name="amount">
                    <FieldLabel>單帳號加值金額</FieldLabel>
                    <Input type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" required className="font-mono tabular-nums" />
                  </Field>
                  <Field name="reason">
                    <FieldLabel>加值原因</FieldLabel>
                    <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="例如：禮品卡儲值" required />
                  </Field>
                  <Field name="operator">
                    <FieldLabel>操作者</FieldLabel>
                    <Input value={operator} onChange={(e) => setOperatorInput(e.target.value)} placeholder="輸入操作人員名稱" required className="font-mono" />
                  </Field>
                </div>
                <Field name="gift_card">
                  <FieldLabel>禮品卡序號 / 備註（選填）</FieldLabel>
                  <Textarea rows={2} value={giftCard} onChange={(e) => setGiftCard(e.target.value)} placeholder="輸入禮品卡兌換碼或補充備註..." className="font-mono text-xs" />
                </Field>
              </div>
              <CardFooter className="flex-wrap justify-between gap-2 border-t border-border p-5">
                <span className="font-mono text-xs text-foreground-muted tabular-nums">已選 {selectedAccountIds.length} 個帳號</span>
                <Button type="submit" variant="primary" disabled={isProcessing || selectedAccountIds.length === 0}>
                  <CreditCard size={16} strokeWidth={1.5} data-icon="start" />
                  預覽加值明細
                </Button>
              </CardFooter>
            </form>
          </Card>
        </>
      )}

      {showPreview && !rechargeProgress && (
        <RechargePreview previews={previews} totalAmount={totalAmount} reason={reason} operator={operator} giftCard={giftCard} onConfirm={handleConfirmRecharge} onCancel={() => setShowPreview(false)} loading={isProcessing} />
      )}

      {rechargeProgress && <RechargeProgress progress={rechargeProgress} onReset={handleResetFlow} />}

      <Card frame={false} inset={false} className="border-border bg-background-subtle rounded-xl">
        <CardHeader className="border-b border-border p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HistoryIcon size={17} strokeWidth={1.5} className="text-foreground-muted" />
              <CardTitle render={<h2 />} className="text-base font-semibold">近期帳戶異動明細</CardTitle>
            </div>
            <Badge variant="soft" size="sm" className="font-mono tabular-nums">共 {history?.length ?? 0} 筆</Badge>
          </div>
        </CardHeader>

        {!history ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <Loader aria-label="載入歷史明細" className="w-40" />
            <p className="text-xs text-foreground-muted">讀取帳本明細中</p>
          </div>
        ) : historyPageItems.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-foreground-muted">尚無帳戶加值或扣款明細紀錄。</div>
        ) : (
          <div className="overflow-x-auto">
            <Table size="md" hoverableRows>
              <TableHeader>
                <TableRow>
                  <TableHead>時間</TableHead>
                  <TableHead>帳號</TableHead>
                  <TableHead>類型</TableHead>
                  <TableHead className="text-right">變動金額</TableHead>
                  <TableHead>備註</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {historyPageItems.map((item) => {
                  const meta = HISTORY_TYPE_META[item.type] || { label: item.type, variant: 'info' as const };
                  const curr = item.currency || accountCurrencyById.get(item.account_id) || 'HKD';
                  const signedAmount = item.type === 'deduction' ? -Math.abs(item.amount) : item.amount;
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-xs text-foreground-muted tabular-nums">
                        {item.created_at ? format(new Date(item.created_at), 'yyyy/MM/dd HH:mm') : '-'}
                      </TableCell>
                      <TableCell className="font-mono text-sm text-foreground-intense">{item.apple_id || item.account_id}</TableCell>
                      <TableCell><Badge variant={meta.variant} size="xs">{meta.label}</Badge></TableCell>
                      <TableCell className={`text-right font-mono text-sm font-semibold tabular-nums ${signedAmount >= 0 ? 'text-success-emphasis' : 'text-error-emphasis'}`}>
                        {signedAmount > 0 ? '+' : ''}{formatCurrency(signedAmount, curr)}
                      </TableCell>
                      <TableCell className="text-xs text-foreground-muted">{item.memo || '—'}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {totalPages > 1 && (
          <CardFooter className="flex-wrap justify-between gap-2 border-t border-border px-5 py-3">
            <span className="font-mono text-xs text-foreground-muted tabular-nums">第 {currentPage} / {totalPages} 頁</span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="icon-sm" aria-label="上一頁" disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}>
                <ChevronLeft size={15} strokeWidth={1.5} />
              </Button>
              <Button type="button" variant="outline" size="icon-sm" aria-label="下一頁" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}>
                <ChevronRight size={15} strokeWidth={1.5} />
              </Button>
            </div>
          </CardFooter>
        )}
      </Card>
    </div>
  );
}
