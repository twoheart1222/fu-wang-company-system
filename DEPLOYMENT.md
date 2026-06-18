# 線上部署說明

這個系統目前是靜態前端，可以部署到 GitHub Pages、Netlify、Cloudflare Pages 或 Vercel。正式上線前請先確認資料公開範圍。

## 目前架構

- `index.html`、`styles.css`、`app.js` 是主程式。
- `seed-data.js`、`products-scraped.json` 是產品初始資料。
- `references/instrument-vendors.js`、`references/instrument-vendors.json` 是系統匯入廠商資料會用到的執行資料。
- 使用者新增的客戶、訂單、估價單、訂購單會存在各自瀏覽器的 `localStorage`，不會多人同步。

## 重要上線提醒

公開靜態網站沒有登入與權限控管。只要檔案被部署，知道網址的人就可能讀到前端原始碼與資料檔。

目前 `.gitignore` 已排除參考用 Excel、PDF 與網站備份：

- `references/*.xls`
- `references/*.xlsx`
- `references/*.pdf`
- `references/fw-home.html`

但 `references/instrument-vendors.js/json` 仍包含廠商電話、email、地址、統編等資料，因為現有系統會讀取它們。若這些資料不能公開，請不要部署到公開網址；應先改成登入後才能讀取的雲端資料庫版本。

## GitHub Pages 部署

專案已加入 `.github/workflows/deploy-pages.yml`。推送到 GitHub 的 `master` 或 `main` 分支後，GitHub Actions 會自動部署。

步驟：

1. 在 GitHub 建立一個新 repository。
2. 將本機專案推送到該 repository。
3. 到 repository 的 Settings > Pages。
4. Source 選擇 GitHub Actions。
5. 等待 Actions 裡的部署流程完成。

## Netlify / Cloudflare Pages / Vercel

這三個平台都可以直接部署這個靜態專案。

- Build command：留空
- Publish directory：`.` 
- Framework preset：None / Static site

請確認平台只會部署 Git 追蹤的檔案，並且不要手動上傳整個資料夾，避免把 `references` 裡的 Excel/PDF 一起公開。
