import { useState } from 'react';
import { Button } from '@appica/ui-react/button';
import { Checkbox } from '@appica/ui-react/checkbox';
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
import { Field, FieldLabel } from '@appica/ui-react/field';
import { Input } from '@appica/ui-react/input';
import type { MappingMember, MappingSubscription } from './AccountMappingCard';

interface MemberFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subscription: MappingSubscription | null;
  editingMember: MappingMember | null;
  onSubmit: (payload: {
    id?: string;
    subscription_id: string;
    email: string;
    memo: string | null;
    payment_status: number;
  }) => Promise<void>;
}

function MemberFormContent({
  subscription,
  editingMember,
  onOpenChange,
  onSubmit,
}: Omit<MemberFormDialogProps, 'open'>) {
  const [email, setEmail] = useState(editingMember?.email || '');
  const [memo, setMemo] = useState(editingMember?.memo || '');
  const [isPaid, setIsPaid] = useState(Boolean(editingMember?.payment_status));
  const [submitting, setSubmitting] = useState(false);

  const isEditing = Boolean(editingMember);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subscription || !email.trim()) return;

    setSubmitting(true);
    try {
      await onSubmit({
        ...(editingMember ? { id: editingMember.id } : {}),
        subscription_id: subscription.id,
        email: email.trim(),
        memo: memo.trim() || null,
        payment_status: isPaid ? 1 : 0,
      });
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <DialogBody className="space-y-4">
        <Field name="email">
          <FieldLabel>電子郵件 / 成員代號</FieldLabel>
          <Input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="member@example.com"
            required
            className="font-mono"
          />
        </Field>

        <Field name="memo">
          <FieldLabel>備註（選填）</FieldLabel>
          <Input
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="例如：同事、半年繳..."
          />
        </Field>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border bg-background-subtle px-3 py-2.5">
          <Checkbox
            checked={isPaid}
            onCheckedChange={(checked) => setIsPaid(Boolean(checked))}
          />
          <span className="text-sm text-foreground">
            {isEditing ? '目前標記為「已繳費」' : '初始狀態標記為「已繳費」'}
          </span>
        </label>
      </DialogBody>

      <DialogFooter>
        <DialogClose render={<Button variant="outline" disabled={submitting}>取消</Button>} />
        <Button type="submit" variant="primary" disabled={submitting || !email.trim()}>
          {submitting ? '儲存中...' : isEditing ? '儲存變更' : '新增成員'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function MemberFormDialog({
  open,
  onOpenChange,
  subscription,
  editingMember,
  onSubmit,
}: MemberFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent frame={false} closeLabel="關閉對話框" className="w-[420px]">
        <DialogHeader>
          <DialogTitle>{editingMember ? '編輯分攤成員' : '新增分攤成員'}</DialogTitle>
          <DialogDescription>
            訂閱服務：{subscription?.service_name || '-'}（{subscription?.group_name || '-'}）
          </DialogDescription>
        </DialogHeader>
        {open && (
          <MemberFormContent
            key={`${subscription?.id || 'none'}-${editingMember?.id || 'new'}`}
            subscription={subscription}
            editingMember={editingMember}
            onOpenChange={onOpenChange}
            onSubmit={onSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
