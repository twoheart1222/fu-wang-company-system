# 富旺公司系統

富旺國際醫療有限公司使用的靜態前端管理系統，包含進銷存、廠商、訂單、估價單與訂購單管理流程。

## 專案內容

- `index.html`：主要頁面結構
- `styles.css`：版面、A4 預覽與列印樣式
- `app.js`：資料狀態、表單同步、預覽、列印與 PDF 下載
- `seed-data.js` / `products-scraped.json`：產品初始資料
- `references/instrument-vendors.js` / `references/instrument-vendors.json`：廠商執行資料

## 部署

此專案已設定 GitHub Pages workflow：

- 推送到 `main` 或 `master` 後會自動部署
- GitHub Pages Source 請設定為 `GitHub Actions`
- 目前資料先使用瀏覽器 `localStorage` 保存，之後可再串接 Firebase
