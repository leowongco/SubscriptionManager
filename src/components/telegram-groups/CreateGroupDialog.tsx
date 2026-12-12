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
import { Textarea } from '@appica/ui-react/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@appica/ui-react/select';
import { Button } from '@appica/ui-react/button';
import { Spinner } from '@appica/ui-react/spinner';
import type { CreateGroupRequest } from '../../types/telegram-groups';

interface CreateGroupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: CreateGroupRequest) => Promise<void>;
  editingGroup?: {
    id: string;
    name: string;
    telegram_link: string | null;
    start_date: string;
    billing_cycle_type: 'monthly' | 'biannually' | 'yearly';
    chat_id?: string | null;
    notes: string | null;
  } | null;
}

const CYCLE_ITEMS = {
  monthly: '每月',
  biannually: '每半年',
  yearly: '每年',
};

function getTodayString() {
  return new Date().toISOString().split('T')[0];
}

export default function CreateGroupDialog({
  open,
  onOpenChange,
  onSubmit,
  editingGroup,
}: CreateGroupDialogProps) {
  const [name, setName] = useState('');
  const [telegramLink, setTelegramLink] = useState('');
  const [startDate, setStartDate] = useState(getTodayString());
  const [billingCycleType, setBillingCycleType] = useState<'monthly' | 'biannually' | 'yearly'>('monthly');
  const [chatId, setChatId] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);

  // 每次開啟或切換編輯對象時重置／同步表單，避免殘留上次輸入內容
  useEffect(() => {
    if (!open) return;
    setName(editingGroup?.name ?? '');
    setTelegramLink(editingGroup?.telegram_link ?? '');
    setStartDate(
      editingGroup?.start_date ? editingGroup.start_date.split('T')[0] : getTodayString()
    );
    setBillingCycleType(editingGroup?.billing_cycle_type ?? 'monthly');
    setChatId(editingGroup?.chat_id ?? '');
    setNotes(editingGroup?.notes ?? '');
  }, [open, editingGroup]);

  const handleFormSubmit = async () => {
    if (!name.trim() || !startDate) return;

    setLoading(true);
    try {
      await onSubmit({
        name: name.trim(),
        // 明確傳送空字串（而非 undefined），讓後端 PUT 能正確清空已設定的選填欄位
        telegram_link: telegramLink.trim(),
        start_date: startDate,
        billing_cycle_type: billingCycleType,
        chat_id: chatId.trim(),
        notes: notes.trim(),
      });
      onOpenChange(false);
    } catch (error) {
      console.error('Submit group error:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent frame={false} className="w-full max-w-[512px]">
        <DialogHeader>
          <DialogTitle>{editingGroup ? '編輯群組' : '新增 Telegram 群組'}</DialogTitle>
          <DialogDescription>
            設定群組收款週期錨點日與推播識別，管理員可隨時更新或清空選填欄位。
          </DialogDescription>
        </DialogHeader>

        <Form onFormSubmit={handleFormSubmit} className="flex min-h-0 flex-col">
          <DialogBody className="flex max-h-[75vh] flex-col gap-4 overflow-y-auto pb-2">
            <Field name="name">
              <FieldLabel>
                群組名稱 <span className="text-error-emphasis">*</span>
              </FieldLabel>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：YouTube 家庭共享群"
                required
              />
              <FieldError />
            </Field>

            <Field name="telegram_link">
              <FieldLabel>Telegram 群組連結</FieldLabel>
              <Input
                type="url"
                value={telegramLink}
                onChange={(e) => setTelegramLink(e.target.value)}
                placeholder="https://t.me/your-group"
                clearable
                onClear={() => setTelegramLink('')}
              />
              <FieldError />
            </Field>

            <Field name="chat_id">
              <FieldLabel>Telegram 群組 Chat ID</FieldLabel>
              <Input
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="例如：-1001234567890"
                className="font-mono tabular-nums"
                clearable
                onClear={() => setChatId('')}
              />
              <FieldDescription>
                填寫後系統會將整批繳費提醒直接發送至群組聊天室。可將 Bot 加入群組後，把群組訊息轉發給 @RawDataBot 查詢負數 Chat ID。
              </FieldDescription>
              <FieldError />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field name="start_date">
                <FieldLabel>
                  開始收款日期 <span className="text-error-emphasis">*</span>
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

              <Field name="billing_cycle_type">
                <FieldLabel>
                  計費週期 <span className="text-error-emphasis">*</span>
                </FieldLabel>
                <Select
                  value={billingCycleType}
                  onValueChange={(value) => {
                    if (value === 'monthly' || value === 'biannually' || value === 'yearly') {
                      setBillingCycleType(value);
                    }
                  }}
                  items={CYCLE_ITEMS}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">每月</SelectItem>
                    <SelectItem value="biannually">每半年</SelectItem>
                    <SelectItem value="yearly">每年</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <p className="text-xs leading-relaxed text-foreground-muted">
              「開始收款日期」為首次收款的基準錨點，往後週期皆依此日期向後推算。
            </p>

            <Field name="notes">
              <FieldLabel>備註</FieldLabel>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="選填備註（例如收款帳戶或分攤規則）"
                rows={2}
              />
            </Field>
          </DialogBody>

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" disabled={loading}>取消</Button>} />
            <Button type="submit" disabled={loading || !name.trim() || !startDate}>
              {loading && <Spinner currentColor data-icon="start" />}
              {editingGroup ? '儲存變更' : '新增群組'}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
