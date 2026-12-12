# API 文檔

本文檔描述 Subscription Master 自架版（Express + SQLite）的所有 API 端點，規格與 `server/src/routes/*.ts` 實作一致。

## 基礎 URL

```text
http://<你的VPS>:3000/api
```

Docker Compose 部署預設對外埠為 `28174`（視 `.env` 的 `PANEL_APP_PORT_HTTP` 而定），同源前端透過 `/api` 代理或直接請求。

---

## 認證（雙軌機制）

所有 `/api/*` 端點（`/api/auth/*` 除外）均受 `sessionOrBasicAuth` 中介層保護，支援以下兩種認證方式（擇一即可）：

1. **Session Cookie（瀏覽器網頁登入）**：
   - 呼叫 `POST /api/auth/login` 傳入 `{ "username": "...", "password": "..." }`（對應 `.env` 的 `APP_USERNAME` / `APP_PASSWORD`）。
   - 驗證成功後伺服器會寫入 7 天效期的 HMAC-SHA256 簽章 `sm_session` Cookie（`HttpOnly; Path=/; SameSite=Lax`，透過 HTTPS 連線時自動附加 `Secure`）。
   - 登出呼叫 `POST /api/auth/logout`，查詢目前登入狀態呼叫 `GET /api/auth/me`。
2. **HTTP Basic Auth（給 `curl` / 自動化腳本用）**：
   - 使用 `.env` 中的 `APP_USERNAME`（預設 `admin`）與 `APP_PASSWORD` 進行 Basic Auth：
     ```bash
     curl -u admin:your-password http://<你的VPS>:3000/api/accounts
     ```

> **安全性與開發模式說明**：
> - 全域針對登入失敗（HTTP `401`）設有 Rate Limit（每 15 分鐘最多 20 次失敗嘗試，超過回傳 `429`）。
> - 若未設定 `APP_PASSWORD`（僅限本機開發模式），系統不要求認證，且 `GET /api/auth/me` 會直接回傳 `{ "authenticated": true, "username": "..." }`，而 `POST /api/auth/login` 會回傳 `400`。

### POST /api/auth/login

**請求體：**
```json
{
  "username": "admin",
  "password": "your-password"
}
```

**響應（200）：**
```json
{
  "message": "登入成功"
}
```

### POST /api/auth/logout

清除 `sm_session` Cookie。

**響應（200）：**
```json
{
  "message": "已登出"
}
```

### GET /api/auth/me

**響應（200）：**
```json
{
  "authenticated": true,
  "username": "admin"
}
```

---

## 健康檢查 (Health)

### GET /health

不需認證，供 Docker / 反向代理健康檢查使用。

**響應（200）：**
```json
{
  "status": "ok"
}
```

---

## 帳號管理 (Accounts)

每個帳號鎖定單一 `currency`（支援 `HKD`、`TRY`、`USD`、`TWD`、`ARS`）與 `account_type`（`apple`、`google`、`other`）。

### GET /api/accounts

獲取所有帳號列表，包含關聯的訂閱和成員信息。

**響應示例（200）：**
```json
[
  {
    "id": "uuid",
    "apple_id": "example@icloud.com",
    "account_type": "apple",
    "balance": 150.0,
    "currency": "HKD",
    "service_id": null,
    "start_date": null,
    "last_sync_date": "2026-01-15T10:30:00.000Z",
    "subscriptions": [
      {
        "id": "sub-uuid",
        "account_id": "uuid",
        "service_id": "service-uuid",
        "service_name": "YouTube Premium",
        "base_price": 15.0,
        "currency": "HKD",
        "cycle": "monthly",
        "start_date": "2026-01-01",
        "group_name": "家庭方案",
        "telegram_group_id": "group-uuid",
        "telegram_group_name": "家庭群組",
        "service_account": "yt-login@gmail.com",
        "next_price": null,
        "effective_date": null,
        "last_deducted_date": "2026-01-01",
        "members": [
          {
            "id": "member-uuid",
            "subscription_id": "sub-uuid",
            "email": "member1@gmail.com",
            "payment_status": 1,
            "memo": null,
            "telegram_chat_id": null,
            "telegram_bind_token": null,
            "telegram_bound_at": null
          }
        ]
      }
    ]
  }
]
```

### POST /api/accounts

創建新帳號。

