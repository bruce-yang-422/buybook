<p align="center">
  <img src="./docs/assets/readme-banner.png" width="100%" alt="台灣電商消費帳本：跨平台記帳、訂單對帳與 CSV 匯出">
</p>

<h1 align="center">台灣電商消費帳本</h1>

<p align="center">
  <a href="https://buybook.stack-base.com/"><img src="https://img.shields.io/badge/官網-Website-243074?style=flat-square&logo=googlechrome&logoColor=white" alt="官網"></a>
  <a href="https://github.com/bruce-yang-422/buybook"><img src="https://img.shields.io/badge/GitHub-Repository-181717?style=flat-square&logo=github" alt="GitHub"></a>
  <img src="https://img.shields.io/badge/Version-0.1.0-243074?style=flat-square" alt="Version 0.1.0">
  <img src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome Manifest V3">
  <img src="https://img.shields.io/badge/Storage-IndexedDB-4B5563?style=flat-square" alt="IndexedDB">
</p>

<p align="center">
  <b>官網語系</b>：
  <a href="https://buybook.stack-base.com/">繁體中文</a> ｜
  <a href="https://buybook.stack-base.com/en/">English</a> ｜
  <a href="https://buybook.stack-base.com/id/">Bahasa Indonesia</a> ｜
  <a href="https://buybook.stack-base.com/vi/">Tiếng Việt</a> ｜
  <a href="https://buybook.stack-base.com/th/">ภาษาไทย</a> ｜
  <a href="https://buybook.stack-base.com/ja/">日本語</a> ｜
  <a href="https://buybook.stack-base.com/ko/">한국어</a> ｜
  <a href="https://buybook.stack-base.com/zh-hans/">简体中文</a>
</p>

**台灣電商消費帳本**是一款免費、原始碼公開的 Google Chrome（Manifest V3）擴充功能，能將台灣常用電商平台的購買紀錄整理成可搜尋的瀏覽器本機帳本。管理後台提供 **消費分析（BI 視覺統計）**、**訂單對帳（ERP 明細表格）** 與 **匯出與備份（CSV／JSON）** 三個視圖，方便日常記帳與核對信用卡帳單。

## 支援平台

| 平台 | 狀態 | 目前能力 |
| --- | --- | --- |
| 蝦皮購物（台灣） | ✅ 已支援 | 掃描「我的購買」清單、逐筆補齊明細（商品規格、實付、付款方式、發票號碼）、更新近期訂單、同步已完成退款 |
| PChome 24h購物 | ✅ 已支援 | 分批採集訂單查詢頁（每批最多 10 筆）、逐筆補齊細項、自動同步退貨明細（區分全額／部分退款並註記退貨商品） |
| momo購物網 | 🚧 開發中 | 已辨識網域並可匯出原始攔截 JSON 供開發測試，尚不計入統計與 CSV |
| mo店+ | 🚧 開發中 | 與 momo購物網共用開發中流程，尚不計入統計與 CSV |

> [!NOTE]
> 本專案僅針對台灣常用電商平台開發，沒有擴展至國際購物網站或其他國家在地網站的計畫。目前僅支援 Google Chrome 上的台灣站點（`shopee.tw`、`24h.pchome.com.tw`），亦不支援 Chrome 以外的瀏覽器。

## 為什麼需要這個工具

台灣主要電商的買家端都沒有提供「下載消費紀錄」功能。當帳單出現一筆「蝦皮購物」或「PChome」扣款，或想統計每月網購開銷時，手動截圖與抄寫既費時又容易出錯。台灣電商消費帳本針對這些痛點設計：

