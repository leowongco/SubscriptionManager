import { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react';
import { Card } from '@appica/ui-react/card';
import { Badge } from '@appica/ui-react/badge';
import { Button } from '@appica/ui-react/button';
import { Progress } from '@appica/ui-react/progress';
import { Separator } from '@appica/ui-react/separator';
import type { BillingCycle, MemberPayment } from '../../types/telegram-groups';

interface BillingCycleCardProps {
  cycle: BillingCycle;
  memberPayments?: MemberPayment[];
  onEditCycle?: (cycle: BillingCycle) => void;
  onDeleteCycle?: (cycle: BillingCycle) => void;
  onTogglePayment?: (payment: MemberPayment, nextPaid: boolean) => void;
  onRequestRefund?: (payment: MemberPayment) => void;
}

const STATUS_LABELS: Record<BillingCycle['status'], string> = {
  active: '進行中',
  completed: '已完成',
  refunded: '已退款',
};

const STATUS_VARIANTS: Record<BillingCycle['status'], 'info' | 'success' | 'warning'> = {
  active: 'info',
  completed: 'success',
  refunded: 'warning',
};

const COLLAPSE_THRESHOLD = 5;

export default function BillingCycleCard({
  cycle,
  memberPayments = [],
  onEditCycle,
  onDeleteCycle,
  onTogglePayment,
  onRequestRefund,
}: BillingCycleCardProps) {
  const [expanded, setExpanded] = useState(false);

  const paidCount = memberPayments.filter((p) => Boolean(p.paid)).length;
  const totalCount = memberPayments.length;
  const progressPercent = totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 0;
  const totalAmount = cycle.amount_per_member * totalCount;
  const collectedAmount = cycle.amount_per_member * paidCount;
  const uncollectedAmount = Math.max(0, totalAmount - collectedAmount);
  const isCompleted = cycle.status === 'completed';

  const visiblePayments = expanded
    ? memberPayments
    : memberPayments.slice(0, COLLAPSE_THRESHOLD);
  const hasMore = memberPayments.length > COLLAPSE_THRESHOLD;

  return (
    <Card contentProps={{ className: 'p-4 gap-4' }}>
      {/* 週期標題與操作列 */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground-intense">
            <Calendar size={16} strokeWidth={1.5} className="text-foreground-muted" />
            <span className="font-mono tabular-nums">
              {cycle.start_date.split('T')[0]} ~ {cycle.end_date.split('T')[0]}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={STATUS_VARIANTS[cycle.status]} size="xs">
              {STATUS_LABELS[cycle.status]}
            </Badge>
            {isCompleted && (
              <span className="text-xs text-foreground-muted">已結算鎖定</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          {onEditCycle && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onEditCycle(cycle)}
              aria-label="編輯帳單週期"
            >
              <Edit size={16} strokeWidth={1.5} />
            </Button>
          )}
          {onDeleteCycle && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onDeleteCycle(cycle)}
              aria-label="刪除帳單週期"
              className="text-error-emphasis"
            >
              <Trash2 size={16} strokeWidth={1.5} />
            </Button>
          )}
        </div>
      </div>

      {/* 金額摘要 */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-background-subtle p-3 sm:grid-cols-2">
        <div>
          <p className="text-xs text-foreground-muted">每人應繳</p>
          <p className="mt-0.5 font-mono tabular-nums text-base font-semibold text-foreground-intense">
            {cycle.amount_per_member.toFixed(2)}
          </p>
        </div>
        <div className="sm:text-end">
          <p className="text-xs text-foreground-muted">應收總額</p>
          <p className="mt-0.5 font-mono tabular-nums text-base font-semibold text-foreground-intense">
            {totalAmount.toFixed(2)}
          </p>
        </div>
      </div>

      {/* 收款進度條 */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 text-foreground-muted">
            <Users size={14} strokeWidth={1.5} />
            <span>收款進度</span>
          </span>
          <span className="font-mono tabular-nums font-medium text-foreground-intense">
            {paidCount} / {totalCount} 人 ({progressPercent}%)
          </span>
        </div>
        <Progress
          value={progressPercent}
          thickness={6}
          indicatorColor={
            progressPercent >= 100
              ? 'var(--success-emphasis)'
              : 'var(--primary)'
          }
          aria-label="帳單週期收款進度"
        />
        <div className="flex items-center justify-between text-xs text-foreground-muted">
          <span>
            已收{' '}
            <span className="font-mono tabular-nums text-success-emphasis">
              {collectedAmount.toFixed(2)}
            </span>
          </span>
          <span>
            未收{' '}
            <span className="font-mono tabular-nums text-foreground">
              {uncollectedAmount.toFixed(2)}
            </span>
          </span>
        </div>
      </div>

      {/* 成員付款明細 */}
      {memberPayments.length > 0 && (
        <>
          <Separator />
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-foreground-muted">
                成員付款狀態 (<span className="font-mono tabular-nums">{memberPayments.length}</span>)
              </span>
              {hasMore && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setExpanded((prev) => !prev)}
                  className="h-7 px-2 text-xs"
                >
                  {expanded ? (
                    <>
                      <ChevronUp size={14} strokeWidth={1.5} data-icon="start" />
                      收合
                    </>
                  ) : (
                    <>
                      <ChevronDown size={14} strokeWidth={1.5} data-icon="start" />
                      展開全部 <span className="font-mono tabular-nums">{memberPayments.length}</span> 位成員
                    </>
                  )}
                </Button>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              {visiblePayments.map((payment) => {
                const isPaid = Boolean(payment.paid);
                const isReported = !isPaid && Boolean(payment.payment_reported_at);
                const hasRefund =
                  payment.refund_amount != null && payment.refund_amount > 0;

                return (
                  <div
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background-subtle px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {payment.member?.email || `成員 ${payment.member_id}`}
                      </p>
                      {payment.member?.memo && (
                        <p className="truncate text-xs text-foreground-muted">
                          {payment.member.memo}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isPaid ? (
                        <>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-success-emphasis">
                            <CheckCircle2 size={14} strokeWidth={1.5} />
                            已收款
                          </span>
                          {hasRefund && (
                            <Badge variant="warning" size="xs" className="font-mono tabular-nums">
                              已退 {payment.refund_amount!.toFixed(2)}
                            </Badge>
                          )}
                          {!isCompleted && onTogglePayment && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => onTogglePayment(payment, false)}
                              className="h-7 px-2 text-xs text-foreground-muted"
                            >
                              取消收款
                            </Button>
                          )}
                          {onRequestRefund && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => onRequestRefund(payment)}
                              className="h-7 px-2 text-xs"
                            >
                              <RotateCcw size={12} strokeWidth={1.5} data-icon="start" />
                              退款
                            </Button>
                          )}
                        </>
                      ) : isReported ? (
                        <>
                          <Badge variant="warning" size="xs" className="gap-1">
                            <Clock size={12} strokeWidth={1.5} />
                            已回報・待確認
                          </Badge>
                          {!isCompleted && onTogglePayment && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => onTogglePayment(payment, true)}
                              className="h-7 px-2.5 text-xs"
                            >
                              確認收款
                            </Button>
                          )}
                        </>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1.5 text-xs text-foreground-muted">
                            <span className="inline-block size-2 rounded-full bg-error-emphasis" />
                            未付款
                          </span>
                          {!isCompleted && onTogglePayment && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => onTogglePayment(payment, true)}
                              className="h-7 px-2.5 text-xs"
                            >
                              標記已收
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </Card>
  );
}
