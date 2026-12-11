---
description: Subscription Master 專案架構脈絡、核心帳務不變量、Appica UI + Unslop 設計規範與開發守則
---

# Subscription Master — Antigravity 專案開發規範 (`GEMINI.md`)

本專案為自架（Self-hosted）的全端多區訂閱與儲值帳號管理帳本系統，單一 Docker 容器打包前端靜態資源、Express API、SQLite 資料庫（WAL 模式）與 `node-cron` 自動扣款／Telegram 催繳排程。

---

## 1. 模型分層與省 Token 協作原則

本專案嚴格執行 **Carbon（思考規劃）+ Hydrogen/Flash（編程與測試）** 雙層分工（詳見 `.agents/rules/model-tiering.md`）：
- **Carbon（主代理）**：專注於需求釐清、`/plan` 架構與介面設計、帳務與權限邏輯審查、最終驗收。
- **Hydrogen / Flash（`Model: "flash"` / `"flash_lite"`）**：所有實際程式碼撰寫（委派 `coder-flash`）、測試與 Lint/Build 執行（委派 `ops-light`）、跨檔搜尋（委派 `explore-light` / `research`）一律交由輕量模型處理。

---

## 2. 技術棧與目錄結構

### 前端（根目錄 `src/`）
- **核心框架**：React 19 + TypeScript + Vite 7（`/api` 代理至 `http://localhost:3000`）
- **UI 與樣式系統**：`@appica/ui-react` (`^1.6.0`) + Tailwind CSS v4.3+ (`@tailwindcss/vite`) + `lucide-react`
- **資料獲取與路由**：SWR + React Router v7（頁面採用 `React.lazy` 動態載入）
- **資料視覺化**：Recharts 3 搭配 Appica UI Chart Layer（`src/components/chart.tsx`）與 `--chart-1` ~ `--chart-5` 語義色票
- **字體系統**：`Noto Sans TC`（繁體中文無襯線介面字體）+ `JetBrains Mono`（`tabular-nums` 等寬帳本金額與幣別碼）

### 後端（`server/src/`）
- **核心框架**：Node.js + Express 4 + TypeScript（`tsx` 執行開發與測試）
- **資料庫**：`better-sqlite3`（Schema 位於 `server/src/schema.sql`，啟動增量遷移位於 `server/src/db.ts`，強制啟用 `PRAGMA foreign_keys = ON`）
- **排程與整合**：`node-cron`（每日自動扣款 `sync.ts` 與 Telegram 催繳 `telegramReminder.ts`）、Telegram Bot Long-Polling（`telegramBot.ts`）
- **認證保護**：`sessionOrBasicAuth`（7 天 HMAC-SHA256 Session Cookie + HTTP Basic Auth 雙軌支援）

---

## 3. 四大核心帳務與業務不變量（Invariants）

任何程式碼修改皆**不得違反**以下業務約束：

1. **帳號地區與貨幣鎖定**：
   - 每個儲值帳號（`accounts.currency`）鎖定單一貨幣（如 `HKD`、`TRY`、`USD`、`TWD`、`ARS`）。
   - 旗下訂閱計價貨幣與批次禮品卡加值必須與帳號貨幣一致，前後端雙重檢查並阻擋跨幣別混充。
2. **餘額異動單一真實來源（Single Source of Truth）**：
   - `PUT /api/accounts` **絕不更新 `balance`**。
   - 一切餘額變動只能透過以下三個具備 SQLite Transaction 的管道執行，並同步寫入 `history`（手動調帳另寫入 `balance_adjustments` 與 `audit_logs`）：
     1. 手動調帳：`PATCH /api/accounts/:id/balance`
     2. 禮品卡加值：`POST /api/recharge`
     3. 自動扣款同步：`POST /api/sync`（或每日排程 `runSync()`，以 `subscriptions.last_deducted_date` 防止同日重複扣款）
3. **每筆訂閱獨立調價排程**：
   - 調價金額與生效日（`next_price` / `effective_date`）儲存於每筆 `subscriptions` 上；`services` 表上的調價欄位僅作為新增訂閱時的預設繼承範本。
   - 計算當前有效月支出或扣款時，若 `effective_date <= today` 且 `next_price != null`，必須採用 `next_price`（前端統一呼叫 `src/lib/pricing.ts`）。
4. **Telegram 催繳兩段式人工確認**：
   - 成員於 Telegram Bot 點擊「我已繳費」僅記錄 `member_payments.payment_reported_at`，**絕不可自動將 `paid` 設為 `1`**。必須由管理員於後台核對入帳後點擊「確認收款」，才會正式標記已繳費並同步 `members.payment_status`。

---

## 4. UI 設計與程式碼品質守則（`/appicaui` + `/unslop` + `/ui-ux-pro-max`）

- **語言與提交格式**：所有對話、註解使用**繁體中文**；識別字與檔名使用英文；Git Commit 採 `type: 繁體中文描述`（例如 `feat: 新增帳號收支時間軸抽屜`）。
- **模組化行數上限**：單一檔案原則上不超過 `350` 行；對話框（Dialog/Drawer）、表格列與子卡片應拆分為獨立元件檔。
- **Appica UI 嚴格規範**：
  - 逐元件自子路徑匯入（例如 `import { Button } from '@appica/ui-react/button'`），使用前務必對照 `node_modules/@appica/ui-react/dist/components/<name>/<name>.d.ts`。
  - 僅使用 Role-based Tokens（`bg-background`、`bg-background-subtle`、`text-foreground`、`text-foreground-muted`、`border-border`），**禁止**手寫 hex 色碼、px 圓角或 `bg-gray-*` 色相工具類。
  - 表單送出鈕必加 `type="submit"`；按鈕內圖示必標 `data-icon="start"` / `"end"`；彈窗觸發器使用 `render={<Button ... />}` 避免 button 巢狀。
  - 修改前端後必須通過 `node .agents/skills/appica-ui-react/scripts/check.mjs src`。
- **Unslop 沉著帳本美學**：
  - 零 Emoji 圖示（統一使用 `16px / strokeWidth 1.5` Lucide 線條圖示）、零毛玻璃重陰影炫光、零感嘆號或 `歡迎回來` 問候語、零 `hover:scale` 卡片漂浮放大。
  - 所有金額、匯率、收款進度與日期數字一律套用 `font-mono tabular-nums` 對齊；最小字級不低於 `12px` (`text-xs`)。
  - 刪除等破壞性確認一律使用 Appica `AlertDialog`，禁止使用瀏覽器原生 `window.confirm()` 或 `window.prompt()`。

---

## 5. 常用開發與驗證指令

```bash
# 前端開發、測試、型別與規範檢查
npm run dev
npm test
npx tsc -b --noEmit
npm run lint
node .agents/skills/appica-ui-react/scripts/check.mjs src
npm run build

# 後端開發、測試與建置
cd server && npm run dev
cd server && npm test
cd server && npm run build
```