- **跨平台集中對帳**：將蝦皮與 PChome 訂單整合到同一本帳，可依平台、日期、商品名稱、賣場、付款方式或發票號碼快速搜尋。
- **整單實付只算一次**：統計與 CSV 皆以整筆訂單的實付金額為準，同一筆訂單即使包含多項商品或多個包裹也不會重複加總；運費、優惠券與蝦幣僅作為差額明細參考。
- **退款扣除與退貨品項註記**：淨支出以「原始實付 − 已確認退款」計算；PChome 訂單失敗、訂單取消不計入實際支出，並支援自動同步退貨明細以區分全額與部分退款（排除 P幣等點數退還），且於展開清單、詳情視窗與 CSV 標註具體「已退貨」商品。
- **上千筆歷史訂單可分批續跑**：將「找訂單」與「補明細」拆開，待補佇列保存於本機 IndexedDB。中途停止或重開瀏覽器後可直接接續，已取得明細的訂單會自動跳過。
- **本機優先、無需帳密**：沒有帳號註冊、雲端同步或外部伺服器，直接從你已登入的訂單頁讀取資料，不要求也不保存任何平台密碼。

## 安裝方式

擴充功能採用原生 HTML／CSS／JavaScript 與 Manifest V3，直接載入即可使用，無需安裝 Python 或執行建置指令。

