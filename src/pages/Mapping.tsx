import { useMemo, useState } from 'react';
import useSWR from 'swr';
import { Plus, Search, Users } from 'lucide-react';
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
import { Button } from '@appica/ui-react/button';
import { Input } from '@appica/ui-react/input';
import { Loader } from '@appica/ui-react/loader';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@appica/ui-react/select';
import { BalanceAdjustDialog } from '@/components/accounts/BalanceAdjustDialog';
import { AccountFormDialog } from '@/components/mapping/AccountFormDialog';
import {
  AccountMappingCard,
  type MappingAccount,
  type MappingMember,
  type MappingService,
  type MappingSubscription,
  type MappingTelegramGroup,
} from '@/components/mapping/AccountMappingCard';
import { MemberFormDialog } from '@/components/mapping/MemberFormDialog';
import { SubscriptionFormDialog } from '@/components/mapping/SubscriptionFormDialog';
import { TelegramBindDialog } from '@/components/mapping/TelegramBindDialog';
import { api } from '@/lib/api';
import { REGION_NAMES } from '@/lib/currency';
import { notify } from '@/lib/toast';

type ConfirmAction =
  | { kind: 'account'; account: MappingAccount }
  | { kind: 'subscription'; sub: MappingSubscription }
  | { kind: 'member'; member: MappingMember }
  | { kind: 'unbind'; member: MappingMember }
  | null;

const ALL_REGIONS = '__all__';
const REGION_FILTER_ITEMS: Record<string, string> = {
  [ALL_REGIONS]: '全部地區幣別',
  ...Object.fromEntries(Object.entries(REGION_NAMES).map(([code, name]) => [code, `${name}（${code}）`])),
};

function getConfirmCopy(action: ConfirmAction) {
  if (!action) return { title: '', description: '', actionLabel: '確認' };
  const copyMap = {
    account: () => ({
      title: '確定移除此儲值帳號？',
      description: `帳號「${(action as { account: MappingAccount }).account.apple_id}」若仍關聯訂閱或收款紀錄將無法刪除；移除後歷史明細亦會一併清除。`,
      actionLabel: '移除帳號',
    }),
    subscription: () => ({
      title: '確定移除此筆訂閱？',
      description: `將從帳號中移除「${(action as { sub: MappingSubscription }).sub.service_name}（${(action as { sub: MappingSubscription }).sub.group_name}）」。若旗下仍有成員，請先移除成員。`,
      actionLabel: '移除訂閱',
    }),
    member: () => ({
      title: '確定移除此位分攤成員？',
      description: `確定要從訂閱中移除「${(action as { member: MappingMember }).member.email}」嗎？此操作無法復原。`,
      actionLabel: '移除成員',
    }),
    unbind: () => ({
      title: '確定解除 Telegram 綁定？',
      description: `解除後「${(action as { member: MappingMember }).member.email}」將不再收到 Bot 私訊催繳通知，之後可重新產生綁定連結。`,
      actionLabel: '解除綁定',
    }),
  };
  return copyMap[action.kind]();
}