**請求體：**
```json
{
  "apple_id": "example@icloud.com",
  "account_type": "apple",
  "currency": "HKD",
  "balance": 100.0
}
```
- `apple_id`（必填）：帳號名稱
- `account_type`（選填，預設 `"apple"`）：`apple` | `google` | `other`
- `currency`（選填，預設 `"HKD"`）：`HKD` | `TRY` | `USD` | `TWD` | `ARS`
- `balance`（選填，預設 `0`）：初始餘額

**響應（201）：**
```json
{
  "id": "uuid",
  "message": "Account created successfully"
}
```

### PUT /api/accounts

更新現有帳號基本資料。

> **帳務不變量**：`PUT /api/accounts` **絕不更新 `balance`**（即使請求體傳入 `balance` 欄位也會被完全忽略）。任何手動餘額異動一律須透過 `PATCH /api/accounts/:id/balance` 執行，以確保留下 `balance_adjustments` 與 `audit_logs` 紀錄。

**請求體：**
```json
{
  "id": "uuid",
  "apple_id": "example@icloud.com",
  "account_type": "apple",
  "currency": "HKD"
}
```

**響應（200）：**
```json
{
  "message": "Account updated successfully"
}
```

### PATCH /api/accounts/:id/balance

手動調整特定帳號的餘額（Single Source of Truth）。會在單一 SQLite Transaction 內同時更新 `accounts.balance`、寫入 `balance_adjustments` 與 `audit_logs`。

**路徑參數：**
- `id`（必填）：帳號 UUID

**請求體：**
```json
{
  "adjustment_amount": 50.0,
  "reason": "核對 App Store 實際餘額補差額",
  "operator": "admin"
}
```
- `adjustment_amount`（必填，數值，可正可負）：增減金額（`new_balance = old_balance + adjustment_amount`）
- `reason`（必填）：調帳原因
- `operator`（必填）：操作人

**響應（200）：**
```json
{
  "id": "adj_uuid",
  "account_id": "uuid",
  "old_balance": 100.0,
  "new_balance": 150.0,
  "adjustment_amount": 50.0,
  "reason": "核對 App Store 實際餘額補差額",
  "operator": "admin",
  "created_at": "2026-01-15T10:30:00.000Z"
}
```

### DELETE /api/accounts?id={uuid}

刪除帳號。若該帳號仍有訂閱或 `member_payments` 關聯，將回傳 `400` 阻擋刪除；成功刪除時會一併清除該帳號的 `history` 與 `balance_adjustments`。

**查詢參數：**
- `id`（必填）：帳號 UUID

---

## 服務管理 (Services)

服務表中的 `next_price` / `effective_date` 僅作為「新增訂閱」時的預設繼承範本，每筆訂閱獨立管理實際調價排程。

### GET /api/services

獲取所有服務列表。

**響應示例（200）：**
```json
[
  {
    "id": "uuid",
    "name": "YouTube Premium",
    "base_price": 15.0,
    "currency": "HKD",
    "cycle": "monthly",
    "next_price": null,
    "effective_date": null
  }
]
```

### POST /api/services

創建新服務。

**請求體：**
```json
{
  "name": "YouTube Premium",
  "base_price": 15.0,
  "currency": "HKD",
  "cycle": "monthly",
  "next_price": 18.0,
  "effective_date": "2026-06-01"
}
```
- `cycle`（必填）：`monthly` | `yearly`
- `base_price`（必填）：大於 `0` 的數值

**響應（201）：**
```json
{
  "id": "uuid",
  "message": "Service created successfully"
}
```

### PUT /api/services

更新現有服務（需帶入 `id` 及完整驗證欄位 `name`、`base_price`、`currency`、`cycle`）。

### DELETE /api/services?id={uuid}

刪除服務。若仍有訂閱引用此服務會回傳 `400` 阻擋。

---

## 訂閱關係管理 (Subscriptions)

### GET /api/subscriptions

獲取訂閱關係列表（支援 `?account_id={uuid}` 篩選）。

**響應示例（200）：**
```json
[
  {
    "id": "uuid",
    "account_id": "account-uuid",
    "service_id": "service-uuid",
    "group_name": "家庭方案",
    "start_date": "2026-01-01",
    "telegram_group_id": "group-uuid",
    "telegram_group_name": "家庭群組",
    "service_account": "yt-login@gmail.com",
    "next_price": 18.0,
    "effective_date": "2026-06-01",
    "last_deducted_date": "2026-01-01",
    "service_name": "YouTube Premium",
    "base_price": 15.0,
    "currency": "HKD",
    "cycle": "monthly"
  }
]
```

