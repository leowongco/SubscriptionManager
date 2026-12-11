# Subscription Master 設計系統規範（DESIGN.md）

本文件整合 **Appica UI (`@appica/ui-react`)**、**ui-ux-pro-max** 與 **Unslop** 設計原則，定義 Subscription Master 全端訂閱與儲值帳本管理系統的視覺語言、Token 對照與介面品質標準。

---

## 1. 設計方向：沉著帳本美學（Calm Ledger Aesthetic）

本系統為高密度自架帳本與多幣別儲值管理工作台，服務對象需要快速掃視多帳號餘額、Runway 預警、調價排程與群組收款進度。介面設計以「可信賴的財務帳本」為核心定位，捨棄裝飾性特效，將視覺層級集中於數字可讀性與操作清晰度。

### 五維設計守則（Unslop 5-Pass Alignment）

1. **空間與密度（4px Grid + Nested Radius）**
   - 基礎間距單位為 `4px`（Tailwind `1`），元件內距遵循 `8px`（`p-2`）、`12px`（`p-3`）、`16px`（`p-4`）、`24px`（`p-6`）。
   - 圓角採巢狀縮放（Nested Radius）：全域基準 `--radius: 0.5rem`（`8px`），內層按鈕、輸入框與標籤使用 `rounded-sm` / `rounded-md`，外層卡片與彈窗依 Appica UI `--radius-*` 比例尺自動縮放，禁止使用裸 `px` 圓角。
2. **色彩克制（石墨中性階梯 + 克制語義色）**
   - 採用 Appica UI 原生無色相（Achromatic）主強調色：淺色模式近黑主鈕配白字、深色模式近白主鈕配深字，維持極高閱讀對比並避免刺眼色彩干擾帳本數字。
   - 表面層級以 `bg-background` -> `bg-background-subtle` -> `bg-background-muted` 區分深度，搭配 `border-border` 細線描邊取代高模糊毛玻璃陰影。
   - 狀態色僅用於明確語義：`success`（餘額充裕／已收款／加值）、`warning`（Runway < 2 個月／待確認回報）、`error`（負餘額／扣款異常／刪除動作）、`info`（系統資訊／排程提示）。
3. **字體與數字排版（CJK + 等寬帳本對齊）**
   - 中文介面字體：`Noto Sans TC`（400 / 500 / 600 / 700），`<html lang="zh-Hant">` 搭配 `line-height: 1.6`、`line-break: strict`、`text-wrap: balance`（短標題）。
   - 帳本數字與代碼字體：`JetBrains Mono`（400 / 500 / 600）。所有金額、匯率、幣別三碼（`HKD`、`TRY`、`USD`、`TWD`、`ARS`）、Runway 月數、日期時間與收款比例，一律加上 `font-mono tabular-nums`。
   - 禁止在繁體中文環境使用斜體（Italic），改以字重或 `text-foreground-muted` 區分層級；最小字級不低於 `text-xs`（`12px`）。
4. **圖示與介面文案（零 Emoji、零行銷腔）**
   - 全站禁止使用 Emoji 作為圖示或狀態標記，統一採用 `lucide-react` 線條圖示（預設 `size={16}`、`strokeWidth={1.5}`），帳號類型品牌徽章保留 `react-icons/si`。
   - 文案直接、精確、無感嘆號與「歡迎回來」等問候語；全形與半形標點不混用，按鈕與標籤不加句號，完整說明句保留全形句號。
5. **克制動態與無障礙（Motion 3/10 + Reduced Motion）**
   - 僅保留微互動過渡（150ms–200ms）與圖表首次載入揭示（遵守 `ReducedMotionProvider` 與 `prefers-reduced-motion`）。
   - 禁止 `hover:scale` 卡片浮起放大、霓虹發光（`box-shadow` glow）或無意義背景呼吸動畫。
   - 破壞性確認一律使用 Appica `AlertDialog`，禁止使用 `window.confirm()` 或 `window.prompt()`。

---

## 2. Appica UI Role-Based Tokens 對照表

全站禁止使用裸 hex 色碼與色相工具類（如 `bg-gray-*`、`text-slate-*`、`bg-blue-*`），一律透過以下語義 Token 撰寫 Tailwind class 或 CSS 變數，確保淺色與深色模式自動適配：

| 用途場景 | 背景 Token | 文字 Token | 邊框 Token |
| :--- | :--- | :--- | :--- |
| 頁面底層畫布 | `bg-background` | `text-foreground` | `border-border` |
| 側邊欄 / 卡片表面 | `bg-background-subtle` | `text-foreground-intense`（標題） | `border-border` |
| 選中項目 / 內嵌面板 | `bg-background-muted` | `text-foreground-muted`（次要） | `border-border-strong` |
| 禁用 / 佔位符 / 版號 | — | `text-foreground-subtle` | `border-border-muted` |
| 主要行動按鈕 | `bg-primary` | `text-primary-foreground` | — |
| 正常 / 已繳費 / 加值 | `bg-success-subtle` | `text-success-emphasis` / `text-foreground` | `border-success-soft` |
| 預警 / Runway 不足 / 待確認 | `bg-warning-subtle` | `text-warning-emphasis` / `text-foreground` | `border-warning-soft` |
| 危險 / 負餘額 / 扣款異常 | `bg-error-subtle` | `text-error-emphasis` / `text-foreground` | `border-error-soft` |
| 資訊 / 排程提示 | `bg-info-subtle` | `text-info-emphasis` / `text-foreground` | `border-info-soft` |

> **注意事項**：`*-foreground` 僅可用於實心底色（例如 `bg-primary text-primary-foreground`）；在 `*-subtle` 或 `*-soft` 淡色底上，文字一律使用一般 `text-foreground` 或 `text-*-emphasis`，避免深色模式下對比不足。

---

## 3. 圖表調色盤（Appica Chart Layer）

所有 Recharts 圖表必須包裹於 `@/components/chart` 的 `<Chart>` 中，並使用固定順序的 `chartColors[0..4]`（對應 `--chart-1` 至 `--chart-5`）：

1. `chartColors[0]`（`--chart-1`）：主序列 / 總資產折合港幣（`secondary` 系列）
2. `chartColors[1]`（`--chart-2`）：正向流入 / 加值 / 已收款（`success` 系列）
3. `chartColors[2]`（`--chart-3`）：待確認 / 預警區間（`warning` 系列）
4. `chartColors[3]`（`--chart-4`）：次要分區比較（`info` 系列）
5. `chartColors[4]`（`--chart-5`）：扣款 / 負債 / 異常消耗（`error` 系列）

---

## 4. 佈局結構（App Shell）

- **桌面端左側邊欄**：固定寬度 `w-60`（`240px`），表面 `bg-background-subtle border-r border-border`。
  - 頂部：簡潔純文字識別 `Subscription Master` + 主題切換圖示鈕。
  - 搜尋啟動鈕：整合全域指令面板（`⌘K` / `Ctrl+K`）。
  - 導航項目：單列高 `h-9`（`36px`），垂直間距 `gap-1`（`4px`），圖示與文字對齊。
  - 底部：目前登入帳號名稱、登出按鈕、版本號（`font-mono text-xs text-foreground-subtle`）。
- **行動端頂欄**：`md:hidden` 高度 `h-14`（`56px`），搭配 Appica `Drawer` 滑出側邊選單。
- **主工作區**：`max-w-[1440px] mx-auto`，內距 `p-4 md:p-6 lg:p-8`。
