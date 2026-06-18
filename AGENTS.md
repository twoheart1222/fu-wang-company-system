# 富旺國際醫療管理系統工作設定

## 專案型態

這是一個富旺國際醫療有限公司使用的進銷存、廠商、訂單、估價單、訂購單管理系統。主要檔案是靜態前端：

- `index.html`：頁面結構
- `styles.css`：版面、A4 預覽、列印樣式
- `app.js`：資料狀態、表單同步、預覽、列印、PDF 下載
- `seed-data.js` / `products-scraped.json`：產品初始資料
- `references/`：Excel、PDF、廠商聯絡簿等參考資料

## 實務工作方式

- 修改前先理解既有 UI 與使用者目前正在調整的流程，不做不相關重構。
- 估價單、訂購單、列印與 PDF 屬於核心工作流；更動時要同時檢查畫面預覽、列印樣式、PDF 匯出使用的 HTML/CSS。
- 使用者常以 Excel、PDF、既有網站畫面作為參考，應優先保留原資料欄位語意，再改成更直覺的操作。
- 產品品名、廠牌型號、庫存分類、廠商分類要維持連動。
- 中文 UI 文案要清楚直覺，避免技術詞或過度抽象的標題。

## 插件使用偏好

- 前端功能、版面、美化、互動流程：優先使用 Build Web Apps 的工作方式。
- 本機畫面驗證、A4 預覽、響應式檢查：優先使用 Browser。
- Excel / CSV / 聯絡簿資料整理：優先使用 Spreadsheets。
- PDF / Word 參考文件分析與版面比對：優先使用 Documents。
- GitHub、PR、版本發布或 issue 工作：使用 GitHub。
- 未來要把 localStorage 升級成雲端資料庫、登入、權限、資料備份：優先評估 Supabase。
- 在上線、處理客戶/廠商資料、加入登入或資料庫規則前：使用 Codex Security 做安全檢查。

## 暫不預設使用

- Figma：只有使用者提供 Figma 連結或設計稿時再使用。
- Notion / Google Drive / Gmail：只有使用者明確指定工作資料在這些服務中時再使用。
- Netlify / Vercel / Cloudflare：只有使用者決定部署平台或要求上線時再安裝/配置。
