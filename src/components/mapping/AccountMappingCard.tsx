import {
  CheckCircle2,
  Circle,
  KeyRound,
  ListPlus,
  MessageCircle,
  Pencil,
  Send,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Unlink,
  UserPlus,
} from 'lucide-react';
import { Badge } from '@appica/ui-react/badge';
import { Button } from '@appica/ui-react/button';
import { Card, CardFooter, CardHeader, CardTitle } from '@appica/ui-react/card';
import { Separator } from '@appica/ui-react/separator';
import { getAccountTypeMeta, type AccountType } from '@/lib/accountType';
import { formatCurrency, getRegionLabel } from '@/lib/currency';
import { getEffectiveSubscriptionPrice } from '@/lib/pricing';

export interface MappingMember {
  id: string;
  subscription_id: string;
  email: string;
  payment_status: number;
  memo: string | null;
  telegram_chat_id: string | null;
  telegram_bound_at: string | null;
}

export interface MappingSubscription {
  id: string;
  account_id: string;
  service_id: string;
  service_name: string;
  group_name: string;
  service_account?: string | null;
  telegram_group_id?: string | null;
  telegram_group_name?: string | null;
  start_date: string;
  base_price: number;
  next_price?: number | null;
  effective_date?: string | null;
  currency: string;
  cycle: 'monthly' | 'yearly' | string;
  members?: MappingMember[];
}

export interface MappingAccount {
  id: string;
  apple_id: string;
  account_type?: AccountType;
  balance: number;
  currency?: string;
  last_sync_date: string;
  subscriptions?: MappingSubscription[];
}

export interface MappingService {
  id: string;
  name: string;
  base_price: number;
  currency: string;
  cycle: 'monthly' | 'yearly';
  next_price?: number | null;
  effective_date?: string | null;
}

export interface MappingTelegramGroup {
  id: string;
  name: string;
  billing_cycle_type?: string;
}

interface AccountMappingCardProps {
  account: MappingAccount;
  onAdjustBalance: (account: MappingAccount) => void;
  onEditAccount: (account: MappingAccount) => void;
  onDeleteAccount: (account: MappingAccount) => void;
  onAddSubscription: (account: MappingAccount) => void;
  onEditSubscription: (account: MappingAccount, sub: MappingSubscription) => void;
  onDeleteSubscription: (sub: MappingSubscription) => void;
  onAddMember: (sub: MappingSubscription) => void;
  onEditMember: (sub: MappingSubscription, member: MappingMember) => void;
  onDeleteMember: (member: MappingMember) => void;
  onToggleMemberPaid: (member: MappingMember) => void;
  onGenerateBindLink: (member: MappingMember) => void;
  onRemoveTelegramBind: (member: MappingMember) => void;
}

function formatDeductionCycleText(sub: MappingSubscription): string {
  const date = new Date(sub.start_date);
  if (Number.isNaN(date.getTime())) return '扣款日未定';
  return sub.cycle === 'yearly'
    ? `每年 ${date.getMonth() + 1} 月 ${date.getDate()} 日扣款`
    : `每月 ${date.getDate()} 日扣款`;
}

