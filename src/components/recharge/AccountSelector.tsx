import { useMemo, useState } from 'react';
import { AlertTriangle, Search, Users } from 'lucide-react';
import { Alert, AlertDescription, AlertIcon, AlertTitle } from '@appica/ui-react/alert';
import { Badge } from '@appica/ui-react/badge';
import { Button } from '@appica/ui-react/button';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@appica/ui-react/card';
import { Checkbox } from '@appica/ui-react/checkbox';
import { Input } from '@appica/ui-react/input';
import { Loader } from '@appica/ui-react/loader';
import { getAccountTypeMeta } from '@/lib/accountType';
import { formatCurrency } from '@/lib/currency';
import type { RechargeAccount } from '@/types/recharge';

interface AccountSelectorProps {
  accounts: RechargeAccount[];
  selectedIds: string[];
  onSelectionChange: (ids: string[]) => void;
  loading?: boolean;
}

export default function AccountSelector({
  accounts,
  selectedIds,
  onSelectionChange,
  loading = false,
}: AccountSelectorProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter((account) => {
      const appleId = account.apple_id?.toLowerCase() || '';
      const groupName = account.telegram_group_name?.toLowerCase() || '';
      return appleId.includes(q) || groupName.includes(q);
    });
  }, [accounts, searchQuery]);

  const selectedAccounts = useMemo(
    () => accounts.filter((a) => selectedIds.includes(a.id)),
    [accounts, selectedIds]
  );

  const selectedCurrencies = useMemo(() => {
    const set = new Set<string>();
    for (const acc of selectedAccounts) {
      set.add(acc.currency || 'HKD');
    }
    return [...set];
  }, [selectedAccounts]);

  const hasCurrencyMismatch = selectedCurrencies.length > 1;
  const singleCurrency = selectedCurrencies.length === 1 ? selectedCurrencies[0] : null;
  const totalSelectedBalance = selectedAccounts.reduce((sum, a) => sum + a.balance, 0);

  // 可安全全選的幣別範圍：若已選則以已選第一個帳號幣別為主，否則看目前篩選列表是否有單一幣別
  const filteredCurrencies = useMemo(() => {
    const set = new Set<string>();
    for (const acc of filteredAccounts) {
      set.add(acc.currency || 'HKD');
    }
    return [...set];
  }, [filteredAccounts]);

  const targetSelectAllCurrency =
    singleCurrency ?? (filteredCurrencies.length === 1 ? filteredCurrencies[0] : null);

  const selectableForAll = useMemo(() => {
    if (!targetSelectAllCurrency) return [];
    return filteredAccounts.filter(
      (a) => (a.currency || 'HKD') === targetSelectAllCurrency
    );
  }, [filteredAccounts, targetSelectAllCurrency]);

  const allSelectedInGroup =
    selectableForAll.length > 0 &&
    selectableForAll.every((a) => selectedIds.includes(a.id));

  const handleToggleSelectAll = () => {
    if (selectedIds.length > 0 && (allSelectedInGroup || !targetSelectAllCurrency)) {
      onSelectionChange([]);
      return;
    }
    if (selectableForAll.length > 0) {
      const next = new Set(selectedIds);
      for (const acc of selectableForAll) {
        next.add(acc.id);
      }
      onSelectionChange([...next]);
    }
  };

  const handleToggle = (accountId: string, checked: boolean) => {
    if (checked) {
      if (!selectedIds.includes(accountId)) {
        onSelectionChange([...selectedIds, accountId]);
      }
    } else {
      onSelectionChange(selectedIds.filter((id) => id !== accountId));
    }
  };

  if (loading) {
    return (
      <Card frame={false} inset={false} className="border-border bg-background-subtle rounded-xl">
        <div className="flex flex-col items-center justify-center gap-3 py-12">
          <Loader aria-label="載入帳號列表" className="w-40" />
          <p className="text-xs text-foreground-muted">載入可加值帳號中</p>
        </div>
      </Card>
    );
  }

  return (
    <Card frame={false} inset={false} className="border-border bg-background-subtle rounded-xl">
      <CardHeader className="border-b border-border p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle render={<h2 />} className="text-base font-semibold">
              選擇加值帳號
            </CardTitle>
            <CardDescription className="text-xs">
              單次批次加值僅能套用相同地區幣別的帳號；可於上方篩選或個別勾選。
            </CardDescription>
          </div>
          <Badge variant="soft" size="md" className="font-mono tabular-nums">
            已選 {selectedIds.length} / {filteredAccounts.length} 個帳號
          </Badge>
        </div>

        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="在此篩選帳號或群組..."
              aria-label="在帳號清單內搜尋"
              clearable
              onClear={() => setSearchQuery('')}
              startSlot={<Search size={15} strokeWidth={1.5} className="text-foreground-muted" />}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {selectedIds.length > 0 && singleCurrency && (
              <span className="font-mono text-xs text-foreground-muted tabular-nums">
                已選現有餘額合計：{' '}
                <strong className="text-foreground-intense">
                  {formatCurrency(totalSelectedBalance, singleCurrency)}
                </strong>
              </span>
            )}

            {selectedIds.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onSelectionChange([])}
              >
                清除選取
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectableForAll.length === 0 && selectedIds.length === 0}
              onClick={handleToggleSelectAll}
            >
              {allSelectedInGroup
                ? `取消全選 (${targetSelectAllCurrency})`
                : targetSelectAllCurrency
                  ? `全選 ${targetSelectAllCurrency} 帳號`
                  : '請先篩選單一幣別'}
            </Button>
          </div>
        </div>

        {hasCurrencyMismatch && (
          <Alert variant="warning" className="mt-3">
            <AlertIcon>
              <AlertTriangle size={16} strokeWidth={1.5} />
            </AlertIcon>
            <AlertTitle>偵測到多種地區幣別混選</AlertTitle>
            <AlertDescription>
              目前已勾選 <span className="font-mono">{selectedCurrencies.join('、')}</span>{' '}
              等不同貨幣帳號。為避免匯率與面額誤植，預覽後將禁止跨幣別送出。
            </AlertDescription>
          </Alert>
        )}
      </CardHeader>

      <div className="p-5">
        {filteredAccounts.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-background py-10 text-center">
            <Users size={22} strokeWidth={1.5} className="text-foreground-muted" />
            <p className="text-sm font-medium text-foreground-intense">
              {searchQuery ? '沒有符合條件的帳號' : '沒有可選擇的帳號'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filteredAccounts.map((account) => {
              const isSelected = selectedIds.includes(account.id);
              const typeMeta = getAccountTypeMeta(account.account_type);
              const TypeIcon = typeMeta.icon;
              const accountCurrency = account.currency || 'HKD';

              return (
                <label
                  key={account.id}
                  className={`flex cursor-pointer flex-col justify-between gap-3 rounded-lg border p-3.5 transition-colors ${
                    isSelected
                      ? 'border-border-intense bg-background-muted'
                      : 'border-border bg-background hover:border-border-strong'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={(checked) =>
                        handleToggle(account.id, Boolean(checked))
                      }
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="truncate font-mono text-sm font-medium text-foreground-intense">
                        {account.apple_id || '未知帳號'}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="soft" size="xs">
                          <TypeIcon size={11} data-icon="start" />
                          {typeMeta.label}
                        </Badge>
                        <Badge variant="outline" size="xs" className="font-mono">
                          {accountCurrency}
                        </Badge>
                        {account.telegram_group_name && (
                          <Badge variant="info" size="xs">
                            {account.telegram_group_name}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-border pt-2 text-xs">
                    <span className="text-foreground-muted">目前餘額</span>
                    <span className="font-mono font-semibold text-foreground-intense tabular-nums">
                      {formatCurrency(account.balance, accountCurrency)}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
