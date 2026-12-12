import { useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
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
import { Textarea } from '@appica/ui-react/textarea';
import { Button } from '@appica/ui-react/button';
import { Badge } from '@appica/ui-react/badge';
import { Spinner } from '@appica/ui-react/spinner';
import { formatCurrency } from '@/lib/currency';

export interface BalanceAdjustAccount {
    id: string;
    apple_id?: string | null;
    balance: number;
    currency?: string | null;
}

export interface BalanceAdjustDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    account: BalanceAdjustAccount | null;
    onConfirm: (
        accountId: string,
        data: { adjustment_amount: number; reason: string; operator: string }
    ) => Promise<void>;
}

export function BalanceAdjustDialog({
    open,
    onOpenChange,
    account,
    onConfirm,
}: BalanceAdjustDialogProps) {
    const [adjustmentAmount, setAdjustmentAmount] = useState('');
    const [reason, setReason] = useState('');
    const [operator, setOperator] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const resetForm = () => {
        setAdjustmentAmount('');
        setReason('');
        setOperator('');
        setIsSubmitting(false);
    };

    const handleOpenChange = (nextOpen: boolean) => {
        if (!nextOpen) {
            resetForm();
        }
        onOpenChange(nextOpen);
    };

    const currency = account?.currency || 'HKD';
    const parsedAmount = Number.parseFloat(adjustmentAmount);
    const hasValidAmount =
        adjustmentAmount.trim() !== '' &&
        !Number.isNaN(parsedAmount) &&
        Number.isFinite(parsedAmount);
    const currentBalance = account ? Number(account.balance) || 0 : 0;
    const newBalance = currentBalance + (hasValidAmount ? parsedAmount : 0);

    const isValid =
        Boolean(account) &&
        hasValidAmount &&
        parsedAmount !== 0 &&
        reason.trim().length > 0 &&
        operator.trim().length > 0;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!account || !isValid || isSubmitting) return;

        setIsSubmitting(true);
        try {
            await onConfirm(account.id, {
                adjustment_amount: parsedAmount,
                reason: reason.trim(),
                operator: operator.trim(),
            });
            resetForm();
            onOpenChange(false);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent frame={false} className="w-full max-w-[448px]" closeLabel="關閉對話框">
                <DialogHeader>
                    <DialogTitle>調整帳號餘額</DialogTitle>
                    <DialogDescription>
                        手動調帳將同步寫入收支明細與稽核紀錄，保留完整帳務軌跡。
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
                    <DialogBody className="max-h-[75vh] space-y-4 overflow-y-auto">
                        {/* 帳號與當前餘額摘要 */}
                        <div className="space-y-2.5 rounded-lg border border-border bg-background-subtle p-3.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="text-foreground-muted">目標帳號</span>
                                <span className="truncate font-mono font-medium text-foreground-intense">
                                    {account?.apple_id || '-'}
                                </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 border-t border-border-muted pt-2.5">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs text-foreground-muted">當前餘額</span>
                                    <Badge variant="outline" size="xs">
                                        <span className="font-mono tabular-nums">{currency}</span>
                                    </Badge>
                                </div>
                                <span className="font-mono text-lg font-semibold tabular-nums text-foreground-intense">
                                    {formatCurrency(currentBalance, currency)}
                                </span>
                            </div>
                        </div>

                        {/* 調整金額 */}
                        <Field name="adjustment_amount">
                            <FieldLabel>調整金額（{currency}）</FieldLabel>
                            <Input
                                type="number"
                                step="0.01"
                                value={adjustmentAmount}
                                onChange={(e) => setAdjustmentAmount(e.target.value)}
                                placeholder="正數增加，負數減少（例如 50 或 -25.5）"
                                className="font-mono tabular-nums"
                                required
                                autoFocus
                            />
                            <FieldDescription>
                                輸入正數表示調增餘額，輸入負數表示調減餘額（不可為 0）。
                            </FieldDescription>
                        </Field>

                        {/* 調整後餘額即時預覽 */}
                        {hasValidAmount && (
                            <div className="flex items-center justify-between rounded-lg border border-border bg-background-muted px-3.5 py-2.5">
                                <span className="text-xs font-medium text-foreground-muted">
                                    調整後預估餘額
                                </span>
                                <div className="flex items-center gap-1.5">
                                    {parsedAmount !== 0 &&
                                        (parsedAmount > 0 ? (
                                            <TrendingUp
                                                size={14}
                                                strokeWidth={1.5}
                                                className="text-success-emphasis"
                                            />
                                        ) : (
                                            <TrendingDown
                                                size={14}
                                                strokeWidth={1.5}
                                                className="text-error-emphasis"
                                            />
                                        ))}
                                    <span
                                        className={`font-mono text-base font-semibold tabular-nums ${
                                            newBalance >= 0
                                                ? 'text-success-emphasis'
                                                : 'text-error-emphasis'
                                        }`}
                                    >
                                        {formatCurrency(newBalance, currency)}
                                    </span>
                                </div>
                            </div>
                        )}

                        {/* 調整原因 */}
                        <Field name="reason">
                            <FieldLabel>調整原因</FieldLabel>
                            <Textarea
                                rows={2}
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="例如：人工盤點校正、禮品卡差額補償、退款沖銷"
                                required
                            />
                        </Field>

                        {/* 操作人 */}
                        <Field name="operator">
                            <FieldLabel>操作人</FieldLabel>
                            <Input
                                value={operator}
                                onChange={(e) => setOperator(e.target.value)}
                                placeholder="請輸入操作人員名稱"
                                required
                            />
                        </Field>
                    </DialogBody>

                    <DialogFooter>
                        <DialogClose
                            render={
                                <Button type="button" variant="outline" disabled={isSubmitting}>
                                    取消
                                </Button>
                            }
                        />
                        <Button
                            type="submit"
                            variant="primary"
                            disabled={!isValid || isSubmitting}
                        >
                            {isSubmitting && <Spinner currentColor data-icon="start" />}
                            {isSubmitting ? '處理中' : '確認調整'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