function formatShortDate(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

function MemberRow({
  member,
  onTogglePaid,
  onEdit,
  onDelete,
  onGenerateBindLink,
  onRemoveTelegramBind,
}: {
  member: MappingMember;
  onTogglePaid: (member: MappingMember) => void;
  onEdit: (member: MappingMember) => void;
  onDelete: (member: MappingMember) => void;
  onGenerateBindLink: (member: MappingMember) => void;
  onRemoveTelegramBind: (member: MappingMember) => void;
}) {
  const isPaid = Boolean(member.payment_status);
  const isBound = Boolean(member.telegram_chat_id);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 py-2 transition-colors hover:border-border-strong">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={isPaid ? '標記為未繳費' : '標記為已繳費'}
          onClick={() => onTogglePaid(member)}
          className={isPaid ? 'text-success-emphasis hover:text-success-emphasis' : 'text-foreground-subtle hover:text-foreground'}
        >
          {isPaid ? <CheckCircle2 size={16} strokeWidth={1.5} /> : <Circle size={16} strokeWidth={1.5} />}
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-mono text-xs font-medium text-foreground">{member.email}</span>
            {isBound && <Badge variant="success" size="xs">已綁 TG</Badge>}
          </div>
          {member.memo && <p className="truncate text-xs text-foreground-muted">{member.memo}</p>}
        </div>
      </div>

      <div className="ms-auto flex shrink-0 items-center gap-0.5">
        <Button variant="ghost" size="icon-sm" aria-label={`編輯成員 ${member.email}`} onClick={() => onEdit(member)}>
          <Pencil size={13} strokeWidth={1.5} />
        </Button>
        {isBound ? (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`解除 ${member.email} 的 Telegram 綁定`}
            className="text-info-emphasis hover:text-error-emphasis"
            onClick={() => onRemoveTelegramBind(member)}
          >
            <Unlink size={13} strokeWidth={1.5} />
          </Button>
        ) : (
          <Button variant="ghost" size="icon-sm" aria-label={`產生 ${member.email} 的 Telegram 綁定連結`} onClick={() => onGenerateBindLink(member)}>
            <Send size={13} strokeWidth={1.5} />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`移除成員 ${member.email}`}
          className="text-foreground-muted hover:text-error-emphasis"
          onClick={() => onDelete(member)}
        >
          <Trash2 size={13} strokeWidth={1.5} />
        </Button>
      </div>
    </div>
  );
}