### POST /api/subscriptions

創建新訂閱關係。系統會驗證服務 `currency` 必須與目標帳號 `currency` 一致，否則回傳 `400`。若未指定 `next_price` / `effective_date`，將自動繼承服務設定的預設值。

**請求體：**
```json
{
  "account_id": "account-uuid",
  "service_id": "service-uuid",
  "group_name": "家庭方案",
  "start_date": "2026-01-15",
  "telegram_group_id": "group-uuid",
  "service_account": "yt-login@gmail.com",
  "next_price": 18.0,
  "effective_date": "2026-06-01"
}
```

### PUT /api/subscriptions?id={uuid}

更新訂閱設定（如切換所屬 Telegram 群組、調整個別調價計畫或服務登入帳號）。傳入 `"telegram_group_id": ""` 或 `null` 可解除與群組的關聯。

**請求體：**
```json
{
  "group_name": "家庭方案",
  "start_date": "2026-01-15",
  "telegram_group_id": "group-uuid",
  "service_account": "yt-login@gmail.com",
  "next_price": 18.0,
  "effective_date": "2026-06-01"
}
```

### DELETE /api/subscriptions?id={uuid}

刪除訂閱關係（可在帳號詳情抽屜或訂閱關係對應頁觸發）。若找不到對應訂閱回傳 `404`，若仍有成員關聯到此訂閱會回傳 `400` 阻擋；刪除成功會寫入包含 `group_name` 的審計日誌。

---

## 成員管理 (Members)

### GET /api/members

獲取成員列表（支援 `?subscription_id={uuid}` 篩選）。

**響應示例（200）：**
```json
[
  {
    "id": "uuid",
    "subscription_id": "sub-uuid",
    "email": "member@gmail.com",
    "payment_status": 0,
    "memo": null,
    "telegram_chat_id": "123456789",
    "telegram_bind_token": null,
    "telegram_bound_at": "2026-01-10T08:00:00.000Z"
  }
]
```

### POST /api/members

創建新成員。若該訂閱所屬 Telegram 群組目前有進行中（`status = 'active'`）的帳單週期，系統會自動為此成員補建對應的待繳 `member_payments` 紀錄。

**請求體：**
```json
{
  "subscription_id": "sub-uuid",
  "email": "member@gmail.com",
  "payment_status": false,
  "memo": "備註"
}
```

### PUT /api/members

更新成員資訊（必填 `id`、`email`，後端會自動對 `email` 進行 `trim()` 並驗證非空，否則回傳 `400`）。若請求體包含 `payment_status`，會同步更新進行中帳單週期的 `member_payments` 狀態。

### DELETE /api/members?id={uuid}

刪除成員。若該成員仍有繳費紀錄（`member_payments`）會回傳 `400` 阻擋，需先在帳單週期中處理。

### POST /api/members/:id/telegram-bind-link

產生一次性的 Telegram 綁定連結。管理員複製連結傳給成員本人，對方在 Telegram 點開並按 Start 即完成綁定（需要伺服器已設定 `TELEGRAM_BOT_TOKEN`）。

**響應示例（200）：**
```json
{
  "bind_url": "https://t.me/your_bot?start=<token>"
}
```

### DELETE /api/members/:id/telegram-bind

解除該成員的 Telegram 綁定（清空 `telegram_chat_id`、`telegram_bind_token`、`telegram_bound_at`），並寫入審計日誌。

**響應示例（200）：**
```json
{
  "message": "Telegram binding removed"
}
```

---

## Telegram 群組管理 (Telegram Groups)

### GET /api/telegram-groups

獲取 Telegram 群組列表或單一群組詳情。

**查詢參數：**
- `billing_cycle_type`（選填）：`monthly` | `biannually` | `yearly`
- `id`（選填）：指定群組 UUID 時改為回傳單筆詳情（含 `subscriptions` 與 `billing_cycles` 明細）

