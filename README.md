<p align="center">
  <img src="./docs/assets/readme-banner.png" width="100%" alt="電商消費帳本，跨平台記帳、訂單對帳與 CSV 匯出">
</p>

<h1 align="center">電商消費帳本</h1>

<p align="center">
  <a href="https://buybook.stack-base.com/"><img src="https://img.shields.io/badge/官網-Website-243074?style=flat-square&logo=googlechrome&logoColor=white" alt="官網"></a>
  <a href="https://github.com/bruce-yang-422/buybook"><img src="https://img.shields.io/badge/GitHub-Repository-181717?style=flat-square&logo=github" alt="GitHub"></a>
  <img src="https://img.shields.io/badge/Chrome-Extension-4285F4?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome Extension">
  <img src="https://img.shields.io/badge/Manifest-V3-EE4D2D?style=flat-square" alt="Manifest V3">
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black" alt="JavaScript">
  <img src="https://img.shields.io/badge/Storage-IndexedDB-4B5563?style=flat-square" alt="IndexedDB">
</p>

把台灣常用電商的訂單整理成可搜尋的本機帳本，方便記帳和對帳。管理後台分成 **消費分析（BI 視覺統計）**、**訂單對帳（ERP 帳務明細表）** 與 **匯出與備份** 三大視圖。

| 平台 | 狀態 | 可以做什麼 |
| --- | --- | --- |
| 蝦皮購物（台灣） | ✅ 已支援 | 掃描購買清單、補齊明細、更新近期訂單、同步已完成退款 |
| PChome 24h購物 | ✅ 已支援 | 分批採集訂單查詢頁、逐筆補齊細項、手動登記已確認退款 |
| momo購物網 | 🚧 開發中 | 目前可匯出原始攔截資料供開發測試，尚不計入統計 |
| mo店+ | 🚧 開發中 | 同上 |

<p align="center">
  <b>官網</b>：
  <a href="https://buybook.stack-base.com/">繁體中文</a> ｜
  <a href="https://buybook.stack-base.com/en/">English</a> ｜
  <a href="https://buybook.stack-base.com/id/">Bahasa Indonesia</a> ｜
  <a href="https://buybook.stack-base.com/vi/">Tiếng Việt</a> ｜
  <a href="https://buybook.stack-base.com/th/">ภาษาไทย</a> ｜
  <a href="https://buybook.stack-base.com/ja/">日本語</a> ｜
  <a href="https://buybook.stack-base.com/ko/">한국어</a> ｜
  <a href="https://buybook.stack-base.com/zh-hans/">简体中文</a>
</p>

## 安裝