1. 準備擴充功能檔案：
   - 下載並解壓縮[主分支原始碼 ZIP](https://github.com/bruce-yang-422/buybook/archive/refs/heads/main.zip)，或執行：
     ```bash
     git clone https://github.com/bruce-yang-422/buybook.git
     ```
   - 也可下載[台灣電商消費帳本 v0.1.0 安裝 ZIP](https://github.com/bruce-yang-422/buybook/releases/download/v0.1.0/buybook-v0.1.0.zip) 並解壓縮。
2. 在 Chrome 開啟 `chrome://extensions/`，啟用右上角的 **開發人員模式**。
3. 點選 **載入未封裝項目**，選擇專案內的 [`browser-extension/`](./browser-extension/) 資料夾，或發行檔解壓後含有 `manifest.json` 的資料夾。
4. 從 Chrome 工具列的擴充功能選單釘選並開啟 **台灣電商消費帳本**。

## 開始使用

```mermaid
flowchart LR
    A["登入平台訂單頁<br/>蝦皮購物／PChome 24h購物"] --> B["1. 找訂單<br/>掃描清單建立佇列"]
    B --> C["2. 補明細<br/>逐筆讀取金額・付款・發票<br/>（可中斷續跑）"]
    C --> D[("瀏覽器本機帳本<br/>IndexedDB")]
    D --> E["3a. 一鍵下載對帳 CSV"]
    D --> F["3b. 管理後台<br/>消費分析 BI／訂單對帳 ERP"]
    D --> G["3c. 匯出／還原 JSON 備份"]
```

登入蝦皮購物或 PChome 24h購物後，開啟擴充功能彈窗並依序執行三個步驟（若目前不在訂單頁，彈窗會提供快捷按鈕前往對應頁面）：

1. **找訂單**
   - **蝦皮購物**：前往「我的購買」點選 **掃描清單**（首次完整掃描後改為 **找新訂單**；預設每輪最多查看 50 筆，達到上限後可按 **繼續掃描**，亦可於「進階設定」調整為 25／50／100／150 筆或關閉上限）。
   - **PChome 24h購物**：前往訂單查詢頁點選 **掃描全部訂單**（已有紀錄時顯示 **重新掃描**），每批最多 10 筆並依實際入庫筆數更新進度。
2. **補明細**
   - 點選 **補齊明細**／**繼續補明細**（蝦皮）或 **補齊 N 筆**（PChome），工具會逐筆開啟待補訂單頁並顯示即時進度環與 **停止採集** 按鈕。
   - PChome 整批跑完後會自動返回訂單查詢頁，逾時未取得者可在下次重試；蝦皮與 PChome 皆於流程卡底部提供快捷同步按鈕（蝦皮為 **更新近期訂單**／**同步退貨退款**，PChome 為 **同步退貨明細**）。
3. **查帳、匯出與備份**
   - 可直接在彈窗第 3 步點選 **下載 CSV** 一鍵匯出全部對帳表，或點選右上角 **管理後台** 進入完整介面：
     - **消費分析**：以淨支出、有效訂單、平均金額與退款率掌握總覽，並查看跨年趨勢、平台占比與退款瀑布圖。預設台北時間當月，可依平台、年份、月份與幣別檢視。點選圖表中的平台、金額區間、賣場、付款方式、星期或退款類型，會同步篩選指標與報表。可在「交叉篩選」列移除單一條件或重設篩選。點選歷年熱力圖的月份可切換檢視期間。
     - **訂單對帳**：ERP 高密度帳務表格（預設顯示 **全部年份**），提供快速日期預設（本月／上月／近 3 個月／今年／去年／全部年份）、狀態頁籤（全部／有效／退貨退款／待補明細）、關鍵字查詢、欄位排序、**全部展開開關**與列內展開商品（含退貨品項紅色「已退貨」標註）、每頁 25／50／100／200／全部筆數切換與勾選批次匯出；點選訂單編號或「明細」可查看包裹費用與調整已確認退款。
     - **匯出與備份**：集中處理全部對帳 CSV 下載、跨裝置 JSON 備份還原，以及檢視本機儲存空間用量。

> [!TIP]
> - 蝦皮僅有清單預覽的訂單與 PChome 僅存清單主檔的訂單都會標示為「待補明細」（PChome 已取得的金額可先供對帳）。
> - 若先前採集的蝦皮訂單缺少付款方式或發票號碼，可在彈窗展開 **進階設定** 執行 **重撈全部明細**（能否補齊取決於平台明細頁是否提供該欄位）。

## 匯出與備份格式

換電腦或重裝瀏覽器前，可於管理後台的「匯出與備份」匯出訂單與偏好兩份 JSON。待補明細佇列與採集進度則留在原瀏覽器。

| 檔案 | 操作位置 | 檔名前綴與說明 |
| --- | --- | --- |
| 對帳 CSV | 彈窗第 3 步 → 下載 CSV；訂單對帳 → 匯出查詢結果或已勾選 CSV；匯出與備份 → 下載全部對帳 CSV | `buybook-expenses-*.csv`（篩選為 `buybook-expenses-filtered-*.csv`），UTF-8 含 BOM，Excel 與 Google 試算表可直接開啟。每項商品一列、第一欄標示購物平台，分列原始實付、已確認退款、淨支出與商品退貨註記；可加總金額欄每筆訂單只填一次。 |
| 訂單備份 JSON | 匯出與備份 → 訂單資料備份 | `buybook-orders-backup-*.json`，保存跨平台訂單主檔、商品、識別碼、狀態代碼、退款、退貨品項與包裹費用。匯入時會驗證整份檔案並依訂單 ID 智慧合併，保留較新的紀錄。 |
| 偏好設定 JSON | 匯出與備份 → 偏好設定備份 | `buybook-preferences-*.json`，保存外觀主題（淺色／深色／隨系統）、蝦皮掃描上限開關與每輪筆數。 |

## 資料隱私與權限

- **本機儲存**：正式訂單與待補佇列保存於目前 Chrome 設定檔的 IndexedDB（`shopee-expenses`），外觀與掃描偏好保存於 `chrome.storage.local`，跨頁採集進度暫存於 `chrome.storage.session`。移除擴充功能時，Chrome 會一併刪除本機資料。
- **擴充功能權限**：使用 `activeTab`（判斷目前分頁平台）、`scripting`（於訂單頁執行採集）、`storage`（保存本機設定與進度）、`downloads`（下載 CSV 與 JSON 檔案）。
- **開發用原始攔截**：為協助接入新平台，攔截腳本會在瀏覽器分頁記憶體中暫存最近最多 200 筆回應，不會寫入硬碟或外傳，關閉／重新整理分頁或按「清除本次暫存」即清空；只有符合已支援平台網域與訂單 API 的回應才會入帳。
- **匯出檔保管**：匯出的 CSV、訂單 JSON 或原始攔截 JSON 可能包含購買明細與發票號碼，請妥善保存。完整說明請見[隱私權政策與使用規範](https://buybook.stack-base.com/privacy.html)。

## 專案結構與開發文件

本儲存庫同時包含 Chrome 擴充功能原始碼、多語系靜態官網（GitHub Pages 從根目錄發布）以及離線診斷與建置腳本：

```text
.
├── browser-extension/                 # Chrome 擴充功能（載入此資料夾即可使用）
│   ├── manifest.json                  # Manifest V3 設定與權限
│   ├── assets/                        # 品牌 Logo、平台標誌與圖示
│   ├── src/                           # 背景程式、攔截腳本、彈窗與管理後台
│   ├── dist/                          # 本機測試建置副本（Git 僅追蹤 .gitkeep）
│   └── release/                       # 商店封裝 ZIP 輸出目錄（ZIP 由 Git 忽略）
├── docs/                              # 概念筆記、開發架構、平台參數地圖與圖片
├── scripts/
│   ├── build_site.py                  # 官網多語系靜態頁與 sitemap 建置腳本
│   └── summarize_purchases.py         # 蝦皮原始抓包離線診斷工具
├── site/                              # 官網來源（src/ 版型與 8 語系文案、assets/ 資源）
├── index.html, privacy.html, credits.html
├── en/ id/ vi/ th/ ja/ ko/ zh-hans/   # 官網產出頁（build_site.py 產生，勿直接編輯）
└── robots.txt, sitemap.xml, llms.txt, CNAME, .nojekyll
```

### 常用開發指令

**建置官網多語系頁面與網站地圖**（僅使用 Python 標準函式庫，請勿直接編輯輸出的 HTML）：

```bash
python scripts/build_site.py
```

**檢查擴充功能 JavaScript 語法並建立 `dist/` 副本**（PowerShell）：

```powershell
Set-Location -LiteralPath browser-extension
New-Item -ItemType Directory -Path dist -Force | Out-Null
Copy-Item -LiteralPath manifest.json -Destination dist/manifest.json
Copy-Item -LiteralPath src,assets -Destination dist -Recurse -Force
Get-ChildItem -LiteralPath dist -Recurse -Filter *.js | ForEach-Object {
    node --check $_.FullName
    if ($LASTEXITCODE) { throw "JavaScript 語法錯誤：$($_.Name)" }
}
```

### 延伸閱讀

更詳細的設計規格、欄位映射與官網維護方式請參考以下文件：

- [消費紀錄採集概念筆記](./docs/消費紀錄採集概念筆記.md)：產品定位、使用情境、對帳原則與驗收條件。
- [開發架構與串接規格](./docs/開發架構與串接規格.md)：檔案樹、資料流、狀態機、函式契約、備份規格與建置驗收。
- [平台攔截參數地圖](./docs/平台攔截參數地圖.md)：各平台 API 路徑、JSON 欄位對應、金額縮放倍率與新平台加入檢查表。
- [行銷文案](./docs/行銷文案.md)：商店介紹與宣傳圖文案。
- [官網說明](./site/README.md)：官網結構、配色規範、語系新增與 SEO／GEO 維護方式。

## 取得協助與問題回報

- 一般使用疑問可先查閱[官網常見問題](https://buybook.stack-base.com/#faq)。
- 遇到錯誤、平台改版導致採集失敗或想許願新功能，請至 [GitHub Issues](https://github.com/bruce-yang-422/buybook/issues) 回報，並附上 **Chrome 版本、購物平台、操作步驟與畫面訊息**。
- 回報問題或貼上截圖／檔案前，請務必先遮蔽**訂單編號、姓名、地址、電話、取件碼**等個人資料。

## 維護者、授權與聲明

- **維護者**：本專案由 [@bruce-yang-422](https://github.com/bruce-yang-422) 個人開發與維護。歡迎透過 [GitHub Issues](https://github.com/bruce-yang-422/buybook/issues) 提出問題回報或討論台灣電商平台支援（欲協助整理台灣平台欄位映射可參考[新平台加入檢查表](./docs/平台攔截參數地圖.md#新平台加入檢查表)）。
- **授權說明**：本儲存庫原始碼公開供檢視與個人在自己的瀏覽器使用，目前尚未附加開源授權條款。如需重新散布、修改後發布或商業使用，請先透過 GitHub 聯絡作者取得同意。
- **獨立聲明**：本專案為獨立個人專案，與蝦皮購物（Shopee）、PChome 24h購物（網路家庭國際資訊）、momo購物網與 mo店+（富邦媒體科技）皆無隸屬、合作或背書關係。各平台名稱與標誌權利歸原權利人所有，詳見[素材與商標版權](https://buybook.stack-base.com/credits.html)。
