import { useMemo, useState } from 'react';
import useSWR from 'swr';
import { ArrowRight, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@appica/ui-react/alert-dialog';
import { Badge } from '@appica/ui-react/badge';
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
import { Loader } from '@appica/ui-react/loader';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@appica/ui-react/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@appica/ui-react/table';
import { api } from '@/lib/api';
import { REGION_NAMES, formatCurrency, getRegionLabel } from '@/lib/currency';
import { notify } from '@/lib/toast';

interface Service {
  id: string;
  name: string;
  base_price: number;
  currency: string;
  cycle: 'monthly' | 'yearly';
  next_price: number | null;
  effective_date: string | null;
}

const ALL_CURRENCIES = '__all__';
const CURRENCY_ITEMS: Record<string, string> = Object.fromEntries(
  Object.entries(REGION_NAMES).map(([code, name]) => [code, `${name}（${code}）`])
);
const CURRENCY_FILTER_ITEMS: Record<string, string> = { [ALL_CURRENCIES]: '全部地區幣別', ...CURRENCY_ITEMS };
const CYCLE_ITEMS: Record<string, string> = { monthly: '每月（Monthly）', yearly: '每年（Yearly）' };

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  return Number.isNaN(d.getTime())
    ? dateStr
    : d.toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

function ServiceFormContent({ editing, onClose, onSaved }: { editing: Service | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(editing?.name || '');
  const [basePrice, setBasePrice] = useState(editing ? String(editing.base_price) : '');
  const [currency, setCurrency] = useState(editing?.currency || 'HKD');
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>(editing?.cycle || 'monthly');
  const [nextPrice, setNextPrice] = useState(editing?.next_price != null ? String(editing.next_price) : '');
  const [effectiveDate, setEffectiveDate] = useState(editing?.effective_date?.split('T')[0] || '');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const parsedBase = parseFloat(basePrice);
    if (!trimmedName || !Number.isFinite(parsedBase) || parsedBase <= 0) {
      notify.error('輸入資料有誤', '請輸入服務名稱與大於 0 的基準價格');
      return;
    }
    const parsedNext = nextPrice.trim() ? parseFloat(nextPrice) : null;
    if (nextPrice.trim() && (!Number.isFinite(parsedNext) || (parsedNext ?? 0) <= 0)) {
      notify.error('調價金額無效', '預設調價金額必須為大於 0 的數字');
      return;
    }

    const payload = {
      ...(editing ? { id: editing.id } : {}),
      name: trimmedName,
      base_price: parsedBase,
      currency,
      cycle,
      next_price: parsedNext,
      effective_date: effectiveDate.trim() || null,
    };

    setSubmitting(true);
    try {
      await (editing ? api.updateService(payload) : api.createService(payload));
      notify.success(editing ? '服務定價已更新' : '服務已建立', trimmedName);
      await onSaved();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
      <DialogBody className="max-h-[75vh] space-y-4 overflow-y-auto">
        <Field name="name">
          <FieldLabel>服務名稱</FieldLabel>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：YouTube Premium 家庭方案" required />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field name="currency">
            <FieldLabel>地區幣別</FieldLabel>
            <Select value={currency} onValueChange={(val) => { if (typeof val === 'string' && val) setCurrency(val); }} items={CURRENCY_ITEMS}>
              <SelectTrigger><SelectValue placeholder="選擇幣別" /></SelectTrigger>
              <SelectContent>
                {Object.entries(CURRENCY_ITEMS).map(([code, label]) => <SelectItem key={code} value={code}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>

          <Field name="cycle">
            <FieldLabel>計費週期</FieldLabel>
            <Select value={cycle} onValueChange={(val) => { if (val === 'monthly' || val === 'yearly') setCycle(val); }} items={CYCLE_ITEMS}>
              <SelectTrigger><SelectValue placeholder="選擇週期" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="monthly">每月（Monthly）</SelectItem>
                <SelectItem value="yearly">每年（Yearly）</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>

        <Field name="base_price">
          <FieldLabel>基準價格（{currency}）</FieldLabel>
          <Input type="number" step="0.01" min="0.01" value={basePrice} onChange={(e) => setBasePrice(e.target.value)} placeholder="0.00" required className="font-mono tabular-nums" />
          <FieldDescription>必須為大於 0 的金額。</FieldDescription>
        </Field>

        <div className="space-y-3 rounded-lg border border-border bg-background-subtle p-4">
          <div>
            <p className="text-xs font-semibold text-foreground-intense">預設調價範本（選填）</p>
            <p className="mt-0.5 text-xs text-foreground-muted">僅作為日後新增訂閱時的預設繼承值，不會覆寫已存在訂閱的調價排程。</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field name="next_price">
              <FieldLabel>新價格（{currency}）</FieldLabel>
              <Input type="number" step="0.01" min="0.01" value={nextPrice} onChange={(e) => setNextPrice(e.target.value)} placeholder="留空代表無預定調價" className="font-mono tabular-nums" />
            </Field>
            <Field name="effective_date">
              <FieldLabel>生效日期</FieldLabel>
              <Input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className="font-mono tabular-nums" />
            </Field>
          </div>
        </div>
      </DialogBody>

      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" disabled={submitting}>取消</Button>} />
        <Button type="submit" variant="primary" disabled={submitting || !name.trim() || !basePrice}>
          {submitting ? '儲存中...' : editing ? '儲存變更' : '建立服務'}
        </Button>
      </DialogFooter>
    </form>
  );
}

export default function Services() {
  const { data: services, mutate } = useSWR<Service[]>('services', api.getServices);
  const [searchQuery, setSearchQuery] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState(ALL_CURRENCIES);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Service | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredServices = useMemo(() => {
    if (!services) return [];
    const q = searchQuery.trim().toLowerCase();
    return services.filter((s) => {
      if (currencyFilter !== ALL_CURRENCIES && s.currency !== currencyFilter) return false;
      return !q || s.name.toLowerCase().includes(q) || s.currency.toLowerCase().includes(q);
    });
  }, [services, searchQuery, currencyFilter]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteService(deleteTarget.id);
      await mutate();
      notify.success('服務已刪除', deleteTarget.name);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground-intense">服務與定價管理</h1>
          <p className="text-sm text-foreground-muted">維護訂閱服務的基準價格與預設調價範本，供新增帳號訂閱時自動繼承。</p>
        </div>
        <Button variant="primary" size="md" onClick={() => { setEditing(null); setDialogOpen(true); }}>
          <Plus size={16} strokeWidth={1.5} data-icon="start" />
          新增服務
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="w-full sm:max-w-xs">
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜尋服務名稱..."
              aria-label="搜尋服務名稱"
              clearable
              onClear={() => setSearchQuery('')}
              startSlot={<Search size={15} strokeWidth={1.5} className="text-foreground-muted" />}
            />
          </div>
          <div className="w-full sm:w-48">
            <Select value={currencyFilter} onValueChange={(val) => { if (typeof val === 'string' && val) setCurrencyFilter(val); }} items={CURRENCY_FILTER_ITEMS}>
              <SelectTrigger aria-label="篩選幣別"><SelectValue placeholder="全部地區幣別" /></SelectTrigger>
              <SelectContent>
                {Object.entries(CURRENCY_FILTER_ITEMS).map(([code, label]) => <SelectItem key={code} value={code}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <p className="font-mono text-xs text-foreground-muted tabular-nums">顯示 {filteredServices.length} / {services?.length ?? 0} 項服務</p>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-background-subtle">
        {!services ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16">
            <Loader aria-label="讀取服務定價資料" className="w-40" />
            <p className="text-xs text-foreground-muted">讀取服務列表中</p>
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground-intense">
              {searchQuery || currencyFilter !== ALL_CURRENCIES ? '沒有符合條件的服務項目' : '尚未建立任何服務定價'}
            </p>
            <p className="mt-1 text-xs text-foreground-muted">
              {searchQuery || currencyFilter !== ALL_CURRENCIES ? '請調整搜尋條件或清除篩選。' : '點擊右上角「新增服務」建立第一筆訂閱服務定價。'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table size="md" hoverableRows>
              <TableHeader>
                <TableRow>
                  <TableHead>服務名稱</TableHead>
                  <TableHead>地區幣別</TableHead>
                  <TableHead>計費週期</TableHead>
                  <TableHead className="text-right">基準價格</TableHead>
                  <TableHead>預設調價範本（供新增訂閱繼承）</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredServices.map((service) => (
                  <TableRow key={service.id}>
                    <TableCell className="font-medium text-foreground-intense">{service.name}</TableCell>
                    <TableCell><Badge variant="outline" size="sm" className="font-mono">{getRegionLabel(service.currency)}</Badge></TableCell>
                    <TableCell><Badge variant="soft" size="sm">{service.cycle === 'yearly' ? '每年' : '每月'}</Badge></TableCell>
                    <TableCell className="text-right font-mono font-semibold text-foreground-intense tabular-nums">
                      {formatCurrency(service.base_price, service.currency)}
                    </TableCell>
                    <TableCell>
                      {service.next_price != null && service.effective_date ? (
                        <div className="inline-flex items-center gap-2 rounded-md border border-warning-soft bg-warning-subtle px-2.5 py-1 text-xs text-foreground">
                          <ArrowRight size={12} strokeWidth={1.5} className="shrink-0 text-warning-emphasis" />
                          <span className="font-mono font-medium tabular-nums">{formatCurrency(service.next_price, service.currency)}</span>
                          <span className="font-mono text-foreground-muted tabular-nums">({formatDate(service.effective_date)} 生效)</span>
                        </div>
                      ) : (
                        <span className="text-xs text-foreground-subtle">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" aria-label={`編輯 ${service.name}`} onClick={() => { setEditing(service); setDialogOpen(true); }}>
                          <Pencil size={15} strokeWidth={1.5} />
                        </Button>
                        <Button variant="ghost" size="icon-sm" aria-label={`刪除 ${service.name}`} className="text-foreground-muted hover:text-error-emphasis" onClick={() => setDeleteTarget(service)}>
                          <Trash2 size={15} strokeWidth={1.5} />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) setEditing(null); }}>
        <DialogContent frame={false} closeLabel="關閉對話框" className="w-full max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{editing ? '編輯服務定價' : '新增訂閱服務'}</DialogTitle>
            <DialogDescription>設定服務的基準計價幣別與週期，調價範本僅作為新增訂閱時的預設值。</DialogDescription>
          </DialogHeader>
          {dialogOpen && (
            <ServiceFormContent key={editing?.id || 'new'} editing={editing} onClose={() => { setDialogOpen(false); setEditing(null); }} onSaved={async () => { await mutate(); }} />
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => { if (!open && !deleting) setDeleteTarget(null); }}>
        <AlertDialogContent frame={false}>
          <AlertDialogHeader>
            <AlertDialogTitle>確定刪除此服務定價？</AlertDialogTitle>
            <AlertDialogDescription>即將刪除「{deleteTarget?.name}」。若仍有帳號訂閱使用此服務，後端將拒絕刪除並提示先移除關聯訂閱。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogBody />
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" disabled={deleting}>取消</Button>} />
            <Button variant="destructive" disabled={deleting} onClick={handleConfirmDelete}>
              {deleting ? '刪除中...' : '確認刪除'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
