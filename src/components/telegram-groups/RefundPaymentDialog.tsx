import { useEffect, useState } from 'react';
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
import { Form } from '@appica/ui-react/form';
import { Field, FieldDescription, FieldError, FieldLabel } from '@appica/ui-react/field';
import { Input } from '@appica/ui-react/input';
import { Button } from '@appica/ui-react/button';
import { Spinner } from '@appica/ui-react/spinner';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import type { MemberPayment } from '../../types/telegram-groups';

interface RefundPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment: MemberPayment | null;
  maxAmount?: number;
  onSaved: () => void;
}

export default function RefundPaymentDialog({
  open,
  onOpenChange,
  payment,
  maxAmount,
  onSaved,
}: RefundPaymentDialogProps) {
  const [refundAmount, setRefundAmount] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const upperLimit = maxAmount ?? payment?.amount ?? 0;

  useEffect(() => {
    if (!open || !payment) return;
    setErrorMessage(null);
    setRefundAmount(String(payment.refund_amount ?? payment.amount));
  }, [open, payment]);

  const handleSubmit = async () => {
    if (!payment) return;
    setErrorMessage(null);

    const parsed = Number(refundAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setErrorMessage('退款金額必須大於 0。');
      return;
    }
    if (parsed > upperLimit) {
      setErrorMessage(`退款金額不可超過原繳金額 ${upperLimit.toFixed(2)}。`);
      return;
    }

    setSaving(true);
    try {
      await api.refundMemberPayment({
        member_payment_id: payment.id,
        refund_amount: parsed,
      });
      const targetName = payment.member?.email || payment.member_id;
      notify.success('已登記退款', `已登記「${targetName}」退款 ${parsed.toFixed(2)}`);
      onOpenChange(false);
      onSaved();
    } catch (error) {
      console.error('Failed to refund member payment:', error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent frame={false} className="w-full max-w-[448px]">
        <DialogHeader>
          <DialogTitle>登記成員退款</DialogTitle>
          <DialogDescription>
            為已收款成員記錄退款金額，系統將寫入稽核紀錄並保留付款歷史。
          </DialogDescription>
        </DialogHeader>

        <Form onFormSubmit={handleSubmit} className="flex min-h-0 flex-col">
          <DialogBody className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto pb-2">
            {payment && (
              <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-background-subtle p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-foreground-muted">成員帳號</span>
                  <span className="truncate font-medium text-foreground-intense">
                    {payment.member?.email || payment.member_id}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-foreground-muted">原應繳金額</span>
                  <span className="font-mono tabular-nums font-medium text-foreground-intense">
                    {upperLimit.toFixed(2)}
                  </span>
                </div>
              </div>
            )}

            <Field name="refund_amount">
              <FieldLabel>
                退款金額 <span className="text-error-emphasis">*</span>
              </FieldLabel>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                max={upperLimit > 0 ? upperLimit : undefined}
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
              <FieldDescription>
                上限為該筆週期每人應繳金額（
                <span className="font-mono tabular-nums">{upperLimit.toFixed(2)}</span>）。
              </FieldDescription>
              <FieldError />
            </Field>

            {errorMessage && (
              <p className="rounded-md border border-error-soft bg-error-subtle px-3 py-2 text-xs text-error-emphasis">
                {errorMessage}
              </p>
            )}
          </DialogBody>

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" disabled={saving}>取消</Button>} />
            <Button type="submit" variant="destructive" disabled={saving || !payment}>
              {saving && <Spinner currentColor data-icon="start" />}
              確認退款
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
