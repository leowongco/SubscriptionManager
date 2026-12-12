import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { Button } from '@appica/ui-react/button';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@appica/ui-react/dialog';
import { Field, FieldDescription, FieldLabel } from '@appica/ui-react/field';
import { Input } from '@appica/ui-react/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@appica/ui-react/select';
import { ACCOUNT_TYPES, getAccountTypeMeta, type AccountType } from '@/lib/accountType';
import { REGION_NAMES, formatCurrency } from '@/lib/currency';
import type { MappingAccount } from './AccountMappingCard';

interface AccountFormPayload {
  id?: string;
  apple_id: string;
  account_type: AccountType;
  currency: string;
  balance?: number;
}

interface AccountFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingAccount: MappingAccount | null;
  onSubmit: (payload: AccountFormPayload) => Promise<void>;
  onRequestAdjustBalance?: (account: MappingAccount) => void;
}

const REGION_ITEMS: Record<string, string> = Object.fromEntries(
  Object.entries(REGION_NAMES).map(([code, name]) => [code, `${name}（${code}）`])
);

function AccountFormContent({
  editingAccount,
  onOpenChange,
  onSubmit,
  onRequestAdjustBalance,
}: Omit<AccountFormDialogProps, 'open'>) {
  const [accountType, setAccountType] = useState<AccountType>(
    editingAccount?.account_type || 'apple'
  );
  const [appleId, setAppleId] = useState(editingAccount?.apple_id || '');
  const [currency, setCurrency] = useState(editingAccount?.currency || 'HKD');
  const [initialBalance, setInitialBalance] = useState(
    String(editingAccount?.balance ?? 0)
  );
  const [submitting, setSubmitting] = useState(false);

  const typeMeta = getAccountTypeMeta(accountType);
  const isEditing = Boolean(editingAccount);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedId = appleId.trim();
    if (!trimmedId) return;

    setSubmitting(true);
    try {
      const parsedBalance = parseFloat(initialBalance);
      await onSubmit({
        ...(editingAccount ? { id: editingAccount.id } : {}),
        apple_id: trimmedId,
        account_type: accountType,
        currency,
        ...(!editingAccount
          ? { balance: Number.isFinite(parsedBalance) ? parsedBalance : 0 }
          : {}),
      });
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
      <DialogBody className="max-h-[75vh] space-y-4 overflow-y-auto">
        <div className="space-y-1.5">
          <span className="text-sm font-medium text-foreground">帳號類型</span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {ACCOUNT_TYPES.map((t) => {
              const Icon = t.icon;
              return (
                <Button
                  key={t.value}
                  type="button"
                  variant={accountType === t.value ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => setAccountType(t.value)}
                  className="justify-center"
                >
                  <Icon size={14} data-icon="start" />
                  {t.label}
                </Button>
              );
            })}
          </div>
        </div>

        <Field name="apple_id">
          <FieldLabel>{typeMeta.fieldLabel}</FieldLabel>
          <Input
            value={appleId}
            onChange={(e) => setAppleId(e.target.value)}
            placeholder={typeMeta.placeholder}
            required
            className="font-mono"
          />
        </Field>

        <Field name="currency">
          <FieldLabel>帳號地區與計價貨幣</FieldLabel>
          <Select
            value={currency}
            onValueChange={(val) => {
              if (typeof val === 'string' && val) setCurrency(val);
            }}
            items={REGION_ITEMS}
          >
            <SelectTrigger>
              <SelectValue placeholder="選擇帳號地區" />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(REGION_ITEMS).map(([code, label]) => (
                <SelectItem key={code} value={code}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription>
            地區決定往後禮品卡加值與訂閱扣款的單一鎖定貨幣。
          </FieldDescription>
        </Field>

        {isEditing && editingAccount ? (
          <div className="space-y-2 rounded-lg border border-border bg-background-subtle p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground-muted">
                目前帳面餘額（唯讀）
              </span>
              <span className="font-mono text-base font-semibold text-foreground-intense tabular-nums">
                {formatCurrency(
                  editingAccount.balance,
                  editingAccount.currency || 'HKD'
                )}
              </span>
            </div>
            <p className="text-xs text-foreground-muted">
              餘額異動需留存原因與稽核紀錄，編輯基本資料不會更改餘額。
            </p>
            {onRequestAdjustBalance && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onOpenChange(false);
                  onRequestAdjustBalance(editingAccount);
                }}
              >
                <SlidersHorizontal size={14} strokeWidth={1.5} data-icon="start" />
                前往調整餘額
              </Button>
            )}
          </div>
        ) : (
          <Field name="balance">
            <FieldLabel>初始餘額（{currency}）</FieldLabel>
            <Input
              type="number"
              step="0.01"
              value={initialBalance}
              onChange={(e) => setInitialBalance(e.target.value)}
              className="font-mono tabular-nums"
            />
            <FieldDescription>
              建立帳號時寫入初始餘額，後續調整請使用「調整餘額」功能。
            </FieldDescription>
          </Field>
        )}
      </DialogBody>

      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" disabled={submitting}>取消</Button>} />
        <Button type="submit" variant="primary" disabled={submitting || !appleId.trim()}>
          {submitting ? '儲存中...' : isEditing ? '儲存變更' : '建立帳號'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AccountFormDialog({
  open,
  onOpenChange,
  editingAccount,
  onSubmit,
  onRequestAdjustBalance,
}: AccountFormDialogProps) {
  const isEditing = Boolean(editingAccount);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent frame={false} closeLabel="關閉對話框" className="w-full max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{isEditing ? '編輯儲值帳號' : '新增儲值帳號'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? '更新帳號識別名稱、類型或地區幣別設定。'
              : '設定付款帳號類型、鎖定地區幣別與初始帳本餘額。'}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <AccountFormContent
            key={editingAccount?.id || 'new'}
            editingAccount={editingAccount}
            onOpenChange={onOpenChange}
            onSubmit={onSubmit}
            onRequestAdjustBalance={onRequestAdjustBalance}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
