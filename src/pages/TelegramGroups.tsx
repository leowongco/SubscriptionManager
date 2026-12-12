import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Plus, Radio, Search, Users, Wallet } from 'lucide-react';
import { Button } from '@appica/ui-react/button';
import { Card } from '@appica/ui-react/card';
import { Input } from '@appica/ui-react/input';
import { Spinner } from '@appica/ui-react/spinner';
import { ToggleGroup } from '@appica/ui-react/toggle-group';
import { Toggle } from '@appica/ui-react/toggle';
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@appica/ui-react/alert-dialog';
import GroupCard from '../components/telegram-groups/GroupCard';
import CreateGroupDialog from '../components/telegram-groups/CreateGroupDialog';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import type { CreateGroupRequest, TelegramGroup } from '../types/telegram-groups';

type CycleFilter = 'all' | 'monthly' | 'biannually' | 'yearly';

const CYCLE_FILTER_OPTIONS: Array<{ value: CycleFilter; label: string }> = [
  { value: 'all', label: '全部週期' },
  { value: 'monthly', label: '每月' },
  { value: 'biannually', label: '每半年' },
  { value: 'yearly', label: '每年' },
];

export default function TelegramGroups() {
  const [groups, setGroups] = useState<TelegramGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [cycleFilter, setCycleFilter] = useState<CycleFilter>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<TelegramGroup | null>(null);
  const [deletingGroup, setDeletingGroup] = useState<TelegramGroup | null>(null);
  const [deleting, setDeleting] = useState(false);

  const reloadGroups = useCallback(async () => {
    try {
      const data = await api.getTelegramGroups();
      setGroups(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Failed to load groups:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .getTelegramGroups()
      .then((data) => {
        if (!cancelled) setGroups(Array.isArray(data) ? data : []);
      })
      .catch((error) => console.error('Failed to load groups:', error))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (data: CreateGroupRequest) => {
    if (editingGroup) {
      await api.updateTelegramGroup(editingGroup.id, data);
      notify.success('更新成功', `群組「${data.name}」已更新`);
    } else {
      await api.createTelegramGroup(data);
      notify.success('新增成功', `群組「${data.name}」已建立`);
    }
    await reloadGroups();
    setEditingGroup(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingGroup) return;
    setDeleting(true);
    try {
      await api.deleteTelegramGroup(deletingGroup.id);
      notify.success('已刪除群組', `群組「${deletingGroup.name}」已移除`);
      setDeletingGroup(null);
      await reloadGroups();
    } catch (error) {
      console.error('Failed to delete group:', error);
    } finally {
      setDeleting(false);
    }
  };

  const filteredGroups = groups.filter((group) => {
    const matchesCycle =
      cycleFilter === 'all' || group.billing_cycle_type === cycleFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      group.name.toLowerCase().includes(q) ||
      (group.notes && group.notes.toLowerCase().includes(q)) ||
      (group.chat_id && group.chat_id.toLowerCase().includes(q));
    return matchesCycle && matchesSearch;
  });

  const totalGroups = groups.length;
  const activeCycleGroups = groups.filter((g) => Boolean(g.active_cycle_id)).length;
  const totalAccounts = groups.reduce((sum, g) => sum + (g.account_count || 0), 0);

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[400px] max-w-7xl flex-col items-center justify-center gap-3">
        <Spinner />
        <p className="text-sm text-foreground-muted">載入群組資料中</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 pb-10">
      {/* 頁頭 */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground-intense">
            Telegram 群組管理
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            管理團購共享群組、關聯訂閱帳號與每期收款進度。
          </p>
        </div>
        <Button
          variant="primary"
          size="md"
          onClick={() => {
            setEditingGroup(null);
            setDialogOpen(true);
          }}
        >
          <Plus size={16} strokeWidth={1.5} data-icon="start" />
          新增群組
        </Button>
      </div>

      {/* 統計摘要卡 */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card contentProps={{ className: 'p-4' }}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-foreground-muted">總群組數</span>
            <Users size={16} strokeWidth={1.5} className="text-foreground-subtle" />
          </div>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-foreground-intense">
            {totalGroups}
          </p>
        </Card>

        <Card contentProps={{ className: 'p-4' }}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-foreground-muted">收款進行中</span>
            <Radio size={16} strokeWidth={1.5} className="text-success-emphasis" />
          </div>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-foreground-intense">
            {activeCycleGroups}
          </p>
        </Card>

        <Card contentProps={{ className: 'p-4' }}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-foreground-muted">關聯帳號總數</span>
            <Wallet size={16} strokeWidth={1.5} className="text-foreground-subtle" />
          </div>
          <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-foreground-intense">
            {totalAccounts}
          </p>
        </Card>
      </div>

      {/* 搜尋與週期篩選列 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-xs">
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜尋群組名稱、Chat ID 或備註"
            startSlot={<Search size={16} strokeWidth={1.5} className="text-foreground-subtle" />}
            clearable
            onClear={() => setSearchQuery('')}
            aria-label="搜尋群組"
          />
        </div>

        <ToggleGroup
          aria-label="收費週期篩選"
          value={[cycleFilter]}
          onValueChange={(next) => {
            if (next.length > 0) {
              setCycleFilter(next[next.length - 1] as CycleFilter);
            }
          }}
          className="flex flex-wrap rounded-lg border border-border bg-background-subtle p-1"
        >
          {CYCLE_FILTER_OPTIONS.map((option) => (
            <Toggle
              key={option.value}
              value={option.value}
              className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-foreground-muted transition-colors hover:text-foreground data-pressed:bg-primary data-pressed:text-primary-foreground"
            >
              {option.label}
            </Toggle>
          ))}
        </ToggleGroup>
      </div>

      {/* 群組列表 */}
      {filteredGroups.length === 0 ? (
        <Card contentProps={{ className: 'items-center justify-center py-12 text-center gap-2' }}>
          <AlertCircle size={20} strokeWidth={1.5} className="text-foreground-subtle" />
          <p className="text-sm font-medium text-foreground-intense">
            {searchQuery || cycleFilter !== 'all' ? '沒有符合篩選條件的群組' : '尚未建立任何群組'}
          </p>
          <p className="text-xs text-foreground-muted">
            {searchQuery || cycleFilter !== 'all'
              ? '請調整搜尋關鍵字或收費週期篩選條件。'
              : '點擊右上角「新增群組」建立第一個收款群組。'}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredGroups.map((group) => (
            <GroupCard
              key={group.id}
              group={group}
              onEdit={(target) => {
                setEditingGroup(target);
                setDialogOpen(true);
              }}
              onDelete={(target) => setDeletingGroup(target)}
            />
          ))}
        </div>
      )}

      {/* 新增 / 編輯對話框 */}
      <CreateGroupDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditingGroup(null);
        }}
        onSubmit={handleSubmit}
        editingGroup={editingGroup}
      />

      {/* 刪除確認 AlertDialog */}
      <AlertDialog
        open={Boolean(deletingGroup)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeletingGroup(null);
        }}
      >
        <AlertDialogContent frame={false}>
          <AlertDialogHeader>
            <AlertDialogTitle>刪除群組</AlertDialogTitle>
            <AlertDialogDescription>
              確定要刪除「{deletingGroup?.name}」嗎？若群組仍有關聯訂閱或帳單週期，系統將會阻擋刪除並提示先行清理。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" disabled={deleting}>取消</Button>} />
            <Button
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={deleting}
            >
              {deleting && <Spinner currentColor data-icon="start" />}
              確認刪除
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