**列表響應示例（200）：**
```json
[
  {
    "id": "uuid",
    "name": "家庭群組",
    "telegram_link": "https://t.me/your-group",
    "start_date": "2026-01-01",
    "billing_cycle_type": "monthly",
    "chat_id": "-1001234567890",
    "notes": null,
    "created_at": "2026-01-01T00:00:00.000Z",
    "updated_at": "2026-01-01T00:00:00.000Z",
    "account_count": 2,
    "active_cycle_id": "cycle-uuid",
    "paid_members": 3,
    "total_members": 5,
    "active_cycle_amount": 30.0
  }
]
```
- `active_cycle_id`：目前進行中（`status = 'active'`）的最新帳單週期 ID（無進行中週期時為 `null`）
- `paid_members` / `total_members`：進行中帳單週期的已繳費與總成員數
- `active_cycle_amount`：進行中帳單週期的每人應繳金額

### POST /api/telegram-groups

創建新 Telegram 群組。

**請求體：**
```json
{
  "name": "家庭群組",
  "start_date": "2026-01-01",
  "billing_cycle_type": "monthly",
  "telegram_link": "https://t.me/your-group",
  "chat_id": "-1001234567890",
  "notes": "備註"
}
```
- 必填：`name`、`start_date`、`billing_cycle_type`（`monthly` | `biannually` | `yearly`）
- 若要指定哪些訂閱屬於此群組，請呼叫 `PUT /api/subscriptions?id={uuid}` 帶入 `{ "telegram_group_id": "<群組 id>" }`。

### PUT /api/telegram-groups?id={uuid}

更新現有 Telegram 群組。支援傳入空字串 `""`（或 `null`）來清空 `telegram_link`、`chat_id`、`notes` 欄位（例如解除群組 `chat_id` 綁定）。

**請求體：**
```json
{
  "name": "家庭群組",
  "telegram_link": "",
  "chat_id": "",
  "notes": ""
}
```

### DELETE /api/telegram-groups?id={uuid}

刪除群組。若仍有訂閱或帳單週期關聯到此群組會回傳 `400` 阻擋。

---

## 批次加值 (Recharge)

### POST /api/recharge

執行禮品卡批次加值。支援兩種請求格式：**物件陣列**（每個帳號可各自指定金額與序號）或**批次物件**（多個帳號套用同一金額）。

> **地區貨幣檢查**：同一批加值中的所有帳號必須屬於同一 `currency`，若混雜不同幣別將直接回傳 `400` 阻擋。每筆成功加值會在單一 Transaction 內更新帳號餘額，並同步寫入 `history`、`balance_adjustments` 與 `audit_logs`。

**請求體（格式一：項目陣列）：**
```json
[
  {
    "account_id": "account-uuid",
    "amount": 100.0,
    "gift_card": "XXXX-XXXX-XXXX",
    "reason": "禮品卡加值",
    "operator": "admin"
  }
]
```

**請求體（格式二：多帳號同額批次）：**
```json
{
  "account_ids": ["account-uuid-1", "account-uuid-2"],
  "amount": 100.0,
  "gift_card": "XXXX-XXXX-XXXX",
  "reason": "Batch recharge",
  "operator": "admin"
}
```

**響應示例（201）：**
```json
{
  "message": "Batch recharge completed",
  "processed": 1,
  "success": 1,
  "failed": 0,
  "results": [
    {
      "account_id": "account-uuid",
      "apple_id": "example@icloud.com",
      "success": true,
      "new_balance": 250.0
    }
  ]
}
```

---

## 餘額調整紀錄 (Balance Adjustments)

### GET /api/balance-adjustments

查詢餘額調整紀錄（包含手動調帳與禮品卡加值產生的調帳軌跡）。

**查詢參數：**
- `account_id`（選填）：篩選特定帳號
- `operator`（選填）：篩選操作人
- `start_date` / `end_date`（選填）：時間區間篩選（ISO 字串）
- `limit`（選填，預設 `100`）
- `offset`（選填，預設 `0`）

**響應示例（200）：**
```json
{
  "data": [
    {
      "id": "adj_uuid",
      "account_id": "account-uuid",
      "apple_id": "example@icloud.com",
      "old_balance": 100.0,
      "new_balance": 150.0,
      "adjustment_amount": 50.0,
      "reason": "核對實際餘額",
      "operator": "admin",
      "ip_address": "127.0.0.1",
      "user_agent": "Mozilla/5.0 ...",
      "created_at": "2026-01-15T10:30:00.000Z"
    }
  ],
  "pagination": {
    "total": 1,
    "limit": 100,
    "offset": 0,
    "has_more": false
  }
}
```

### POST /api/balance-adjustments

建立手動餘額調整紀錄並更新帳號餘額（與 `PATCH /api/accounts/:id/balance` 相同核心邏輯；新整合建議使用 `PATCH /api/accounts/:id/balance`）。

