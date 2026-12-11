import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, Edit, ExternalLink, Link2, Plus, Trash2, Users } from 'lucide-react';
import { Button, buttonVariants } from '@appica/ui-react/button';
import { Badge } from '@appica/ui-react/badge';
import { Card } from '@appica/ui-react/card';
import { CopyButton } from '@appica/ui-react/copy-button';
import { Spinner } from '@appica/ui-react/spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@appica/ui-react/table';
import { AlertDialog, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@appica/ui-react/alert-dialog';
import BillingCycleCard from '../components/telegram-groups/BillingCycleCard';
import BillingCycleDialog from '../components/telegram-groups/BillingCycleDialog';
import CreateGroupDialog from '../components/telegram-groups/CreateGroupDialog';
import ManageGroupSubscriptionsDialog from '../components/telegram-groups/ManageGroupSubscriptionsDialog';
import RefundPaymentDialog from '../components/telegram-groups/RefundPaymentDialog';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { formatCurrency } from '@/lib/currency';
import { getEffectiveSubscriptionPrice } from '@/lib/pricing';
import type { BillingCycle, CreateGroupRequest, MemberPayment, TelegramGroupDetail } from '../types/telegram-groups';

const CYCLE_LABELS: Record<TelegramGroupDetail['billing_cycle_type'], string> = {
  monthly: '每月',
  biannually: '每半年',
  yearly: '每年',
};

type DeleteTarget = { type: 'group' } | { type: 'cycle'; cycle: BillingCycle } | null;

function buildReminderPost(group: TelegramGroupDetail): string {
  const activeCycle = group.billing_cycles?.find((c) => c.status === 'active');
  const lines = [`【${group.name}】收款通知`, `收費週期：${CYCLE_LABELS[group.billing_cycle_type]}`];

  if (activeCycle) {
    const payments = activeCycle.member_payments || [];
    lines.push(
      `計費區間：${activeCycle.start_date.split('T')[0]} ~ ${activeCycle.end_date.split('T')[0]}`,
      `每人應繳：${activeCycle.amount_per_member.toFixed(2)}`,
      '',
      '成員繳費狀態：',
      ...(payments.length === 0
        ? ['  （尚無成員繳費紀錄）']
        : payments.map((p) => {
            const tag = p.paid ? '[已收款]' : p.payment_reported_at ? '[已回報・待確認]' : '[未付款]';
            return `  - ${p.member?.email || p.member_id} ${tag}`;
          }))
    );
  } else {
    lines.push(
      `開始收款錨點：${group.start_date.split('T')[0]}`,
      '',
      '成員名單：',
      ...(group.subscriptions || []).flatMap((sub) =>
        (sub.members || []).map((m) => `  - ${m.email} (${sub.service_name}) ${m.payment_status ? '[已付款]' : '[未付款]'}`)
      )
    );
  }

  lines.push('', '請尚未付款的成員完成轉帳後於 Bot 回報，謝謝。');
  return lines.join('\n');
}

export default function TelegramGroupDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [group, setGroup] = useState<TelegramGroupDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [manageSubsOpen, setManageSubsOpen] = useState(false);
  const [cycleDialogOpen, setCycleDialogOpen] = useState(false);
  const [editingCycle, setEditingCycle] = useState<BillingCycle | null>(null);
  const [refundTarget, setRefundTarget] = useState<{ payment: MemberPayment; maxAmount: number } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [busyAction, setBusyAction] = useState(false);

  const reloadGroup = useCallback(async () => {
    if (!id) return;
    try {
      setGroup(await api.getTelegramGroup(id));
    } catch (error) {
      console.error('Failed to load group:', error);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    api.getTelegramGroup(id)
      .then((data) => { if (!cancelled) setGroup(data); })
      .catch((error) => console.error('Failed to load group:', error))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id]);

  const handleUpdateGroup = async (data: CreateGroupRequest) => {
    if (!id) return;
    await api.updateTelegramGroup(id, data);
    notify.success('更新成功', `群組「${data.name}」已更新`);
    await reloadGroup();
  };

  const handleConfirmDelete = async () => {
    if (!group || !deleteTarget) return;
    setBusyAction(true);
    try {
      if (deleteTarget.type === 'group') {
        await api.deleteTelegramGroup(group.id);
        notify.success('已刪除群組', `群組「${group.name}」已移除`);
        navigate('/groups');
      } else {
        await api.deleteBillingCycle(deleteTarget.cycle.id);
        notify.success('已刪除帳單週期', `${deleteTarget.cycle.start_date} ~ ${deleteTarget.cycle.end_date}`);
        setDeleteTarget(null);
        await reloadGroup();
      }
    } catch (error) {
      console.error('Failed to delete:', error);
    } finally {
      setBusyAction(false);
    }
  };

  const handleTogglePayment = async (payment: MemberPayment, nextPaid: boolean) => {
    try {
      await api.updateMemberPayment(payment.id, { paid: nextPaid });
      const label = payment.member?.email || payment.member_id;
      notify.success(
        nextPaid ? '已確認收款' : '已取消收款',
        nextPaid ? `「${label}」已標記為已收款` : `「${label}」已改回未付款`
      );
      await reloadGroup();
    } catch (error) {
      console.error('Failed to update member payment:', error);
    }
  };

  const postText = useMemo(() => (group ? buildReminderPost(group) : ''), [group]);

  if (loading) return <div className="mx-auto flex min-h-[400px] max-w-7xl flex-col items-center justify-center gap-3"><Spinner /><p className="text-sm text-foreground-muted">載入群組詳情中</p></div>;

  if (!group) {
    return (
      <div className="mx-auto flex min-h-[400px] max-w-7xl flex-col items-center justify-center gap-4">
        <p className="text-sm text-foreground-muted">找不到指定的群組資料。</p>
        <Link to="/groups" className={buttonVariants({ variant: 'outline', size: 'sm' })}><ArrowLeft size={16} strokeWidth={1.5} data-icon="start" />返回群組列表</Link>
      </div>
    );
  }

  const activeCycle = group.billing_cycles?.find((c) => c.status === 'active');
  const activePaid = activeCycle?.member_payments?.filter((p) => Boolean(p.paid)).length ?? 0;
  const activeTotal = activeCycle?.member_payments?.length ?? 0;

  const summaryMetrics = [
    { label: '開始收款錨點日', value: group.start_date.split('T')[0], icon: Calendar, mono: true },
    { label: '關聯訂閱數', value: String(group.subscriptions?.length ?? 0), icon: Users, mono: true },
    { label: '收費週期', value: CYCLE_LABELS[group.billing_cycle_type], icon: null, mono: false },
    { label: '本期收款率', value: activeCycle ? `${activePaid} / ${activeTotal}` : '—', icon: CheckCircle2, mono: true },
  ];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 pb-10">
      {/* 頁頭與操作列 */}
      <div className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/groups" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              <ArrowLeft size={16} strokeWidth={1.5} data-icon="start" />
              返回
            </Link>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground-intense">{group.name}</h1>
            <Badge variant="info" size="sm">{CYCLE_LABELS[group.billing_cycle_type]}</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-4 pl-1 text-xs text-foreground-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className={`inline-block size-2 rounded-full ${group.chat_id ? 'bg-success-emphasis' : 'bg-foreground-subtle'}`} />
              {group.chat_id ? (
                <span>群組 Chat ID：<span className="font-mono tabular-nums text-foreground">{group.chat_id}</span></span>
              ) : '尚未綁定群組 Chat ID'}
            </span>
            {group.telegram_link && (
              <a href={group.telegram_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-info-emphasis hover:underline">
                <span>開啟 Telegram 群組</span>
                <ExternalLink size={12} strokeWidth={1.5} />
              </a>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setManageSubsOpen(true)}><Link2 size={16} strokeWidth={1.5} data-icon="start" />管理關聯訂閱</Button>
          <CopyButton value={postText} variant="outline" size="sm" copiedLabel="已複製貼文" onCopy={() => notify.success('已複製', '催繳貼文已複製到剪貼簿')}>複製催繳貼文</CopyButton>
          <Button variant="primary" size="sm" onClick={() => { setEditingCycle(null); setCycleDialogOpen(true); }}><Plus size={16} strokeWidth={1.5} data-icon="start" />新增帳單週期</Button>
          <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}><Edit size={16} strokeWidth={1.5} data-icon="start" />編輯群組</Button>
          <Button variant="ghost" size="icon-sm" onClick={() => setDeleteTarget({ type: 'group' })} aria-label="刪除群組" className="text-error-emphasis"><Trash2 size={16} strokeWidth={1.5} /></Button>
        </div>
      </div>

      {/* 4 欄摘要指標列 */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {summaryMetrics.map((metric) => {
          const IconComp = metric.icon;
          return (
            <Card key={metric.label} contentProps={{ className: 'p-4' }}>
              <div className="flex items-center justify-between">
                <span className="text-xs text-foreground-muted">{metric.label}</span>
                {IconComp && <IconComp size={16} strokeWidth={1.5} className="text-foreground-subtle" />}
              </div>
              <p className={`mt-2 text-xl font-semibold text-foreground-intense ${metric.mono ? 'font-mono tabular-nums' : ''}`}>
                {metric.value}
              </p>
            </Card>
          );
        })}
      </div>

      {/* 帳單週期管理 */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground-intense">帳單週期管理</h2>
          <span className="text-xs text-foreground-muted">
            共 <span className="font-mono tabular-nums">{group.billing_cycles?.length ?? 0}</span> 期
          </span>
        </div>
        {group.billing_cycles && group.billing_cycles.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {group.billing_cycles.map((cycle) => (
              <BillingCycleCard
                key={cycle.id}
                cycle={cycle}
                memberPayments={cycle.member_payments}
                onEditCycle={(target) => { setEditingCycle(target); setCycleDialogOpen(true); }}
                onDeleteCycle={(target) => setDeleteTarget({ type: 'cycle', cycle: target })}
                onTogglePayment={handleTogglePayment}
                onRequestRefund={(payment) => setRefundTarget({ payment, maxAmount: cycle.amount_per_member })}
              />
            ))}
          </div>
        ) : (
          <Card contentProps={{ className: 'p-6 text-center gap-2' }}>
            <p className="text-sm font-medium text-foreground-intense">尚未建立任何帳單週期</p>
            <p className="text-xs text-foreground-muted">點擊上方「新增帳單週期」即可自動為關聯訂閱成員建立待繳紀錄。</p>
          </Card>
        )}
      </section>

      {/* 關聯訂閱與成員狀態整合表格 */}
      {group.subscriptions && group.subscriptions.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-foreground-intense">關聯訂閱與成員狀態</h2>
          <Card contentProps={{ className: 'p-0 overflow-x-auto' }}>
            <Table size="sm" hoverableRows>
              <TableHeader>
                <TableRow>
                  <TableHead>主帳號 (Apple ID)</TableHead>
                  <TableHead>訂閱服務</TableHead>
                  <TableHead>服務登入帳號</TableHead>
                  <TableHead>成員狀態</TableHead>
                  <TableHead className="text-end">有效單期費率</TableHead>
                  <TableHead className="text-end">帳號餘額</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {group.subscriptions.map((sub) => (
                  <TableRow key={sub.id}>
                    <TableCell className="font-medium">{sub.apple_id || '-'}</TableCell>
                    <TableCell>{sub.service_name}</TableCell>
                    <TableCell>
                      {sub.service_account ? (
                        <Badge variant="soft" size="xs" className="font-mono">{sub.service_account}</Badge>
                      ) : <span className="text-xs text-foreground-muted">與主帳號相同</span>}
                    </TableCell>
                    <TableCell>
                      {sub.members?.length ? (
                        <div className="flex flex-wrap gap-1.5">
                          {sub.members.map((m) => (
                            <Badge key={m.id} variant={m.payment_status ? 'success' : 'outline'} size="xs" title={m.memo || undefined}>
                              {m.email} · {m.payment_status ? '已付' : '未付'}{m.telegram_chat_id ? ' · TG' : ''}
                            </Badge>
                          ))}
                        </div>
                      ) : <span className="text-xs text-foreground-muted">無成員</span>}
                    </TableCell>
                    <TableCell className="text-end font-mono tabular-nums">
                      {formatCurrency(getEffectiveSubscriptionPrice(sub), sub.currency)}
                    </TableCell>
                    <TableCell className="text-end font-mono tabular-nums">
                      {formatCurrency(sub.account_balance ?? 0, sub.currency)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </section>
      )}

      {group.notes && (
        <Card contentProps={{ className: 'p-4 gap-1' }}>
          <span className="text-xs font-medium text-foreground-muted">群組備註</span>
          <p className="text-sm whitespace-pre-wrap text-foreground">{group.notes}</p>
        </Card>
      )}

      <CreateGroupDialog open={editOpen} onOpenChange={setEditOpen} onSubmit={handleUpdateGroup} editingGroup={group} />
      <ManageGroupSubscriptionsDialog open={manageSubsOpen} onOpenChange={setManageSubsOpen} groupId={group.id} groupName={group.name} onSaved={reloadGroup} />
      <BillingCycleDialog
        open={cycleDialogOpen}
        onOpenChange={(open) => { setCycleDialogOpen(open); if (!open) setEditingCycle(null); }}
        groupId={group.id}
        groupStartDate={group.start_date}
        billingCycleType={group.billing_cycle_type}
        existingCycles={group.billing_cycles}
        editingCycle={editingCycle}
        onSaved={reloadGroup}
      />
      <RefundPaymentDialog
        open={Boolean(refundTarget)}
        onOpenChange={(open) => { if (!open) setRefundTarget(null); }}
        payment={refundTarget?.payment ?? null}
        maxAmount={refundTarget?.maxAmount}
        onSaved={reloadGroup}
      />

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => { if (!open && !busyAction) setDeleteTarget(null); }}>
        <AlertDialogContent frame={false}>
          <AlertDialogHeader>
            <AlertDialogTitle>{deleteTarget?.type === 'group' ? '刪除群組' : '刪除帳單週期'}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.type === 'group'
                ? `確定要刪除群組「${group.name}」嗎？若仍有關聯訂閱或帳單週期，系統將會阻擋刪除。`
                : `確定要刪除 ${deleteTarget?.cycle.start_date} ~ ${deleteTarget?.cycle.end_date} 的帳單週期嗎？若已有成員付款，需先處理退款。`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" disabled={busyAction}>取消</Button>} />
            <Button variant="destructive" onClick={handleConfirmDelete} disabled={busyAction}>
              {busyAction && <Spinner currentColor data-icon="start" />}
              確認刪除
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
