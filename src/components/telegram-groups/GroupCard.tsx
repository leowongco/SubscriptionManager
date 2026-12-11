import { Link } from 'react-router-dom';
import { Calendar, Edit, ExternalLink, Eye, Radio, Trash2 } from 'lucide-react';
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@appica/ui-react/card';
import { Badge } from '@appica/ui-react/badge';
import { Button, buttonVariants } from '@appica/ui-react/button';
import { Progress } from '@appica/ui-react/progress';
import type { TelegramGroup } from '../../types/telegram-groups';

interface GroupCardProps {
  group: TelegramGroup;
  onEdit?: (group: TelegramGroup) => void;
  onDelete?: (group: TelegramGroup) => void;
}

const CYCLE_LABELS: Record<TelegramGroup['billing_cycle_type'], string> = {
  monthly: '每月',
  biannually: '每半年',
  yearly: '每年',
};

const CYCLE_BADGE_VARIANTS: Record<
  TelegramGroup['billing_cycle_type'],
  'success' | 'info' | 'warning'
> = {
  monthly: 'success',
  biannually: 'info',
  yearly: 'warning',
};

export default function GroupCard({ group, onEdit, onDelete }: GroupCardProps) {
  const accountCount = group.account_count ?? 0;
  const hasActiveCycle = Boolean(group.active_cycle_id);
  const paidMembers = group.paid_members ?? 0;
  const totalMembers = group.total_members ?? 0;
  const progressPercent =
    hasActiveCycle && totalMembers > 0
      ? Math.round((paidMembers / totalMembers) * 100)
      : 0;

  return (
    <Card className="h-full" contentProps={{ className: 'p-4 justify-between gap-4' }}>
      <CardHeader className="p-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <CardTitle className="truncate text-base font-semibold text-foreground-intense">
              {group.name}
            </CardTitle>
            <CardDescription className="mt-1 flex items-center gap-2 text-xs">
              <span
                className={`inline-block size-2 shrink-0 rounded-full ${
                  group.chat_id ? 'bg-success-emphasis' : 'bg-foreground-subtle'
                }`}
              />
              <span className="truncate">
                {group.chat_id ? (
                  <>
                    群組推播已綁定{' '}
                    <span className="font-mono tabular-nums text-foreground">
                      ({group.chat_id})
                    </span>
                  </>
                ) : (
                  '未綁定群組 Chat ID'
                )}
              </span>
            </CardDescription>
          </div>
          <Badge variant={CYCLE_BADGE_VARIANTS[group.billing_cycle_type]} size="sm">
            {CYCLE_LABELS[group.billing_cycle_type]}
          </Badge>
        </div>
      </CardHeader>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background-subtle px-3 py-2 text-xs text-foreground-muted">
          <span className="inline-flex items-center gap-1.5">
            <Calendar size={14} strokeWidth={1.5} className="shrink-0" />
            <span>
              錨點日{' '}
              <span className="font-mono tabular-nums text-foreground">
                {group.start_date.split('T')[0]}
              </span>
            </span>
          </span>
          <span className="font-mono tabular-nums text-foreground">
            {accountCount} 個帳號
          </span>
        </div>

        {/* 真實本期收款進度 */}
        <div className="flex flex-col gap-1.5">
          {hasActiveCycle ? (
            <>
              <div className="flex items-center justify-between text-xs">
                <span className="text-foreground-muted">本期收款進度</span>
                <span className="font-mono tabular-nums font-medium text-foreground-intense">
                  {paidMembers} / {totalMembers} 人 ({progressPercent}%)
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
                aria-label={`${group.name} 本期收款進度`}
              />
              {group.active_cycle_amount != null && (
                <p className="text-xs text-foreground-muted">
                  每人應繳{' '}
                  <span className="font-mono tabular-nums text-foreground">
                    {group.active_cycle_amount.toFixed(2)}
                  </span>
                </p>
              )}
            </>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs">
                <span className="text-foreground-muted">本期收款進度</span>
                <span className="text-foreground-subtle">尚無進行中帳單週期</span>
              </div>
              <Progress
                value={0}
                thickness={6}
                aria-label={`${group.name} 尚無進行中帳單週期`}
              />
            </>
          )}
        </div>

        {group.telegram_link && (
          <a
            href={group.telegram_link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-1.5 text-xs text-info-emphasis transition-colors hover:underline"
          >
            <Radio size={14} strokeWidth={1.5} />
            <span>開啟 Telegram 群組</span>
            <ExternalLink size={12} strokeWidth={1.5} />
          </a>
        )}

        {group.notes && (
          <p className="line-clamp-2 text-xs text-foreground-muted">
            備註：{group.notes}
          </p>
        )}
      </div>

      <CardFooter className="flex-row items-center gap-2 p-0 pt-1">
        <Link
          to={`/groups/${group.id}`}
          className={`${buttonVariants({ variant: 'outline', size: 'sm' })} flex-1`}
        >
          <Eye size={16} strokeWidth={1.5} data-icon="start" />
          查看詳情
        </Link>
        {onEdit && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onEdit(group)}
            aria-label={`編輯 ${group.name}`}
          >
            <Edit size={16} strokeWidth={1.5} />
          </Button>
        )}
        {onDelete && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onDelete(group)}
            aria-label={`刪除 ${group.name}`}
            className="text-error-emphasis"
          >
            <Trash2 size={16} strokeWidth={1.5} />
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