**請求體：**
```json
{
  "account_id": "account-uuid",
  "adjustment_amount": 50.0,
  "reason": "手動調整",
  "operator": "admin"
}
```

---

## 同步與扣款 (Sync)

### POST /api/sync

手動觸發每日扣款同步（`runSync()`）。若 `.env` 有設定 `SYNC_SECRET`，則需附加請求標頭 `Authorization: Bearer <SYNC_SECRET>`。

此端點會：
1. 依各訂閱獨立有效價格（若 `effective_date <= today` 且 `next_price != null`，採用 `next_price`，否則採用 `base_price`）計算當日應扣金額（年費分攤為 `/ 12`）。
2. 透過 `subscriptions.last_deducted_date` 防止同一天重複扣款。
3. 扣除對應帳號餘額、寫入 `history` 扣款紀錄，並於帳號預估可用月數 `< 2` 個月時發送 Telegram 低餘額警報。

**響應示例（200）：**
```json
{
  "message": "Monthly deduction executed successfully",
  "processed": 2,
  "alerts_sent": 1
}
```

---

## 歷史記錄與趨勢 (History)

`history` 為只讀帳本流水（僅由禮品卡加值或自動扣款 Transaction 寫入，刻意不提供 `POST` 寫入端點）。

### GET /api/history

獲取帳號餘額異動歷史記錄。

**查詢參數：**
- `account_id`（選填）：僅查詢特定帳號的異動紀錄
- `limit`（選填）：限制回傳筆數（上限 `500`）

**響應示例（200）：**
```json
[
  {
    "id": "uuid",
    "account_id": "account-uuid",
    "apple_id": "example@icloud.com",
    "currency": "HKD",
    "type": "recharge",
    "amount": 100.0,
    "memo": "禮品卡加值",
    "created_at": "2026-01-15T10:30:00.000Z"
  }
]
```

### GET /api/history/trend?months=6

計算過去 `N` 個月（含當月）每月月底總餘額與月內加值／扣款統計（所有幣別依伺服器匯率表折合為 `HKD`）。

**查詢參數：**
- `months`（選填，預設 `6`，限制範圍 `2` 至 `24`）

**響應示例（200）：**
```json
[
  {
    "month": "2025-08",
    "label": "8月",
    "balance": 1200.5,
    "recharged": 500.0,
    "deducted": 210.0
  }
]
```

---

## 帳單週期 (Billing Cycles)

### GET /api/billing-cycles

獲取帳單週期列表或單筆詳情。

**查詢參數：**
- `telegram_group_id`（選填）：篩選特定群組
- `status`（選填）：`active` | `completed` | `refunded`
- `id`（選填）：指定週期 UUID 時回傳單筆詳情，含 `member_payments` 與 `stats`（`total_members`、`paid_members`、`unpaid_members`、`total_amount`、`collection_rate`）

**列表響應示例（200）：**
```json
[
  {
    "id": "uuid",
    "telegram_group_id": "group-uuid",
    "group_name": "家庭群組",
    "billing_cycle_type": "monthly",
    "start_date": "2026-01-01",
    "end_date": "2026-01-31",
    "status": "active",
    "total_amount": null,
    "amount_per_member": 30.0,
    "total_members": 5,
    "paid_members": 3,
    "collection_rate": "60.00",
    "created_at": "2026-01-01T00:00:00.000Z",
    "last_group_reminded_at": null
  }
]
```

### POST /api/billing-cycles

建立新帳單週期，並自動為該群組下所有訂閱的成員建立 `member_payments` 待繳紀錄。

**請求體：**
```json
{
  "telegram_group_id": "group-uuid",
  "start_date": "2026-02-01",
  "end_date": "2026-02-28",
  "amount_per_member": 30.0,
  "status": "active"
}
```

### PUT /api/billing-cycles?id={uuid}

更新帳單週期（`start_date`、`end_date`、`amount_per_member`、`status`: `active` | `completed` | `refunded`）。

### DELETE /api/billing-cycles?id={uuid}

刪除帳單週期。若該週期已有已付款成員紀錄會回傳 `400` 阻擋。

---

## 成員付款 (Member Payments)

### GET /api/member-payments

獲取成員付款記錄。