export function AccountMappingCard({
  account,
  onAdjustBalance,
  onEditAccount,
  onDeleteAccount,
  onAddSubscription,
  onEditSubscription,
  onDeleteSubscription,
  onAddMember,
  onEditMember,
  onDeleteMember,
  onToggleMemberPaid,
  onGenerateBindLink,
  onRemoveTelegramBind,
}: AccountMappingCardProps) {
  const typeMeta = getAccountTypeMeta(account.account_type);
  const TypeIcon = typeMeta.icon;
  // 帳號幣別一律直接取自 account.currency，不誤取旗下訂閱幣別
  const accountCurrency = account.currency || 'HKD';
  const subscriptions = account.subscriptions ?? [];
  const now = new Date();

  return (
    <Card frame={false} inset={false} className="border-border bg-background-subtle flex h-full flex-col rounded-xl">
      <CardHeader className="border-b border-border bg-background-subtle p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="soft" size="sm">
                <TypeIcon size={12} data-icon="start" />
                {typeMeta.label}
              </Badge>
              <Badge variant="outline" size="sm" className="font-mono">{getRegionLabel(accountCurrency)}</Badge>
            </div>
            <CardTitle render={<h2 />} className="truncate font-mono text-base font-semibold text-foreground-intense" title={account.apple_id}>
              {account.apple_id}
            </CardTitle>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => onAdjustBalance(account)}
            aria-label={`調整 ${account.apple_id} 的餘額`}
            className="h-auto shrink-0 flex-col items-end gap-0.5 px-3 py-1.5"
          >
            <span className="flex items-center gap-1 text-xs font-normal text-foreground-muted">
              <SlidersHorizontal size={12} strokeWidth={1.5} data-icon="start" />
              <span className="font-mono">{accountCurrency}</span>
            </span>
            <span className={`font-mono text-base font-semibold tabular-nums ${account.balance < 0 ? 'text-error-emphasis' : 'text-foreground-intense'}`}>
              {formatCurrency(account.balance, accountCurrency)}
            </span>
          </Button>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 pt-1">
          <span className="font-mono text-xs text-foreground-muted tabular-nums">共 {subscriptions.length} 筆訂閱</span>
          <Button variant="outline" size="sm" onClick={() => onAddSubscription(account)}>
            <ListPlus size={14} strokeWidth={1.5} data-icon="start" />
            新增訂閱
          </Button>
        </div>
      </CardHeader>

      <div className="max-h-[540px] flex-1 divide-y divide-border overflow-y-auto px-5 py-4">
        {subscriptions.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-background px-4 py-8 text-center">
            <p className="text-xs text-foreground-muted">尚無啟用中訂閱，請點擊上方「新增訂閱」建立服務關聯。</p>
          </div>
        ) : (
          subscriptions.map((sub, idx) => {
            const effectivePrice = getEffectiveSubscriptionPrice(sub, now);
            const hasActiveAdj = sub.next_price != null && Boolean(sub.effective_date) && new Date(sub.effective_date as string) <= now;
            const hasUpcomingAdj = sub.next_price != null && Boolean(sub.effective_date) && new Date(sub.effective_date as string) > now;
            const members = sub.members ?? [];

            return (
              <section key={sub.id} className={idx === 0 ? 'pb-4' : 'py-4 last:pb-0'}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-semibold text-foreground-intense">{sub.service_name}</h3>
                      <Badge variant="soft" size="xs">{sub.group_name}</Badge>
                      {hasActiveAdj && <Badge variant="info" size="xs">已調價</Badge>}
                    </div>
                    <p className="font-mono text-xs text-foreground-muted tabular-nums">
                      {formatCurrency(effectivePrice, sub.currency)} / {sub.cycle === 'yearly' ? '年' : '月'} · {formatDeductionCycleText(sub)}
                    </p>
                  </div>
                  <div className="ms-auto flex shrink-0 items-center gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label={`編輯 ${sub.service_name} 訂閱`} onClick={() => onEditSubscription(account, sub)}>
                      <Pencil size={14} strokeWidth={1.5} />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`移除 ${sub.service_name} 訂閱`} className="text-foreground-muted hover:text-error-emphasis" onClick={() => onDeleteSubscription(sub)}>
                      <Trash2 size={14} strokeWidth={1.5} />
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => onAddMember(sub)}>
                      <UserPlus size={14} strokeWidth={1.5} data-icon="start" />
                      加人
                    </Button>
                  </div>
                </div>

                {(sub.service_account || sub.telegram_group_name || hasUpcomingAdj) && (
                  <div className="mt-2.5 flex flex-col gap-1.5">
                    {sub.service_account && (
                      <div className="flex items-center gap-1.5 text-xs text-foreground-muted">
                        <KeyRound size={13} strokeWidth={1.5} className="shrink-0" />
                        <span>服務登入帳號：</span>
                        <span className="truncate font-mono text-foreground">{sub.service_account}</span>
                      </div>
                    )}
                    {sub.telegram_group_name && (
                      <div className="flex items-center gap-1.5 text-xs text-foreground-muted">
                        <MessageCircle size={13} strokeWidth={1.5} className="shrink-0" />
                        <span>收款群組：</span>
                        <Badge variant="outline" size="xs">{sub.telegram_group_name}</Badge>
                      </div>
                    )}
                    {hasUpcomingAdj && (
                      <div className="flex items-center gap-1.5 rounded-md border border-warning-soft bg-warning-subtle px-2.5 py-1 text-xs text-foreground">
                        <TrendingUp size={13} strokeWidth={1.5} className="shrink-0 text-warning-emphasis" />
                        <span className="font-mono tabular-nums">
                          {formatShortDate(sub.effective_date)} 起調為 {formatCurrency(Number(sub.next_price), sub.currency)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-3 space-y-1.5">
                  {members.length === 0 ? (
                    <div className="rounded-md border border-border bg-background px-3 py-2 text-center text-xs text-foreground-muted">
                      尚無分攤成員
                    </div>
                  ) : (
                    members.map((member) => (
                      <MemberRow
                        key={member.id}
                        member={member}
                        onTogglePaid={onToggleMemberPaid}
                        onEdit={(m) => onEditMember(sub, m)}
                        onDelete={onDeleteMember}
                        onGenerateBindLink={onGenerateBindLink}
                        onRemoveTelegramBind={onRemoveTelegramBind}
                      />
                    ))
                  )}
                </div>
              </section>
            );
          })
        )}
      </div>

      <Separator />
      <CardFooter className="flex-wrap justify-between gap-2 bg-background-subtle px-5 py-3">
        <Button variant="outline" size="sm" onClick={() => onEditAccount(account)}>
          <Pencil size={14} strokeWidth={1.5} data-icon="start" />
          編輯帳號
        </Button>
        <Button variant="ghost" size="sm" className="text-foreground-muted hover:text-error-emphasis" onClick={() => onDeleteAccount(account)}>
          <Trash2 size={14} strokeWidth={1.5} data-icon="start" />
          移除帳號
        </Button>
      </CardFooter>
    </Card>
  );
}
