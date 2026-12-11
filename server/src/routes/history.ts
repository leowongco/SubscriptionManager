import { Router } from 'express';
import { db } from '../db';
import { convertToHKD } from '../lib/currency';

export const historyRouter = Router();

function round2(val: number): number {
  const rounded = Number(val.toFixed(2));
  return Object.is(rounded, -0) ? 0 : rounded;
}

function extractYearMonth(createdAt: unknown): string | null {
  if (typeof createdAt !== 'string' || !createdAt) return null;
  // SQLite CURRENT_TIMESTAMP ("YYYY-MM-DD HH:MM:SS") 與 ISO ("YYYY-MM-DDTHH:MM:SS.sssZ") 皆以 YYYY-MM 開頭
  if (/^\d{4}-\d{2}/.test(createdAt)) {
    return createdAt.slice(0, 7);
  }
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return null;
  const y = parsed.getUTCFullYear();
  const m = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

// 計算過去 N 個月（含當月）每月月底餘額與月內加值／扣款統計（折合 HKD）
historyRouter.get('/trend', (req, res) => {
  const rawMonths = req.query.months !== undefined ? parseInt(String(req.query.months), 10) : 6;
  const months = Number.isFinite(rawMonths) ? Math.min(24, Math.max(2, rawMonths)) : 6;

  const accounts = db.prepare('SELECT id, balance, currency FROM accounts').all() as Array<{
    id: string;
    balance: number | null;
    currency: string | null;
  }>;

  let currentTotalBalanceHKD = 0;
  for (const acc of accounts) {
    currentTotalBalanceHKD += convertToHKD(acc.balance || 0, acc.currency);
  }

  const now = new Date();
  const baseYear = now.getUTCFullYear();
  const baseMonthIndex = now.getUTCMonth(); // 0-11

  const monthList: Array<{ month: string; label: string }> = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(baseYear, baseMonthIndex - i, 1));
    const y = d.getUTCFullYear();
    const mNum = d.getUTCMonth() + 1;
    monthList.push({
      month: `${y}-${String(mNum).padStart(2, '0')}`,
      label: `${mNum}月`,
    });
  }

  const monthStats = new Map<string, { netChange: number; recharged: number; deducted: number }>();
  for (const item of monthList) {
    monthStats.set(item.month, { netChange: 0, recharged: 0, deducted: 0 });
  }

  const rows = db.prepare(`
    SELECT h.type, h.amount, h.created_at, a.currency
    FROM history h
    JOIN accounts a ON h.account_id = a.id
  `).all() as Array<{
    type: 'recharge' | 'deduction' | 'adjustment';
    amount: number;
    created_at: string;
    currency: string | null;
  }>;

  for (const row of rows) {
    const ym = extractYearMonth(row.created_at);
    if (!ym) continue;
    const stats = monthStats.get(ym);
    if (!stats) continue;

    const amt = Number(row.amount);
    if (!Number.isFinite(amt)) continue;

    if (row.type === 'recharge') {
      const hkd = convertToHKD(Math.abs(amt), row.currency);
      stats.recharged += hkd;
      stats.netChange += hkd;
    } else if (row.type === 'deduction') {
      // sync.ts 寫入 deduction 時 amount 為負數（-h.deduction），以 Math.abs 統一統計扣款正額與淨負變動
      const hkd = convertToHKD(Math.abs(amt), row.currency);
      stats.deducted += hkd;
      stats.netChange -= hkd;
    } else if (row.type === 'adjustment') {
      const hkd = convertToHKD(amt, row.currency);
      stats.netChange += hkd;
    }
  }

  // 由最新月份（當月）往回反推各月底餘額
  const result = new Array<{
    month: string;
    label: string;
    balance: number;
    recharged: number;
    deducted: number;
  }>(monthList.length);

  let runningBalance = currentTotalBalanceHKD;
  for (let i = monthList.length - 1; i >= 0; i--) {
    const { month, label } = monthList[i];
    const stats = monthStats.get(month)!;
    result[i] = {
      month,
      label,
      balance: round2(runningBalance),
      recharged: round2(stats.recharged),
      deducted: round2(stats.deducted),
    };
    runningBalance -= stats.netChange;
  }

  res.json(result);
});

// 只讀端點：history 是餘額異動的副產物（由 recharge/sync/balance-adjustment 各自的
// transaction 寫入），刻意不提供 POST——那會變成一個可以憑空插入歷史紀錄、
// 卻不會真的改動 accounts.balance 的後門，讓帳目跟實際餘額脫鉤。
historyRouter.get('/', (req, res) => {
  const accountId = req.query.account_id as string | undefined;
  const rawLimit = req.query.limit !== undefined ? parseInt(String(req.query.limit), 10) : null;

  let query = `
    SELECT h.*, a.apple_id, a.currency
    FROM history h
    JOIN accounts a ON h.account_id = a.id
  `;
  const params: any[] = [];

  if (accountId) {
    query += ' WHERE h.account_id = ?';
    params.push(accountId);
  }

  query += ' ORDER BY h.created_at DESC';

  if (rawLimit !== null && Number.isInteger(rawLimit) && rawLimit > 0) {
    query += ' LIMIT ?';
    params.push(Math.min(rawLimit, 500));
  }

  const results = db.prepare(query).all(...params);
  res.json(results);
});