> **兩段式人工確認機制**：`payment_reported_at` 是成員在 Telegram Bot 點擊「我已繳費」自行回報的時間——這僅代表待確認，**絕不會**自動將 `paid` 設為 `1`。必須由管理員透過 `PUT /api/member-payments?id={uuid}` 帶入 `{ "paid": true }` 確認收款，才會正式將 `paid` 設為 `1` 並同步 `members.payment_status`。

**查詢參數：**
- `billing_cycle_id`（選填）
- `account_id`（選填）
- `status`（選填）：`paid` | `unpaid` | `refunded`
- `id`（選填）：單筆付款紀錄 UUID

**響應示例（200）：**
```json
[
  {
    "id": "uuid",
    "billing_cycle_id": "cycle-uuid",
    "account_id": "account-uuid",
    "member_id": "member-uuid",
    "member_email": "member@gmail.com",
    "member_memo": null,
    "group_name": "家庭群組",
    "subscription_id": "sub-uuid",
    "service_name": "YouTube Premium",
    "apple_id": "example@icloud.com",
    "amount": 30.0,
    "amount_per_member": 30.0,
    "start_date": "2026-01-01",
    "end_date": "2026-01-31",
    "cycle_status": "active",
    "status": "pending",
    "paid": 0,
    "paid_at": null,
    "refunded_at": null,
    "refund_amount": null,
    "payment_reported_at": "2026-01-15T10:00:00.000Z",
    "last_reminded_at": "2026-01-14T01:00:00.000Z",
    "created_at": "2026-01-01T00:00:00.000Z"
  }
]
```

### POST /api/member-payments

為指定帳單週期補建單筆成員付款紀錄（必填 `billing_cycle_id`、`member_id`，選填 `paid`）。

### PUT /api/member-payments?id={uuid}

管理員確認或取消成員收款狀態（`completed` 狀態的帳單週期不可修改），同步更新 `members.payment_status`。

**請求體：**
```json
{
  "paid": true
}
```

### POST /api/member-payments/refund

登記成員退款（僅限已付款紀錄，且 `refund_amount` 必須大於 `0` 並不可超過該週期 `amount_per_member`）。

**請求體：**
```json
{
  "member_payment_id": "payment-uuid",
  "refund_amount": 15.0
}
```

**響應示例（200）：**
```json
{
  "id": "payment-uuid",
  "member_id": "member-uuid",
  "billing_cycle_id": "cycle-uuid",
  "paid": 1,
  "refund_amount": 15.0,
  "refunded_at": "2026-01-20T09:00:00.000Z"
}
```

---

## 審計日誌 (Audit)

### GET /api/audit

獲取系統審計日誌。

**查詢參數：**
- `action_type`（選填）：操作類型（如 `account_create`、`balance_adjustment`、`RECHARGE` 等）
- `entity_type`（選填）：實體類型（如 `account`、`service`、`subscription`、`member`、`telegram_group`、`billing_cycle`、`member_payment`）
- `entity_id`（選填）：實體 UUID
- `operator`（選填）：操作人
- `start_date` / `end_date`（選填）：時間區間篩選（ISO 字串）
- `limit`（選填，預設 `100`）
- `offset`（選填，預設 `0`）

**響應示例（200）：**
```json
{
  "data": [
    {
      "id": "uuid",
      "action_type": "account_create",
      "entity_type": "account",
      "entity_id": "account-uuid",
      "old_value": null,
      "new_value": {
        "apple_id": "example@icloud.com",
        "account_type": "apple",
        "balance": 100
      },
      "reason": "Account created",
      "operator": "system",
      "ip_address": "127.0.0.1",
      "user_agent": "Mozilla/5.0 ...",
      "created_at": "2026-01-15T10:30:00.000Z"
    }
  ],
  "pagination": {
    "total": 1,
    "limit": 100,
    "offset": 0,
    "has_more": false
  }
}
```

---

## 錯誤響應

所有端點在發生錯誤時會透過對應的 HTTP 狀態碼與 JSON 主體回傳錯誤訊息：

```json
{
  "error": "錯誤訊息描述"
}
```

常見 HTTP 狀態碼：
- `200` - 成功
- `201` - 創建成功
- `400` - 請求參數錯誤或違反業務防呆規則
- `401` - 未授權（Session 無效／過期或 Basic Auth 驗證失敗）
- `404` - 資源不存在
- `429` - 登入失敗次數過多（Rate Limit）
- `500` - 伺服器內部錯誤
- `502` - 外部服務（如 Telegram Bot API）連線失敗
