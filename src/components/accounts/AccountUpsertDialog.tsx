import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogBody,
    DialogFooter,
    DialogClose,
} from '@appica/ui-react/dialog';
import { Field, FieldLabel, FieldDescription } from '@appica/ui-react/field';
import { Input } from '@appica/ui-react/input';
import { Button } from '@appica/ui-react/button';
import { ButtonGroup } from '@appica/ui-react/button-group';
import {
    Select,
    SelectTrigger,
    SelectValue,
    SelectContent,
    SelectItem,
} from '@appica/ui-react/select';
import { Alert, AlertIcon, AlertDescription } from '@appica/ui-react/alert';
import { Spinner } from '@appica/ui-react/spinner';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { formatCurrency, REGION_NAMES } from '@/lib/currency';
import { ACCOUNT_TYPES, getAccountTypeMeta, type AccountType } from '@/lib/accountType';
import type { AccountItem } from '@/components/accounts/AccountCard';

const REGION_ITEMS: Record<string, string> = Object.fromEntries(
    Object.entries(REGION_NAMES).map(([code, name]) => [code, `${name}（${code}）`])
);

interface AccountUpsertDialogProps {
    open: boolean;
    mode: 'create' | 'edit';
    account?: AccountItem | null;
    onOpenChange: (open: boolean) => void;
    onSaved: () => Promise<void> | void;
}

export function AccountUpsertDialog({
    open,
    mode,
    account,
    onOpenChange,
    onSaved,
}: AccountUpsertDialogProps) {
    const isEdit = mode === 'edit' && Boolean(account);
    const [appleId, setAppleId] = useState(isEdit ? account?.apple_id || '' : '');
    const [accountType, setAccountType] = useState<AccountType>(
        isEdit ? account?.account_type || 'apple' : 'apple'
    );
    const [currency, setCurrency] = useState(isEdit ? account?.currency || 'HKD' : 'HKD');
    const [balance, setBalance] = useState(isEdit ? String(account?.balance ?? 0) : '0');
    const [submitting, setSubmitting] = useState(false);

    const typeMeta = getAccountTypeMeta(accountType);
    const originalCurrency = account?.currency || 'HKD';
    const hasCurrencyWarning =
        isEdit && (account?.subscriptions?.length ?? 0) > 0 && currency !== originalCurrency;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submitting || !appleId.trim()) return;
        setSubmitting(true);
        try {
            if (isEdit && account) {
                // PUT /api/accounts 不更新 balance（遵守餘額異動單一真實來源）
                await api.updateAccount({
                    id: account.id,
                    apple_id: appleId.trim(),
                    account_type: accountType,
                    currency,
                });
                notify.success('帳號已更新', appleId.trim());
            } else {
                await api.createAccount({
                    apple_id: appleId.trim(),
                    account_type: accountType,
                    currency,
                    balance: Number.parseFloat(balance) || 0,
                });
                notify.success('帳號已新增', appleId.trim());
            }
            onOpenChange(false);
            await onSaved();
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent frame={false} className="w-full max-w-[448px]" closeLabel="關閉對話框">
                <DialogHeader>
                    <DialogTitle>{isEdit ? '編輯儲值帳號' : '新增儲值帳號'}</DialogTitle>
                    <DialogDescription>
                        設定帳號識別碼與鎖定地區貨幣，以維持扣款與加值幣別一致。
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
                    <DialogBody className="max-h-[75vh] space-y-4 overflow-y-auto">
                        <Field name="account_type">
                            <FieldLabel>帳號類型</FieldLabel>
                            <ButtonGroup size="sm" className="w-full">
                                {ACCOUNT_TYPES.map((t) => {
                                    const TIcon = t.icon;
                                    const active = accountType === t.value;
                                    return (
                                        <Button
                                            key={t.value}
                                            type="button"
                                            variant={active ? 'primary' : 'outline'}
                                            className="flex-1"
                                            onClick={() => setAccountType(t.value)}
                                        >
                                            <TIcon size={14} data-icon="start" />
                                            {t.label}
                                        </Button>
                                    );
                                })}
                            </ButtonGroup>
                        </Field>

                        <Field name="apple_id">
                            <FieldLabel>{typeMeta.fieldLabel}</FieldLabel>
                            <Input
                                value={appleId}
                                onChange={(e) => setAppleId(e.target.value)}
                                placeholder={typeMeta.placeholder}
                                className="font-mono"
                                required
                            />
                        </Field>

                        <Field name="currency">
                            <FieldLabel>帳號地區（鎖定貨幣）</FieldLabel>
                            <Select
                                value={currency}
                                onValueChange={(val) =>
                                    setCurrency(typeof val === 'string' && val ? val : 'HKD')
                                }
                                items={REGION_ITEMS}
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {Object.entries(REGION_ITEMS).map(([code, label]) => (
                                        <SelectItem key={code} value={code}>
                                            {label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {hasCurrencyWarning && (
                                <Alert variant="warning" className="mt-2">
                                    <AlertIcon>
                                        <AlertCircle size={16} strokeWidth={1.5} />
                                    </AlertIcon>
                                    <AlertDescription>
                                        此帳號已有關聯訂閱，變更貨幣不會自動換算既有訂閱價格，請確認幣別一致。
                                    </AlertDescription>
                                </Alert>
                            )}
                        </Field>

                        {!isEdit ? (
                            <Field name="balance">
                                <FieldLabel>初始餘額（{currency}）</FieldLabel>
                                <Input
                                    type="number"
                                    step="0.01"
                                    value={balance}
                                    onChange={(e) => setBalance(e.target.value)}
                                    className="font-mono tabular-nums"
                                />
                            </Field>
                        ) : (
                            <Field name="readonly_balance">
                                <FieldLabel>當前餘額</FieldLabel>
                                <div className="flex items-center justify-between rounded-md border border-border bg-background-subtle px-3 py-2">
                                    <span className="font-mono text-sm font-semibold tabular-nums text-foreground-intense">
                                        {formatCurrency(Number.parseFloat(balance) || 0, currency)}
                                    </span>
                                    <span className="text-xs text-foreground-muted">
                                        請使用「調整餘額」變更
                                    </span>
                                </div>
                                <FieldDescription>
                                    為確保帳務可追溯，帳號設定表單不允許直接修改餘額。
                                </FieldDescription>
                            </Field>
                        )}
                    </DialogBody>

                    <DialogFooter>
                        <DialogClose
                            render={
                                <Button type="button" variant="outline" disabled={submitting}>
                                    取消
                                </Button>
                            }
                        />
                        <Button type="submit" variant="primary" disabled={submitting}>
                            {submitting && <Spinner currentColor data-icon="start" />}
                            {isEdit ? '儲存變更' : '建立帳號'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
