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
import { Checkbox } from '@appica/ui-react/checkbox';
import { ScrollArea } from '@appica/ui-react/scroll-area';
import { Button } from '@appica/ui-react/button';
import { Spinner } from '@appica/ui-react/spinner';
import { Badge } from '@appica/ui-react/badge';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';

interface SubscriptionOption {
  id: string;
  service_name: string;
  apple_id: string;
  service_account?: string | null;
  telegram_group_id: string | null;
  telegram_group_name: string | null;
}

interface AccountWithSubscriptions {
  id: string;
  apple_id: string;
  subscriptions?: Array<{
    id: string;
    service_name: string;
    service_account?: string | null;
    telegram_group_id: string | null;
    telegram_group_name: string | null;
  }>;
}

interface ManageGroupSubscriptionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  groupName: string;
  onSaved: () => void;
}

export default function ManageGroupSubscriptionsDialog({
  open,
  onOpenChange,
  groupId,
  groupName,
  onSaved,
}: ManageGroupSubscriptionsDialogProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [accounts, setAccounts] = useState<AccountWithSubscriptions[]>([]);
  // subscription_id -> 目前勾選狀態（初始值代表該訂閱目前是否屬於此群組）
  const [checkedState, setCheckedState] = useState<Record<string, boolean>>({});
  const [initialState, setInitialState] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setLoading(true);
    api
      .getAccounts()
      .then((data: AccountWithSubscriptions[]) => {
        if (cancelled) return;
        setAccounts(data);
        const initial: Record<string, boolean> = {};
        for (const acc of data) {
          for (const sub of acc.subscriptions || []) {
            initial[sub.id] = sub.telegram_group_id === groupId;
          }
        }
        setCheckedState(initial);
        setInitialState(initial);
      })
      .catch((error) => console.error('Failed to load accounts:', error))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, groupId]);

  const handleSave = async () => {
    const changedIds = Object.keys(checkedState).filter(
      (id) => checkedState[id] !== initialState[id]
    );
    if (changedIds.length === 0) {
      onOpenChange(false);
      return;
    }

    setSaving(true);
    try {
      await Promise.all(
        changedIds.map((subId) =>
          api.updateSubscription(subId, {
            telegram_group_id: checkedState[subId] ? groupId : null,
          })
        )
      );
      notify.success('已更新關聯訂閱', `已異動 ${changedIds.length} 筆訂閱的群組關聯`);
      onOpenChange(false);
      onSaved();
    } catch (error) {
      console.error('Failed to update subscription group links:', error);
    } finally {
      setSaving(false);
    }
  };

  const subscriptionOptions: SubscriptionOption[] = accounts.flatMap((acc) =>
    (acc.subscriptions || []).map((sub) => ({
      id: sub.id,
      service_name: sub.service_name,
      apple_id: acc.apple_id,
      service_account: sub.service_account,
      telegram_group_id: sub.telegram_group_id,
      telegram_group_name: sub.telegram_group_name,
    }))
  );

  const selectedCount = Object.values(checkedState).filter(Boolean).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent frame={false} className="w-full max-w-[512px]">
        <DialogHeader>
          <DialogTitle>管理關聯訂閱</DialogTitle>
          <DialogDescription>
            勾選要納入「{groupName}」收款統計與催繳通知的訂閱項目（已選{' '}
            <span className="font-mono tabular-nums font-medium text-foreground">
              {selectedCount}
            </span>{' '}
            筆）。
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Spinner />
            </div>
          ) : subscriptionOptions.length === 0 ? (
            <div className="rounded-lg border border-border bg-background-subtle p-6 text-center text-sm text-foreground-muted">
              目前沒有任何訂閱項目，請先於「訂閱關係對應」頁面新增訂閱。
            </div>
          ) : (
            <ScrollArea className="max-h-96 pr-2" scrollbarVisibility="auto">
              <div className="flex flex-col gap-2">
                {subscriptionOptions.map((sub) => {
                  const belongsToOther =
                    Boolean(sub.telegram_group_id) && sub.telegram_group_id !== groupId;
                  const checked = checkedState[sub.id] || false;

                  return (
                    <label
                      key={sub.id}
                      className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-background-subtle p-3 transition-colors hover:bg-background-muted"
                    >
                      <Checkbox
                        className="mt-0.5"
                        checked={checked}
                        onCheckedChange={(next) =>
                          setCheckedState((prev) => ({ ...prev, [sub.id]: next }))
                        }
                      />
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-medium text-foreground-intense">
                            {sub.apple_id}
                          </span>
                          <Badge variant="outline" size="xs">
                            {sub.service_name}
                          </Badge>
                          {sub.service_account && (
                            <span className="font-mono text-xs text-foreground-muted">
                              {sub.service_account}
                            </span>
                          )}
                        </div>
                        {belongsToOther && (
                          <span className="text-xs text-warning-emphasis">
                            目前歸屬於「{sub.telegram_group_name || '其他群組'}」，勾選後將改為歸屬此群組。
                          </span>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>
            </ScrollArea>
          )}
        </DialogBody>

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" disabled={saving}>取消</Button>} />
          <Button type="button" onClick={handleSave} disabled={loading || saving}>
            {saving && <Spinner currentColor data-icon="start" />}
            儲存變更
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