1. 複製或下載本儲存庫的原始碼。本頁的多平台操作以目前原始碼為準。舊版 [v0.1.0 ZIP](https://github.com/bruce-yang-422/buybook/releases/download/v0.1.0/shopee-expense-exporter-extension-v0.1.0.zip?download=1)提供蝦皮功能。
2. 在 Chrome 開啟 `chrome://extensions/`，啟用右上角的「開發人員模式」。
3. 點選「載入未封裝項目」，選擇解壓後內含 `manifest.json` 的資料夾。若使用 Git 複製原始碼，請選擇 [browser-extension/](./browser-extension/)。
4. 從 Chrome 工具列的擴充功能選單開啟「電商消費帳本」。

擴充功能可直接載入，無需安裝 Python 或執行建置指令。

## 開始使用

1. **找訂單**。在蝦皮「我的購買」按「掃描清單」（或「找新訂單」），達到上限後可繼續掃描；在 PChome 訂單查詢頁按「掃描全部訂單」（已有紀錄時顯示「重新掃描」），每批最多 10 筆並依實存筆數更新進度。若不在訂單頁，彈窗會直接提供前往對應訂單頁的快捷按鈕。
2. **補明細**。按「補齊明細」（蝦皮）或「補齊 N 筆」（PChome），工具會逐筆開啟待補訂單頁並於頂部卡片顯示即時進度環與「停止採集」按鈕。PChome 整批跑完會自動返回訂單查詢頁，逾時失敗的訂單可在下次重試；全部齊全時顯示「已齊全」標記。
3. **查帳與下載**。可直接於彈窗第 3 步按 **「下載 CSV」** 一鍵匯出完整對帳表，或按彈窗右上角 **「管理後台」** 進入完整系統：
   - **消費分析**：預設顯示台灣時間當月，支援跨平台消費占比條、多選月份與淨支出趨勢圖。
   - **訂單對帳**：採 ERP 高密度明細表格介面（預設顯示全部期間），提供快速日期預設、關鍵字／發票／付款方式搜尋、欄位排序、列內展開商品與勾選批次匯出。
   - **匯出與備份**：集中管理全部對帳 CSV 匯出、跨裝置 JSON 備份還原與本機儲存空間狀態。

蝦皮僅有佇列預覽的訂單會標示「待補明細」；PChome 已保存的清單主檔亦標示「待補明細」，其中已取得的金額可先供對帳。淨支出以整單實付扣除已確認退款計算，每單只加總一次。

如果已採集的蝦皮訂單缺少付款方式或發票號碼，可在外掛選擇「進階設定」中的「重撈全部明細」重新讀取，是否能補齊取決於平台明細頁是否提供相關資料。

## 對帳匯出與備份還原

在「訂單對帳」切換到退款視圖，即可依平台與期間查看已記錄的相關訂單。蝦皮可從彈窗同步退貨退款。各平台也可在訂單明細登記已確認退款。CSV 分別列出原始實付、退款和淨支出。

例如原始實付 NT$515，蝦皮確認已退 NT$200，登記後這筆會顯示「已部分退款」，淨支出為 NT$315。部分退貨請依已完成的退款金額登記，商品列保留原始購買資料。

| 檔案 | 操作位置 | 用途 |
| --- | --- | --- |
| 對帳 CSV | 彈窗第 3 步 → 下載 CSV；訂單對帳 → 匯出查詢結果或已勾選 CSV；匯出與備份 → 下載全部對帳 CSV | 第一欄為購物平台，並分列原始實付、退款與淨支出。「實付金額（可加總）」每筆訂單只填一次。 |
| 訂單備份 JSON | 匯出與備份 → 訂單資料備份 | 保存訂單、商品、識別碼、狀態代碼和包裹費用。匯入時依訂單 ID 合併，保留較新的紀錄。 |
| 偏好設定 JSON | 匯出與備份 → 偏好設定備份 | 保存外觀、掃描上限開關和每輪筆數。 |

換機或重裝前可匯出兩份 JSON。待補明細佇列和採集進度留在原瀏覽器。

## 資料存放

訂單以 IndexedDB 存在目前的瀏覽器設定檔，外觀與掃描偏好使用 Chrome 擴充功能的本機儲存。工具從已登入的平台訂單頁取得資料。訂單匯出檔可能包含購買明細及發票號碼，請妥善保管。

## 開發與問題回報

| 目錄 | 內容 |
| --- | --- |
| [browser-extension/](./browser-extension/) | Chrome 擴充功能的 Manifest、程式碼與資產。 |
| `browser-extension/dist/` | 本機測試用的建置副本。 |
| [browser-extension/release/](./browser-extension/release/) | Chrome 線上應用程式商店的 ZIP 封裝放在這裡，ZIP 由 Git 忽略。 |
| [docs/](./docs/) | 開發架構、資料契約、產品概念筆記、行銷文案及 README 用圖。 |
| [scripts/](./scripts/) | 供開發時檢查採集資料的離線 Python 工具。 |
| [index.html](./index.html) 及各語系資料夾 | 官網輸出頁：繁體中文在根目錄，其他語系在 `en/`、`id/`、`vi/`、`th/`、`ja/`、`ko/`、`zh-hans/`。由 `scripts/build_site.py` 產生，GitHub Pages 從根目錄發布。 |
| [site/](./site/) | 官網版型與 8 種語系文案（`site/src/`），以及共用的 CSS、JS、圖示與圖片（`site/assets/`）。 |
| [privacy.html](./privacy.html)、[credits.html](./credits.html) | 隱私權政策與使用規範、素材與商標版權，八種語系各一份，由建置腳本依 `site/src/legal.html` 與 `site/src/legal/<語系>/` 產生，頁首可切換語系。 |
| `robots.txt`、`sitemap.xml`、`llms.txt`、`.nojekyll` | 搜尋引擎與 AI 引擎的索引設定，以及 GitHub Pages 設定。 |

- [開發架構與串接規格](./docs/開發架構與串接規格.md)整理檔案樹、資料流、函式及備份格式。
- [平台攔截參數地圖](./docs/平台攔截參數地圖.md)記錄各平台 API、資料路徑、欄位對應及金額單位。
- [消費紀錄採集概念筆記](./docs/消費紀錄採集概念筆記.md)記錄產品目的、對帳原則與操作驗收問題。
- [行銷文案](./docs/行銷文案.md)整理商店描述與宣傳圖文案。
- [官網說明](./site/README.md)整理官網的檔案結構、拆分原則、新增語系與本機預覽方式。
- 若此專案已在 GitHub 啟用 Issues，可在儲存庫的 **Issues** 回報問題，附上 Chrome 版本、操作步驟和畫面訊息。請先遮蔽訂單編號、地址、電話、取件碼等個人資料。
