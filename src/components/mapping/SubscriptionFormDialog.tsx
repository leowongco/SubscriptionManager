import { useMemo, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Alert, AlertDescription, AlertIcon, AlertTitle } from '@appica/ui-react/alert';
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
import { formatCurrency, getRegionLabel } from '@/lib/currency';
import type {
  MappingAccount,
  MappingService,
  MappingSubscription,
  MappingTelegramGroup,
} from './AccountMappingCard';

interface SubscriptionFormPayload {
  id?: string;
  account_id: string;
  service_id: string;
  group_name: string;
  telegram_group_id: string | null;
  service_account: string | null;
  start_date: string;
  next_price: number | null;
  effective_date: string | null;
}

interface SubscriptionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: MappingAccount | null;
  editingSubscription: MappingSubscription | null;
  services: MappingService[];
  telegramGroups: MappingTelegramGroup[];
  onSubmit: (payload: SubscriptionFormPayload) => Promise<void>;
}

const NO_GROUP_SENTINEL = '__none__';

function getTodayString(): string {
  return new Date().toISOString().split('T')[0];
}

function SubscriptionFormContent({
  account,
  editingSubscription,
  services,
  telegramGroups,
  onOpenChange,
  onSubmit,
}: Omit<SubscriptionFormDialogProps, 'open'>) {
  const [serviceId, setServiceId] = useState(editingSubscription?.service_id || '');
  const [groupName, setGroupName] = useState(editingSubscription?.group_name || '');
  const [telegramGroupId, setTelegramGroupId] = useState(
    editingSubscription?.telegram_group_id || NO_GROUP_SENTINEL
  );
  const [serviceAccount, setServiceAccount] = useState(
    editingSubscription?.service_account || ''
  );
  const [startDate, setStartDate] = useState(
    editingSubscription?.start_date?.split('T')[0] || getTodayString()
  );
  const [nextPrice, setNextPrice] = useState(
    editingSubscription?.next_price != null ? String(editingSubscription.next_price) : ''
  );
  const [effectiveDate, setEffectiveDate] = useState(
    editingSubscription?.effective_date?.split('T')[0] || ''
  );
  const [submitting, setSubmitting] = useState(false);

  const accountCurrency = account?.currency || 'HKD';
  const isEditing = Boolean(editingSubscription);

  const compatibleServices = useMemo(
    () => services.filter((s) => s.currency === accountCurrency),
    [services, accountCurrency]
  );

  const serviceItems = useMemo(() => {
    const entries = services.map((s) => {
      const cycleLabel = s.cycle === 'yearly' ? '年' : '月';
      const priceText = formatCurrency(s.base_price, s.currency);
      const mismatchTag = s.currency !== accountCurrency ? `（幣別不符：${s.currency}）` : '';
      return [s.id, `${s.name} · ${priceText}/${cycleLabel}${mismatchTag}`];
    });
    return Object.fromEntries(entries) as Record<string, string>;
  }, [services, accountCurrency]);

  const telegramGroupItems = useMemo(() => {
    const map: Record<string, string> = { [NO_GROUP_SENTINEL]: '不關聯任何群組' };
    for (const g of telegramGroups) map[g.id] = g.name;
    return map;
  }, [telegramGroups]);

  const handleSelectService = (val: unknown) => {
    if (typeof val !== 'string' || !val) return;
    const selected = services.find((s) => s.id === val);
    if (!selected || selected.currency !== accountCurrency) return;
    setServiceId(val);
    // 新增訂閱時預設繼承服務的調價範本，後續可於此訂閱獨立微調
    setNextPrice(selected.next_price != null ? String(selected.next_price) : '');
    setEffectiveDate(selected.effective_date ? selected.effective_date.split('T')[0] : '');
  };

  const selectedService = services.find((s) => s.id === serviceId);
  const isCurrencyMismatch =
    !isEditing && Boolean(selectedService && selectedService.currency !== accountCurrency);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account || !groupName.trim() || !startDate) return;
    if (!isEditing && (!serviceId || isCurrencyMismatch)) return;

    const parsedNextPrice = nextPrice.trim() ? parseFloat(nextPrice) : null;
    setSubmitting(true);
    try {
      await onSubmit({
        ...(editingSubscription ? { id: editingSubscription.id } : {}),
        account_id: account.id,
        service_id: serviceId,
        group_name: groupName.trim(),
        telegram_group_id: telegramGroupId === NO_GROUP_SENTINEL ? null : telegramGroupId,
        service_account: serviceAccount.trim() || null,
        start_date: startDate,
        next_price:
          parsedNextPrice != null && Number.isFinite(parsedNextPrice)
            ? parsedNextPrice
            : null,
        effective_date: effectiveDate.trim() || null,
      });
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
      <DialogBody className="max-h-[75vh] space-y-4 overflow-y-auto">
        {!isEditing && compatibleServices.length === 0 && (
          <Alert variant="warning">
            <AlertIcon>
              <AlertCircle size={16} strokeWidth={1.5} />
            </AlertIcon>
            <AlertTitle>無相容幣別的服務</AlertTitle>
            <AlertDescription>
              目前沒有 {getRegionLabel(accountCurrency)} 計價的服務，請先前往「服務與定價」建立同幣別服務。
            </AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {isEditing && editingSubscription ? (
            <div className="space-y-1.5">
              <span className="text-sm font-medium text-foreground">訂閱服務（唯讀）</span>
              <div className="flex h-9 items-center rounded-md border border-border bg-background-muted px-3 text-sm text-foreground">
                <span className="truncate">
                  {editingSubscription.service_name}（
                  <span className="font-mono tabular-nums">
                    {formatCurrency(editingSubscription.base_price, editingSubscription.currency)}
                  </span>
                  /{editingSubscription.cycle === 'yearly' ? '年' : '月'}）
                </span>
              </div>
            </div>
          ) : (
            <Field name="service_id">
              <FieldLabel>選擇訂閱服務</FieldLabel>
              <Select
                value={serviceId || null}
                onValueChange={handleSelectService}
                items={serviceItems}
              >
                <SelectTrigger>
                  <SelectValue placeholder="請選擇同幣別服務" />
                </SelectTrigger>
                <SelectContent>
                  {services.map((s) => (
                    <SelectItem key={s.id} value={s.id} disabled={s.currency !== accountCurrency}>
                      {serviceItems[s.id]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>僅可選擇 {accountCurrency} 計價的服務。</FieldDescription>
            </Field>
          )}

          <Field name="group_name">
            <FieldLabel>分組名稱</FieldLabel>
            <Input
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="例如：家庭方案 A 組"
              required
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field name="telegram_group_id">
            <FieldLabel>Telegram 收款群組（選填）</FieldLabel>
            <Select
              value={telegramGroupId}
              onValueChange={(val) => {
                if (typeof val === 'string' && val) setTelegramGroupId(val);
              }}
              items={telegramGroupItems}
            >
              <SelectTrigger>
                <SelectValue placeholder="不關聯任何群組" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_GROUP_SENTINEL}>不關聯任何群組</SelectItem>
                {telegramGroups.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldDescription>關聯後成員將出現在該群組收款週期中。</FieldDescription>
          </Field>

          <Field name="start_date">
            <FieldLabel>扣款起始日</FieldLabel>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
              className="font-mono tabular-nums"
            />
          </Field>
        </div>

        <Field name="service_account">
          <FieldLabel>服務登入帳號（選填）</FieldLabel>
          <Input
            value={serviceAccount}
            onChange={(e) => setServiceAccount(e.target.value)}
            placeholder="與付款帳號不同時填寫，例如實際登入 Email"
            className="font-mono"
          />
        </Field>

        <div className="space-y-3 rounded-lg border border-border bg-background-subtle p-4">
          <div>
            <p className="text-xs font-semibold text-foreground-intense">
              此筆訂閱獨立調價排程（選填）
            </p>
            <p className="mt-0.5 text-xs text-foreground-muted">
              僅套用於這筆訂閱，不影響「服務與定價」預設範本或其他帳號。
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field name="next_price">
              <FieldLabel>調價後金額（{accountCurrency}）</FieldLabel>
              <Input
                type="number"
                step="0.01"
                value={nextPrice}
                onChange={(e) => setNextPrice(e.target.value)}
                placeholder="留空代表無調價"
                className="font-mono tabular-nums"
              />
            </Field>
            <Field name="effective_date">
              <FieldLabel>調價生效日</FieldLabel>
              <Input
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="font-mono tabular-nums"
              />
            </Field>
          </div>
        </div>
      </DialogBody>

      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" disabled={submitting}>取消</Button>} />
        <Button
          type="submit"
          variant="primary"
          disabled={
            submitting ||
            !groupName.trim() ||
            !startDate ||
            (!isEditing && (!serviceId || isCurrencyMismatch))
          }
        >
          {submitting ? '儲存中...' : isEditing ? '儲存變更' : '加入訂閱'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function SubscriptionFormDialog({
  open,
  onOpenChange,
  account,
  editingSubscription,
  services,
  telegramGroups,
  onSubmit,
}: SubscriptionFormDialogProps) {
  const accountCurrency = account?.currency || 'HKD';
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent frame={false} closeLabel="關閉對話框" className="w-full max-w-[540px]">
        <DialogHeader>
          <DialogTitle>{editingSubscription ? '編輯訂閱設定' : '新增帳號訂閱'}</DialogTitle>
          <DialogDescription>
            付款帳號：<span className="font-mono text-foreground">{account?.apple_id || '-'}</span>（
            {getRegionLabel(accountCurrency)}）
          </DialogDescription>
        </DialogHeader>
        {open && (
          <SubscriptionFormContent
            key={`${account?.id || 'none'}-${editingSubscription?.id || 'new'}`}
            account={account}
            editingSubscription={editingSubscription}
            services={services}
            telegramGroups={telegramGroups}
            onOpenChange={onOpenChange}
            onSubmit={onSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
