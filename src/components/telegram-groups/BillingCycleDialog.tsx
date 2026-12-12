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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@appica/ui-react/select';
import { Button } from '@appica/ui-react/button';
import { Spinner } from '@appica/ui-react/spinner';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import type { BillingCycle } from '../../types/telegram-groups';

interface BillingCycleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  groupStartDate: string;
  billingCycleType: 'monthly' | 'biannually' | 'yearly';
  existingCycles?: BillingCycle[];
  editingCycle?: BillingCycle | null;
  onSaved: () => void;
}

const CYCLE_STATUS_ITEMS = {
  active: '進行中',
  completed: '已完成',
  refunded: '已退款',
};

function addDays(dateStr: string, days: number): string {
  const date = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
}

function computeEndDate(
  startDateStr: string,
  cycleType: 'monthly' | 'biannually' | 'yearly'
): string {
  const date = new Date(`${startDateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return startDateStr;
  const months = cycleType === 'monthly' ? 1 : cycleType === 'biannually' ? 6 : 12;
  date.setMonth(date.getMonth() + months);
  date.setDate(date.getDate() - 1);
  return date.toISOString().split('T')[0];
}

export default function BillingCycleDialog({
  open,
  onOpenChange,
  groupId,
  groupStartDate,
  billingCycleType,
  existingCycles = [],
  editingCycle,
  onSaved,
}: BillingCycleDialogProps) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [amountPerMember, setAmountPerMember] = useState('');
  const [status, setStatus] = useState<'active' | 'completed' | 'refunded'>('active');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);

    if (editingCycle) {
      setStartDate(editingCycle.start_date.split('T')[0]);
      setEndDate(editingCycle.end_date.split('T')[0]);
      setAmountPerMember(String(editingCycle.amount_per_member));
      setStatus(editingCycle.status);
      return;
    }

    // 新增模式：若有既有週期，從最新一期的結束日隔天開始；否則使用群組錨點日期
    const sorted = [...existingCycles].sort((a, b) =>
      b.end_date.localeCompare(a.end_date)
    );
    const defaultStart = sorted.length > 0
      ? addDays(sorted[0].end_date.split('T')[0], 1)
      : groupStartDate.split('T')[0];
    setStartDate(defaultStart);
    setEndDate(computeEndDate(defaultStart, billingCycleType));
    setAmountPerMember(
      sorted.length > 0 && sorted[0].amount_per_member > 0
        ? String(sorted[0].amount_per_member)
        : ''
    );
    setStatus('active');
  }, [open, editingCycle, existingCycles, groupStartDate, billingCycleType]);

  const handleSubmit = async () => {
    setErrorMessage(null);
    if (!startDate || !endDate) {
      setErrorMessage('請填寫開始日期與結束日期。');
      return;
    }
    if (endDate < startDate) {
      setErrorMessage('結束日期不可早於開始日期。');
      return;
    }
    const parsedAmount = Number(amountPerMember);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage('每人應繳金額必須大於 0。');
      return;
    }

    setSaving(true);
    try {
      if (editingCycle) {
        await api.updateBillingCycle(editingCycle.id, {
          start_date: startDate,
          end_date: endDate,
          amount_per_member: parsedAmount,
          status,
        });
        notify.success('已更新帳單週期', `${startDate} ~ ${endDate}`);
      } else {
        const created = await api.createBillingCycle({
          telegram_group_id: groupId,
          start_date: startDate,
          end_date: endDate,
          amount_per_member: parsedAmount,
        });
        const countText =
          typeof created?.member_count === 'number'
            ? `已為 ${created.member_count} 位成員建立待繳紀錄`
            : '已建立帳單週期';
        notify.success('已建立帳單週期', countText);
      }
      onOpenChange(false);
      onSaved();
    } catch (error) {
      console.error('Failed to save billing cycle:', error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent frame={false} className="w-full max-w-[448px]">
        <DialogHeader>
          <DialogTitle>{editingCycle ? '編輯帳單週期' : '新增帳單週期'}</DialogTitle>
          <DialogDescription>
            {editingCycle
              ? '調整帳單區間、每人應繳金額或週期結算狀態。'
              : '建立後將自動為目前群組旗下所有關聯訂閱成員產生待繳紀錄。'}
          </DialogDescription>
        </DialogHeader>

        <Form onFormSubmit={handleSubmit} className="flex min-h-0 flex-col">
          <DialogBody className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto pb-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field name="start_date">
                <FieldLabel>
                  開始日期 <span className="text-error-emphasis">*</span>
                </FieldLabel>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="font-mono tabular-nums"
                  required
                />
                <FieldError />
              </Field>

              <Field name="end_date">
                <FieldLabel>
                  結束日期 <span className="text-error-emphasis">*</span>
                </FieldLabel>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="font-mono tabular-nums"
                  required
                />
                <FieldError />
              </Field>
            </div>

            <Field name="amount_per_member">
              <FieldLabel>
                每人應繳金額 <span className="text-error-emphasis">*</span>
              </FieldLabel>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={amountPerMember}
                onChange={(e) => setAmountPerMember(e.target.value)}
                placeholder="例如：45.00"
                className="font-mono tabular-nums"
                required
              />
              <FieldDescription>
                以群組收款計費基準填寫每位成員本期需分攤的金額。
              </FieldDescription>
              <FieldError />
            </Field>

            {editingCycle && (
              <Field name="status">
                <FieldLabel>週期狀態</FieldLabel>
                <Select
                  value={status}
                  onValueChange={(value) => {
                    if (value === 'active' || value === 'completed' || value === 'refunded') {
                      setStatus(value);
                    }
                  }}
                  items={CYCLE_STATUS_ITEMS}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">進行中</SelectItem>
                    <SelectItem value="completed">已完成</SelectItem>
                    <SelectItem value="refunded">已退款</SelectItem>
                  </SelectContent>
                </Select>
                <FieldDescription>
                  標記為「已完成」後將鎖定成員付款狀態，避免誤改歷史帳務。
                </FieldDescription>
              </Field>
            )}

            {errorMessage && (
              <p className="rounded-md border border-error-soft bg-error-subtle px-3 py-2 text-xs text-error-emphasis">
                {errorMessage}
              </p>
            )}
          </DialogBody>

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" disabled={saving}>取消</Button>} />
            <Button type="submit" disabled={saving}>
              {saving && <Spinner currentColor data-icon="start" />}
              {editingCycle ? '儲存變更' : '建立週期'}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
