# OpenHakka Android Beta

OpenHakka 的 Android 版採用 **Capacitor 9**：同一份 React/Vite 程式碼與同一份 `dist/` 資料，直接打包進原生 WebView。App 不載入線上網站，基本詞典介面、全文檢索、音系、注音排版與字型補片都在裝置內離線執行。

- App ID：`org.hakkacl.openhakka`
- 顯示名稱：OpenHakka
- 最低版本：Android 8.0（API 26）
- 目前版本：`0.1.0-beta.4`（versionCode 4）

## 原生殼做了什麼

- 將 `dist/` 完整打包，包含詞典資料、字型與 GeoJSON；不依賴 `openhakka.com`。
- 檢索 Worker 在 App 中關閉 Cache API，直接讀取包內資料，避免同一批資料在裝置上多存一份。
- HTML、SRT、EPUB、BibTeX 等 Blob 匯出改由系統分享面板儲存／傳送。
- 「列印」按鈕改用 Android 原生 `PrintManager`，可透過系統列印服務「另存為 PDF」。
- 外部連結改由 Custom Tab／系統瀏覽器開啟，不留在 App WebView 中。
- 系統返回鍵：先關閉開啟中的對話框，再返回上一頁，於首頁退出 App。
- 系統列樣式跟隨 App 的淺色／深色主題。
- Inter Variable、JetBrains Mono Variable、Noto Sans/Serif TC/SC Variable 全部自託管並隨 App 打包，與網站使用同一套介面字型；另有專用 IPA 與罕用字補片，離線也不依賴系統字型。
- 投稿改由 App 表單交接至官網：按「帶草稿去官網提交」後，結構化草稿會壓縮並放入 URL fragment，開啟 `https://openhakka.com/review#contribute=…`。官網會自動開啓投稿抽屜、還原所有欄位並清除 fragment，使用者在官網完成 Turnstile 與提交。草稿不會出現在送到伺服器的請求路徑中；表單過大時仍可改用 GitHub 預填提交。提交成功後，官網提供「返回 OpenHakka App」深鏈，回到 App 後會標記已提交；若原先來自審校佇列，App 程序仍存活時會繼續開啟下一筆待補詞條。

## 投稿草稿交接

App 不直接向官網 API 發送跨來源請求。Android 抽屜中先填寫的內容會以 v1 交接格式壓縮成 base64url，放進官網 `/review#contribute=…` 的 fragment：

- fragment 不會隨 HTTP 請求送到 Cloudflare，也不應出現在存取日誌。
- 官網讀取後會立即用 `history.replaceState` 清除 fragment，並把草稿存入官網自己的 sessionStorage；重新整理後草稿仍在，回到相同投稿入口即可恢復。
- 交接內容包含 trigger 上下文（模式、詞頭、目前讀音、各腔參考讀音、田野點數）與表單草稿（含同意勾選狀態）。
- 交接連結上限 32,000 字元；官方站點預設是 `https://openhakka.com`，可用 `VITE_CONTRIBUTION_SITE_URL` 覆蓋（僅建置時使用）。
- **官網必須先部署支援交接的版本**，否則 App 雖可開啟官網，但不會自動還原草稿。
- 官網成功頁的「返回 OpenHakka App」深鏈會同步已提交狀態；若使用者直接關閉瀏覽器分頁而沒有點返回，App 不會自動知道結果。App 程序若已被系統回收，已提交記錄仍會保存，但原本佇列的「下一筆」無法續接。

## 深鏈與 App Links

- `org.hakkacl.openhakka://contribution/submitted?...` 是官網提交成功後回傳 App 的專用 scheme，會在本機記錄已提交結果。
- `https://openhakka.com/word/…` 與 `/char/…` 註冊為 Android App Links，經 `android:autoVerify="true"` 驗證後，外部點擊詞條／單字連結可直接開啟 App。`/review` 不納入 App Links，避免攔截 App 自己開啟官網的投稿交接。目前只登記規範域名 `openhakka.com`；`www` 會 301 轉到規範域名，若未來要把它納入 App Links，需先處理重定向並完成 domain verification。
- App Links 驗證檔位於 `public/.well-known/assetlinks.json`；目前登記的是本 beta 上傳憑證 SHA-256 指紋。將來若改用 Google Play App Signing，必須把 Play Console 顯示的 App signing key SHA-256 指紋加入同一檔案並重新部署網站，否則 Play 安裝版的 App Links 不會通過驗證。
- App 以 `singleTask` 接收連結；冷啟動時由此路徑進入詞條頁，執行中的 App 則透過 `appUrlOpen` 更新目前的 SPA 路由。

## 建置需求

- Node.js 24+（Capacitor 9 CLI 要求）
- JDK 21
- Android SDK platform 37、Build-Tools 37.0.0，並設定 `ANDROID_HOME`
- Python 3.10+（既有詞典資料管線）

本機曾以 JDK 21.0.13、Android SDK 37、Gradle 9.8.2 完成建置。

## 本機建置

```bash
npm ci
npm run build:data
npm run android:debug    # debug-signed APK，日常除錯用
npm run android:release  # 簽名 APK + AAB
```

`android:sync` 會執行完整的 Web 建置（含 SEO 預渲染），再以 `cap sync android` 把 `dist/` 同步到 Android 專案。`assembleRelease` / `bundleRelease` 產物在 `android/app/build/outputs/`。

### Release 簽名

Release 簽名資料不進 Git。先建立一把 **上傳金鑰**（例如使用 `keytool -genkeypair`），把它放在倉庫之外並妥善備份，再參考 `android/keystore.properties.example` 建立被忽略的 `android/keystore.properties`：

```properties
storeFile=/absolute/path/outside/repo/openhakka-beta-upload.p12
storePassword=...
keyAlias=openhakka-beta
keyPassword=...
```

缺少 `android/keystore.properties` 時，release 任務會直接失敗，避免不小心產出未簽名或除錯簽名的「Release」包。正式對外發布前請建立並備份獨立的正式金鑰；金鑰變更會令舊版 App 無法覆蓋安裝。

## 不要提交的內容

`android/app/src/main/assets/public/` 是 `cap sync` 複製出來的 Web 產物；`dist/`、Android build 目錄、APK/AAB、`keystore.properties` 與任何金鑰都已列入忽略規則。只提交 `android/` 的原生原始碼與設定。