export default function Mapping() {
  const { data: accounts, mutate: mutateAccounts } = useSWR<MappingAccount[]>('accounts', api.getAccounts);
  const { data: services = [] } = useSWR<MappingService[]>('services', api.getServices);
  const { data: telegramGroups = [] } = useSWR<MappingTelegramGroup[]>('telegram-groups', api.getTelegramGroups);

  const [searchQuery, setSearchQuery] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState(ALL_REGIONS);
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<MappingAccount | null>(null);
  const [adjustAccount, setAdjustAccount] = useState<MappingAccount | null>(null);
  const [subDialogOpen, setSubDialogOpen] = useState(false);
  const [subDialogAccount, setSubDialogAccount] = useState<MappingAccount | null>(null);
  const [editingSub, setEditingSub] = useState<MappingSubscription | null>(null);
  const [memberDialogOpen, setMemberDialogOpen] = useState(false);
  const [memberDialogSub, setMemberDialogSub] = useState<MappingSubscription | null>(null);
  const [editingMember, setEditingMember] = useState<MappingMember | null>(null);
  const [bindDialogOpen, setBindDialogOpen] = useState(false);
  const [bindTargetMember, setBindTargetMember] = useState<MappingMember | null>(null);
  const [bindUrl, setBindUrl] = useState('');
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const filteredAccounts = useMemo(() => {
    if (!accounts) return [];
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (currencyFilter !== ALL_REGIONS && (acc.currency || 'HKD') !== currencyFilter) return false;
      if (!q) return true;
      if (acc.apple_id.toLowerCase().includes(q)) return true;
      return (acc.subscriptions ?? []).some(
        (sub) =>
          sub.service_name.toLowerCase().includes(q) ||
          sub.group_name.toLowerCase().includes(q) ||
          (sub.service_account && sub.service_account.toLowerCase().includes(q)) ||
          (sub.members ?? []).some((m) => m.email.toLowerCase().includes(q))
      );
    });
  }, [accounts, searchQuery, currencyFilter]);

  const stats = useMemo(() => {
    const list = accounts ?? [];
    let subscriptionCount = 0;
    let unpaidMemberCount = 0;
    for (const acc of list) {
      for (const sub of acc.subscriptions ?? []) {
        subscriptionCount += 1;
        unpaidMemberCount += (sub.members ?? []).filter((m) => !m.payment_status).length;
      }
    }
    return { accountCount: list.length, subscriptionCount, unpaidMemberCount };
  }, [accounts]);

  const handleAccountSubmit = async (payload: { id?: string; apple_id: string; account_type: string; currency: string; balance?: number }) => {
    await (payload.id ? api.updateAccount(payload) : api.createAccount(payload));
    await mutateAccounts();
    notify.success(payload.id ? '帳號資料已更新' : '帳號已建立', payload.apple_id);
  };

  const handleAdjustBalanceConfirm = async (accountId: string, data: { adjustment_amount: number; reason: string; operator: string }) => {
    await api.adjustAccountBalance(accountId, data);
    await mutateAccounts();
    notify.success('餘額調整完成', `已寫入調帳原因「${data.reason}」`);
  };

  const handleSubscriptionSubmit = async (payload: {
    id?: string; account_id: string; service_id: string; group_name: string;
    telegram_group_id: string | null; service_account: string | null;
    start_date: string; next_price: number | null; effective_date: string | null;
  }) => {
    if (payload.id) {
      await api.updateSubscription(payload.id, {
        start_date: payload.start_date, group_name: payload.group_name, telegram_group_id: payload.telegram_group_id,
        service_account: payload.service_account, next_price: payload.next_price, effective_date: payload.effective_date,
      });
    } else {
      await api.addSubscription(payload);
    }
    await mutateAccounts();
    notify.success(payload.id ? '訂閱設定已更新' : '已新增訂閱服務', payload.group_name);
  };

  const handleMemberSubmit = async (payload: { id?: string; subscription_id: string; email: string; memo: string | null; payment_status: number }) => {
    await (payload.id ? api.updateMember(payload) : api.createMember(payload));
    await mutateAccounts();
    notify.success(payload.id ? '成員資料已更新' : '已加入分攤成員', payload.email);
  };

  const handleToggleMemberPaid = async (member: MappingMember) => {
    const nextStatus = member.payment_status ? 0 : 1;
    await api.updateMember({ ...member, payment_status: nextStatus });
    await mutateAccounts();
    notify.success(nextStatus ? '已標記為已繳費' : '已重設為未繳費', member.email);
  };

  const handleGenerateBindLink = async (member: MappingMember) => {
    const { bind_url } = await api.getMemberTelegramBindLink(member.id);
    setBindTargetMember(member);
    setBindUrl(bind_url);
    setBindDialogOpen(true);
  };

  const handleConfirmDestructive = async () => {
    if (!confirmAction) return;
    setConfirmLoading(true);
    try {
      if (confirmAction.kind === 'account') {
        await api.deleteAccount(confirmAction.account.id);
        notify.success('帳號已移除', confirmAction.account.apple_id);
      } else if (confirmAction.kind === 'subscription') {
        await api.removeSubscription(confirmAction.sub.id);
        notify.success('訂閱已移除', confirmAction.sub.service_name);
      } else if (confirmAction.kind === 'member') {
        await api.deleteMember(confirmAction.member.id);
        notify.success('成員已移除', confirmAction.member.email);
      } else {
        await api.removeMemberTelegramBind(confirmAction.member.id);
        notify.success('已解除 Telegram 綁定', confirmAction.member.email);
      }
      await mutateAccounts();
      setConfirmAction(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  const confirmCopy = getConfirmCopy(confirmAction);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground-intense">訂閱關係對應</h1>
          <p className="text-sm text-foreground-muted">管理儲值帳號、訂閱服務關聯、獨立調價排程與成員分攤狀態。</p>
        </div>
        <Button variant="primary" size="md" onClick={() => { setEditingAccount(null); setAccountDialogOpen(true); }}>
          <Plus size={16} strokeWidth={1.5} data-icon="start" />
          新增帳號
        </Button>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="w-full sm:max-w-xs">
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜尋帳號、服務、群組或成員..."
              aria-label="搜尋帳號或訂閱"
              clearable
              onClear={() => setSearchQuery('')}
              startSlot={<Search size={15} strokeWidth={1.5} className="text-foreground-muted" />}
            />
          </div>
          <div className="w-full sm:w-48">
            <Select value={currencyFilter} onValueChange={(val) => { if (typeof val === 'string' && val) setCurrencyFilter(val); }} items={REGION_FILTER_ITEMS}>
              <SelectTrigger aria-label="篩選地區幣別"><SelectValue placeholder="全部地區幣別" /></SelectTrigger>
              <SelectContent>
                {Object.entries(REGION_FILTER_ITEMS).map(([code, label]) => <SelectItem key={code} value={code}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-foreground-muted">
          <span>帳號 <strong className="font-mono font-semibold text-foreground-intense tabular-nums">{stats.accountCount}</strong></span>
          <span>訂閱 <strong className="font-mono font-semibold text-foreground-intense tabular-nums">{stats.subscriptionCount}</strong></span>
          <span>待收款成員 <strong className="font-mono font-semibold text-warning-emphasis tabular-nums">{stats.unpaidMemberCount}</strong></span>
        </div>
      </div>

      {!accounts ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-background-subtle py-16">
          <Loader aria-label="讀取帳號與訂閱關係" className="w-40" />
          <p className="text-xs text-foreground-muted">讀取訂閱關係資料中</p>
        </div>
      ) : filteredAccounts.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-background-subtle px-6 py-16 text-center">
          <Users size={24} strokeWidth={1.5} className="text-foreground-muted" />
          <p className="text-sm font-medium text-foreground-intense">
            {searchQuery || currencyFilter !== ALL_REGIONS ? '沒有符合篩選條件的帳號' : '尚未建立任何儲值帳號'}
          </p>
          <p className="text-xs text-foreground-muted">
            {searchQuery || currencyFilter !== ALL_REGIONS ? '請調整搜尋關鍵字或地區幣別篩選條件。' : '點擊右上角「新增帳號」建立第一筆付款帳號。'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {filteredAccounts.map((account) => (
            <AccountMappingCard
              key={account.id}
              account={account}
              onAdjustBalance={(acc) => setAdjustAccount(acc)}
              onEditAccount={(acc) => { setEditingAccount(acc); setAccountDialogOpen(true); }}
              onDeleteAccount={(acc) => setConfirmAction({ kind: 'account', account: acc })}
              onAddSubscription={(acc) => { setSubDialogAccount(acc); setEditingSub(null); setSubDialogOpen(true); }}
              onEditSubscription={(acc, sub) => { setSubDialogAccount(acc); setEditingSub(sub); setSubDialogOpen(true); }}
              onDeleteSubscription={(sub) => setConfirmAction({ kind: 'subscription', sub })}
              onAddMember={(sub) => { setMemberDialogSub(sub); setEditingMember(null); setMemberDialogOpen(true); }}
              onEditMember={(sub, member) => { setMemberDialogSub(sub); setEditingMember(member); setMemberDialogOpen(true); }}
              onDeleteMember={(member) => setConfirmAction({ kind: 'member', member })}
              onToggleMemberPaid={handleToggleMemberPaid}
              onGenerateBindLink={handleGenerateBindLink}
              onRemoveTelegramBind={(member) => setConfirmAction({ kind: 'unbind', member })}
            />
          ))}
        </div>
      )}

      <AccountFormDialog
        open={accountDialogOpen}
        onOpenChange={setAccountDialogOpen}
        editingAccount={editingAccount}
        onSubmit={handleAccountSubmit}
        onRequestAdjustBalance={(acc) => setAdjustAccount(acc)}
      />

      <BalanceAdjustDialog
        open={Boolean(adjustAccount)}
        onOpenChange={(open) => { if (!open) setAdjustAccount(null); }}
        account={adjustAccount ? { id: adjustAccount.id, apple_id: adjustAccount.apple_id, balance: adjustAccount.balance, currency: adjustAccount.currency || 'HKD' } : null}
        onConfirm={handleAdjustBalanceConfirm}
      />

      <SubscriptionFormDialog
        open={subDialogOpen}
        onOpenChange={setSubDialogOpen}
        account={subDialogAccount}
        editingSubscription={editingSub}
        services={services}
        telegramGroups={telegramGroups}
        onSubmit={handleSubscriptionSubmit}
      />

      <MemberFormDialog
        open={memberDialogOpen}
        onOpenChange={setMemberDialogOpen}
        subscription={memberDialogSub}
        editingMember={editingMember}
        onSubmit={handleMemberSubmit}
      />

      <TelegramBindDialog open={bindDialogOpen} onOpenChange={setBindDialogOpen} member={bindTargetMember} bindUrl={bindUrl} />

      <AlertDialog open={Boolean(confirmAction)} onOpenChange={(open) => { if (!open && !confirmLoading) setConfirmAction(null); }}>
        <AlertDialogContent frame={false}>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmCopy.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmCopy.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogBody />
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" disabled={confirmLoading}>取消</Button>} />
            <Button variant="destructive" disabled={confirmLoading} onClick={handleConfirmDestructive}>
              {confirmLoading ? '處理中...' : confirmCopy.actionLabel}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
