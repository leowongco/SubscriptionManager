---
description: Carbon 思考規劃與 Hydrogen/Flash 編程測試雙層模型省 Token 強制分工規則
---

# 模型分層與省 Token 執行規範 (Carbon + Hydrogen/Flash)

本專案強制採行「高階模型思考決策、輕量模型編程與測試」的雙層代理架構，以確保帳務架構嚴謹度並大幅節省高階模型 Token 消耗：

## 1. 主代理 Carbon（當前高階模型）— 僅負責思考、規劃與審查
- **核心職責**：
  1. 需求釐清、跨模組系統架構規劃（`/plan`）與資料流設計。
  2. 制定精確的 TypeScript 型別介面、API 契約與 UI 設計方向（`/unslop` Direction & `/ui-ux-pro-max` 佈局規格）。
  3. 審查帳務扣款、幣別鎖定、認證權限等高風險邊界條件，並對子代理回報結果進行最終驗收。
- **節流禁令**：
  - **禁止**由主代理親自撰寫大段業務邏輯、UI 元件樣板程式碼或測試案例。
  - **禁止**由主代理親自陷入多輪 `lint` / `test` / `build` 除錯迴圈或大範圍全文搜尋（1~2 次精準點讀確認除外）。

## 2. 輕量執行層 Hydrogen / Flash（`Model: "flash"` 或 `"flash_lite"`）— 負責所有編程、測試與檢索
- **編程與重構（Coding — `coder-flash` + `Model: "flash"`）**：
  - 於對話中確保已透過 `define_subagent` 註冊具備寫入與 MCP 權限的 `coder-flash`（`EnableWriteTools: true`, `EnableMCPTools: true`）。
  - 透過 `invoke_subagent(TypeName: "coder-flash", Model: "flash", ...)` 委派程式碼實作。
  - 主代理在 Prompt 中必須提供明確的**目標檔案清單、介面規格、設計技能約束與完成條件**。
  - 當存在 2 個以上互不重疊檔案的獨立開發任務（例如後端 `server/` 與前端 `src/`，或不同獨立頁面元件）時，應**平行扇出多個 `flash` 子代理**同步實作。
- **測試、靜態檢查與維運（Testing & Ops — `ops-light` + `Model: "flash"`）**：
  - 撰寫或擴充測試、執行 `npm test`、`cd server && npm test`、`npm run lint`、`npx tsc -b --noEmit`、`node .agents/skills/appica-ui-react/scripts/check.mjs`、`npm run build` 及 Git 操作，一律委派 `invoke_subagent(TypeName: "ops-light", Model: "flash", ...)`。
- **瀏覽器視覺與互動驗收（Browser QA — `browser` + `Model: "flash"`）**：
  - 介面渲染檢查、深淺色模式對比與互動流程測試，一律委派 `invoke_subagent(TypeName: "browser", Model: "flash", ...)`。
- **程式碼探索與盤點（Exploration — `explore-light` / `research` + `Model: "flash_lite"` / `"flash"`）**：
  - 簡單符號與檔案定位使用 `Model: "flash_lite"`；跨檔案邏輯盤點使用 `Model: "flash"`，並要求子代理**僅回傳檔案路徑、行號與精簡結論，禁止貼回整份原始碼**。
