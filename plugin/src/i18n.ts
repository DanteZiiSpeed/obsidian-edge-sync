import { getLanguage } from "obsidian";
import {
  resolveLocale,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from "@edge-sync/protocol";

export type LanguageSetting = "auto" | SupportedLocale;

const ZH_CN = {
  // Status bar tooltips
  "status.tip.unpaired": "Edge Sync：未连接",
  "status.tip.idle": "Edge Sync",
  "status.tip.syncing": "正在同步",
  "status.tip.syncingChunks": "正在同步 · 分块 {completed} / {total}",
  "status.tip.offline": "已离线，等待网络恢复",
  "status.tip.conflict": "存在 {count} 处文件冲突",
  "status.tip.quotaExceeded": "云端空间已满，同步已暂停",
  "status.tip.authRevoked": "会话已失效，需要重新连接",
  "status.tip.passwordError": "主密码校验失败",
  "status.tip.error": "同步异常",

  // Status panel modal (Icon > Short Title > Impact Scope > Single Primary Button)
  "panel.unpaired.title": "尚未连接同步服务",
  "panel.unpaired.scope": "当前笔记仅保存在本设备，连接后将开启端到端加密同步。",
  "panel.unpaired.action": "前往连接",

  "panel.offline.title": "网络已断开",
  "panel.offline.scope": "本地编辑不受影响，待网络恢复后将自动补同步未上传的变更。",
  "panel.offline.action": "立即重试",

  "panel.conflict.title": "发现 {count} 处编辑冲突",
  "panel.conflict.scope": "已完整保留双方内容并生成冲突副本，未丢失任何文字。",
  "panel.conflict.action": "处理冲突",

  "panel.quota.title": "云端空间已达上限",
  "panel.quota.scope": "新变更暂未上传，已同步的历史笔记不受影响。",
  "panel.quota.action": "查看空间与设置",

  "panel.authRevoked.title": "设备授权已失效",
  "panel.authRevoked.scope": "同步已暂停，本地笔记完全保留。请重新配对或登录以继续同步。",
  "panel.authRevoked.action": "重新连接",

  "panel.passwordError.title": "主密码校验未通过",
  "panel.passwordError.scope": "已阻止解密以避免乱码，请核对主密码或重新配对。",
  "panel.passwordError.action": "前往设置",

  "panel.error.title": "同步暂时中断",
  "panel.error.scope": "本地文件安全无损，可稍后重试。",
  "panel.error.action": "立即重试",

  "panel.syncing.title": "正在同步",
  "panel.syncing.scopeIdle": "正在检查远端增量变更。",
  "panel.syncing.scopeChunks": "正在传输加密分块（{completedChunks} / {totalChunks}），文件 {completedFiles} / {totalFiles}。",
  "panel.syncing.progress": "已传分块 {completedChunks} / {totalChunks} · 文件 {completedFiles} / {totalFiles}",
  "panel.syncing.action": "打开同步设置",

  "panel.idle.title": "已保持同步",
  "panel.idle.scope": "当前 Vault 与云端状态一致，无待处理异常。",
  "panel.idle.action": "打开同步设置",

  // Settings page: Top connection card
  "settings.connectTitle": "连接加密同步库",
  "settings.connectDesc": "在网页管理台或已连接设备复制配对链接，粘贴后即可自动配置并开启加密同步。",
  "settings.pairPlaceholder": "粘贴配对链接",
  "settings.connect": "连接",
  "settings.connecting": "连接中…",
  "settings.emptyPairError": "请先粘贴配对链接。",
  "settings.pairFailed": "配对失败，请确认配对链接未过期。",
  "settings.deepLinkConnecting": "正在验证配对链接并建立加密连接…",
  "settings.deepLinkSuccess": "配对成功 · 已连接 {identity}，正在自动同步",
  "settings.manualLoginBtn": "使用账号与主密码登录",
  "settings.disconnect": "断开连接",
  "settings.cloudStorage": "云端加密空间",
  "settings.conflictBanner": "存在 {count} 处文件冲突待处理",
  "settings.resolveConflicts": "处理冲突",
  "settings.syncNow": "立即同步",
  "settings.syncingNow": "同步中…",
  "settings.pairNewDevice": "配对新设备",
  "settings.statusLiveSynced": "实时已同步 · {count} 个文件 · 最近 {time}",
  "settings.statusConnectedCount": "已连接 · {count} 个文件",
  "settings.statusSyncingChunks": "同步中 · 分块 {completed}/{total}",
  "settings.statusSyncingCheck": "正在同步变更…",
  "settings.statusOffline": "已离线 · 等待网络恢复",
  "settings.statusConflict": "存在 {count} 处冲突 · 待处理",
  "settings.statusPaused": "同步已暂停 · 需重新连接",
  "settings.statusQuota": "云端空间已满 · 新变更暂未上传",
  "settings.statusError": "同步异常 · 点击立即同步重试",
  "settings.updateAvailable": "发现新版本 v{version}",
  "settings.viewRelease": "查看更新",

  // Settings page: Folded sync scope
  "settings.scopeSummary": "同步范围",
  "settings.scopeBadgeNotesOnly": "仅笔记 · ≤{maxMB} MB",
  "settings.scopeBadgeWithConfig": "含配置 · ≤{maxMB} MB",
  "settings.syncObsidianName": "同步插件与外观配置",
  "settings.syncObsidianDesc": "同步配置目录下的插件与主题设置；始终排除 workspace*.json、锁文件、缓存与本机令牌，系统钥匙串由设备托管不同步。部分插件变更需重启生效。",
  "settings.maxFileSizeName": "大附件跳过阈值（MB）",
  "settings.maxFileSizeDesc": "超过此大小的本地或远端附件将自动跳过传输，且绝不会反向删除云端已有文件（当前平台默认 {defaultMB} MB）。",
  "settings.customIgnoreName": "自定义忽略路径",
  "settings.customIgnoreDesc": "每行一条路径或目录前缀（例如 Private/ 或 *.tmp），匹配的文件不参与同步。",
  "settings.languageName": "界面语言",
  "settings.languageDesc": "默认自动跟随 Obsidian 界面语言，也可手动指定显示语言。",
  "settings.languageAuto": "自动（跟随 Obsidian）",

  // Pairing QR Modal
  "qr.title": "配对新设备",
  "qr.ariaLabel": "配对二维码",
  "qr.generating": "正在生成 5 分钟配对链接…",
  "qr.createFailed": "生成配对链接失败",
  "qr.countdown": "链接有效期 {time}",
  "qr.expired": "配对链接已过期",
  "qr.hint": "用新设备扫描二维码，或复制下方配对链接粘贴到新设备的 Edge Sync 设置中。链接仅可使用一次。",
  "qr.copyLandingLink": "复制配对链接",
  "qr.regenerate": "重新生成配对链接",
  "qr.copied": "已复制",
  "qr.rawCodeSummary": "复制裸配对码（备用）",
  "qr.copyRawCode": "复制裸配对码",

  // Manual Login Modal
  "login.title": "使用主密码登录",
  "login.serverUrl": "同步服务地址",
  "login.username": "用户名",
  "login.password": "主密码（仅在本地派生密钥，绝不上传）",
  "login.passwordPlaceholder": "输入主密码",
  "login.showPassword": "显示主密码",
  "login.hidePassword": "隐藏主密码",
  "login.missingFields": "请完整填写服务地址、用户名与主密码。",
  "login.submit": "验证并连接",
  "login.submitting": "正在验证主密码…",
  "login.failed": "连接失败，请检查配置。",
  "login.rateLimited": "尝试过于频繁，请等待 {seconds} 秒后再试。",

  // File History Modal & Menu / Command
  "history.menuTitle": "查看同步历史",
  "history.commandName": "查看当前文件同步历史",
  "history.modalTitle": "同步历史 · {path}",
  "history.loading": "正在读取最近 10 个云端版本…",
  "history.loadFailed": "加载历史记录失败",
  "history.decryptFailed": "无法解密该历史版本",
  "history.empty": "该文件暂无云端历史版本。",
  "history.versionDeleted": "版本 #{rev} · 已删除",
  "history.versionSize": "版本 #{rev} · {size}",
  "history.restore": "恢复此版本",
  "history.restoring": "恢复中…",
  "history.restoreFailed": "恢复失败",
  "history.decrypting": "正在解密版本内容…",
  "history.deletedRecord": "该版本为删除记录。",
  "history.binaryNotice": "二进制文件不支持文本差异预览，可直接点击「恢复此版本」。",
  "history.identical": "与当前本地内容完全一致。",

  // Conflict Modal
  "conflict.title": "文件冲突处理",
  "conflict.empty": "当前没有待处理的冲突文件。",
  "conflict.desc": "同行编辑或二进制并发修改已分别保留在原文件与冲突副本中，请对比后确认处理。",
  "conflict.copyMeta": "冲突副本：{path} · {time}",
  "conflict.openOriginal": "打开原文件",
  "conflict.openCopy": "打开冲突副本",
  "conflict.deleteCopy": "已合并，删除冲突副本",
  "conflict.keepBoth": "保留两份并忽略提醒",

  // Disconnect confirmation modal
  "disconnect.title": "断开云端同步？",
  "disconnect.desc": "仅断开当前设备与云端同步服务的连接并清除本地会话令牌，绝不会删除任何本地笔记或云端已有数据。",
  "disconnect.cancel": "取消",
  "disconnect.confirm": "确认断开",

  // Auth / Runtime errors
  "error.passwordInvalid": "用户名或主密码不正确，请核对后重试。",
  "error.keyCheckMismatch": "主密码校验失败（keyCheck 不匹配），已拦截解密以防出现乱码。",
  "error.pairingExpired": "配对码已过期或已失效，请重新生成。",
  "error.pairingInvalid": "配对码无效或已超过 5 分钟有效期，请重新生成。",
  "error.pairingMissingKey": "该配对链接缺少加密密钥片段（#k=），请完整复制后重试或改用主密码登录。",
  "error.pairingUnrecognized": "未识别到有效的配对链接，请完整复制后重试。",
  "error.pairingKeyMismatch": "配对密钥校验失败（keyCheck 不匹配），已拒绝连接。",
  "error.pairingFailedTitle": "配对失败",
  "error.pairingFailedScope": "配对链接无效或已过期。",
  "error.authRevoked": "账号已被重置或授权已吊销，同步已暂停，本地笔记完全保留。",
  "error.rateLimited": "请求过于频繁，请等待 {seconds} 秒后再试。",
} as const;

export type I18nKey = keyof typeof ZH_CN;
export type I18nDictionary = Record<I18nKey, string>;

const ZH_TW: I18nDictionary = {
  // Status bar tooltips
  "status.tip.unpaired": "Edge Sync：未連線",
  "status.tip.idle": "Edge Sync",
  "status.tip.syncing": "正在同步",
  "status.tip.syncingChunks": "正在同步 · 區塊 {completed} / {total}",
  "status.tip.offline": "已離線，等待網路恢復",
  "status.tip.conflict": "存在 {count} 處檔案衝突",
  "status.tip.quotaExceeded": "雲端空間已滿，同步已暫停",
  "status.tip.authRevoked": "工作階段已失效，需要重新連線",
  "status.tip.passwordError": "主密碼驗證失敗",
  "status.tip.error": "同步異常",

  // Status panel modal
  "panel.unpaired.title": "尚未連線同步服務",
  "panel.unpaired.scope": "目前筆記僅儲存在本裝置，連線後將開啟端到端加密同步。",
  "panel.unpaired.action": "前往連線",

  "panel.offline.title": "網路已中斷",
  "panel.offline.scope": "本機編輯不受影響，待網路恢復後將自動補同步未上傳的變更。",
  "panel.offline.action": "立即重試",

  "panel.conflict.title": "發現 {count} 處編輯衝突",
  "panel.conflict.scope": "已完整保留雙方內容並產生衝突副本，未遺失任何文字。",
  "panel.conflict.action": "處理衝突",

  "panel.quota.title": "雲端空間已達上限",
  "panel.quota.scope": "新變更暫未上傳，已同步的歷史筆記不受影響。",
  "panel.quota.action": "檢視空間與設定",

  "panel.authRevoked.title": "裝置授權已失效",
  "panel.authRevoked.scope": "同步已暫停，本機筆記完整保留。請重新配對或登入以繼續同步。",
  "panel.authRevoked.action": "重新連線",

  "panel.passwordError.title": "主密碼驗證未通過",
  "panel.passwordError.scope": "已阻擋解密以避免亂碼，請確認主密碼或重新配對。",
  "panel.passwordError.action": "前往設定",

  "panel.error.title": "同步暫時中斷",
  "panel.error.scope": "本機檔案安全無損，可稍後重試。",
  "panel.error.action": "立即重試",

  "panel.syncing.title": "正在同步",
  "panel.syncing.scopeIdle": "正在檢查遠端增量變更。",
  "panel.syncing.scopeChunks": "正在傳輸加密區塊（{completedChunks} / {totalChunks}），檔案 {completedFiles} / {totalFiles}。",
  "panel.syncing.progress": "已傳區塊 {completedChunks} / {totalChunks} · 檔案 {completedFiles} / {totalFiles}",
  "panel.syncing.action": "開啟同步設定",

  "panel.idle.title": "已保持同步",
  "panel.idle.scope": "目前倉庫與雲端狀態一致，無待處理異常。",
  "panel.idle.action": "開啟同步設定",

  // Settings page: Top connection card
  "settings.connectTitle": "連線加密同步庫",
  "settings.connectDesc": "在網頁管理台或已連線裝置複製配對連結，貼上後即可自動設定並開啟加密同步。",
  "settings.pairPlaceholder": "貼上配對連結",
  "settings.connect": "連線",
  "settings.connecting": "連線中…",
  "settings.emptyPairError": "請先貼上配對連結。",
  "settings.pairFailed": "配對失敗，請確認配對連結尚未過期。",
  "settings.deepLinkConnecting": "正在驗證配對連結並建立加密連線…",
  "settings.deepLinkSuccess": "配對成功 · 已連線 {identity}，正在自動同步",
  "settings.manualLoginBtn": "使用帳號與主密碼登入",
  "settings.disconnect": "中斷連線",
  "settings.cloudStorage": "雲端加密空間",
  "settings.conflictBanner": "存在 {count} 處檔案衝突待處理",
  "settings.resolveConflicts": "處理衝突",
  "settings.syncNow": "立即同步",
  "settings.syncingNow": "同步中…",
  "settings.pairNewDevice": "配對新裝置",
  "settings.statusLiveSynced": "即時已同步 · {count} 個檔案 · 最近 {time}",
  "settings.statusConnectedCount": "已連線 · {count} 個檔案",
  "settings.statusSyncingChunks": "同步中 · 區塊 {completed}/{total}",
  "settings.statusSyncingCheck": "正在同步變更…",
  "settings.statusOffline": "已離線 · 等待網路恢復",
  "settings.statusConflict": "存在 {count} 處衝突 · 待處理",
  "settings.statusPaused": "同步已暫停 · 需重新連線",
  "settings.statusQuota": "雲端空間已滿 · 新變更暫未上傳",
  "settings.statusError": "同步異常 · 點擊立即同步重試",
  "settings.updateAvailable": "發現新版本 v{version}",
  "settings.viewRelease": "檢視更新",

  // Settings page: Folded sync scope
  "settings.scopeSummary": "同步範圍",
  "settings.scopeBadgeNotesOnly": "僅筆記 · ≤{maxMB} MB",
  "settings.scopeBadgeWithConfig": "含設定 · ≤{maxMB} MB",
  "settings.syncObsidianName": "同步外掛與外觀設定",
  "settings.syncObsidianDesc": "同步設定目錄下的外掛與佈景主題設定；永遠排除 workspace*.json、鎖定檔、快取與本機權杖，系統鑰匙圈由裝置託管不同步。部分外掛變更需重啟生效。",
  "settings.maxFileSizeName": "大附件略過門檻（MB）",
  "settings.maxFileSizeDesc": "超過此大小的本機或遠端附件將自動略過傳輸，且絕不會反向刪除雲端既有檔案（目前平台預設 {defaultMB} MB）。",
  "settings.customIgnoreName": "自訂忽略路徑",
  "settings.customIgnoreDesc": "每行一條路徑或目錄前綴（例如 Private/ 或 *.tmp），符合的檔案不參與同步。",
  "settings.languageName": "介面語言",
  "settings.languageDesc": "預設自動跟隨 Obsidian 介面語言，也可手動指定顯示語言。",
  "settings.languageAuto": "自動（跟隨 Obsidian）",

  // Pairing QR Modal
  "qr.title": "配對新裝置",
  "qr.ariaLabel": "配對 QR Code",
  "qr.generating": "正在產生 5 分鐘配對連結…",
  "qr.createFailed": "產生配對連結失敗",
  "qr.countdown": "連結有效期 {time}",
  "qr.expired": "配對連結已過期",
  "qr.hint": "用新裝置掃描 QR Code，或複製下方配對連結貼上到新裝置的 Edge Sync 設定中。連結僅可使用一次。",
  "qr.copyLandingLink": "複製配對連結",
  "qr.regenerate": "重新產生配對連結",
  "qr.copied": "已複製",
  "qr.rawCodeSummary": "複製裸配對碼（備用）",
  "qr.copyRawCode": "複製裸配對碼",

  // Manual Login Modal
  "login.title": "使用主密碼登入",
  "login.serverUrl": "同步服務位址",
  "login.username": "使用者名稱",
  "login.password": "主密碼（僅在本機衍生金鑰，絕不上傳）",
  "login.passwordPlaceholder": "輸入主密碼",
  "login.showPassword": "顯示主密碼",
  "login.hidePassword": "隱藏主密碼",
  "login.missingFields": "請完整填寫服務位址、使用者名稱與主密碼。",
  "login.submit": "驗證並連線",
  "login.submitting": "正在驗證主密碼…",
  "login.failed": "連線失敗，請檢查設定。",
  "login.rateLimited": "嘗試過於頻繁，請等待 {seconds} 秒後再試。",

  // File History Modal & Menu / Command
  "history.menuTitle": "檢視同步歷史",
  "history.commandName": "檢視目前檔案同步歷史",
  "history.modalTitle": "同步歷史 · {path}",
  "history.loading": "正在讀取最近 10 個雲端版本…",
  "history.loadFailed": "載入歷史紀錄失敗",
  "history.decryptFailed": "無法解密此歷史版本",
  "history.empty": "此檔案尚無雲端歷史版本。",
  "history.versionDeleted": "版本 #{rev} · 已刪除",
  "history.versionSize": "版本 #{rev} · {size}",
  "history.restore": "還原此版本",
  "history.restoring": "還原中…",
  "history.restoreFailed": "還原失敗",
  "history.decrypting": "正在解密版本內容…",
  "history.deletedRecord": "此版本為刪除紀錄。",
  "history.binaryNotice": "二進位檔案不支援文字差異預覽，可直接點擊「還原此版本」。",
  "history.identical": "與目前本機內容完全一致。",

  // Conflict Modal
  "conflict.title": "檔案衝突處理",
  "conflict.empty": "目前沒有待處理的衝突檔案。",
  "conflict.desc": "同行編輯或二進位並行修改已分別保留於原檔案與衝突副本中，請對照後確認處理。",
  "conflict.copyMeta": "衝突副本：{path} · {time}",
  "conflict.openOriginal": "開啟原檔案",
  "conflict.openCopy": "開啟衝突副本",
  "conflict.deleteCopy": "已合併，刪除衝突副本",
  "conflict.keepBoth": "保留兩份並忽略提醒",

  // Disconnect confirmation modal
  "disconnect.title": "中斷雲端同步？",
  "disconnect.desc": "僅中斷目前裝置與雲端同步服務的連線並清除本機工作階段權杖，絕不會刪除任何本機筆記或雲端既有資料。",
  "disconnect.cancel": "取消",
  "disconnect.confirm": "確認中斷",

  // Auth / Runtime errors
  "error.passwordInvalid": "使用者名稱或主密碼不正確，請確認後重試。",
  "error.keyCheckMismatch": "主密碼驗證失敗（keyCheck 不符），已攔截解密以防出現亂碼。",
  "error.pairingExpired": "配對碼已過期或已失效，請重新產生。",
  "error.pairingInvalid": "配對碼無效或已超過 5 分鐘有效期，請重新產生。",
  "error.pairingMissingKey": "此配對連結缺少加密金鑰片段（#k=），請完整複製後重試或改用主密碼登入。",
  "error.pairingUnrecognized": "未辨識到有效的配對連結，請完整複製後重試。",
  "error.pairingKeyMismatch": "配對金鑰驗證失敗（keyCheck 不符），已拒絕連線。",
  "error.pairingFailedTitle": "配對失敗",
  "error.pairingFailedScope": "配對連結無效或已過期。",
  "error.authRevoked": "帳號已被重設或授權已撤銷，同步已暫停，本機筆記完整保留。",
  "error.rateLimited": "請求過於頻繁，請等待 {seconds} 秒後再試。",
};

const EN: I18nDictionary = {
  "status.tip.unpaired": "Edge Sync: Not connected",
  "status.tip.idle": "Edge Sync",
  "status.tip.syncing": "Syncing",
  "status.tip.syncingChunks": "Syncing · Chunks {completed} / {total}",
  "status.tip.offline": "Offline, waiting for connection",
  "status.tip.conflict": "{count} file conflict(s) detected",
  "status.tip.quotaExceeded": "Cloud storage full, sync paused",
  "status.tip.authRevoked": "Session expired, reconnect required",
  "status.tip.passwordError": "Master password verification failed",
  "status.tip.error": "Sync error",

  "panel.unpaired.title": "Sync service not connected",
  "panel.unpaired.scope": "Your notes are stored locally on this device. Connect to enable end-to-end encrypted sync.",
  "panel.unpaired.action": "Connect",

  "panel.offline.title": "You are offline",
  "panel.offline.scope": "Local edits are safe. Pending changes will sync automatically once the connection returns.",
  "panel.offline.action": "Retry now",

  "panel.conflict.title": "{count} edit conflict(s) found",
  "panel.conflict.scope": "Both versions were preserved in full with conflict copies. No content was lost.",
  "panel.conflict.action": "Review conflicts",

  "panel.quota.title": "Cloud storage limit reached",
  "panel.quota.scope": "New uploads are paused. Previously synced notes remain intact.",
  "panel.quota.action": "View storage & settings",

  "panel.authRevoked.title": "Device authorization revoked",
  "panel.authRevoked.scope": "Sync is paused and all local notes are untouched. Please pair or sign in again.",
  "panel.authRevoked.action": "Reconnect",

  "panel.passwordError.title": "Master password check failed",
  "panel.passwordError.scope": "Decryption was blocked to prevent corrupted notes. Verify your password or pair again.",
  "panel.passwordError.action": "Open settings",

  "panel.error.title": "Sync interrupted",
  "panel.error.scope": "Your local files are safe. You can retry now or later.",
  "panel.error.action": "Retry now",

  "panel.syncing.title": "Syncing",
  "panel.syncing.scopeIdle": "Checking remote incremental changes.",
  "panel.syncing.scopeChunks": "Transferring encrypted chunks ({completedChunks} / {totalChunks}), files {completedFiles} / {totalFiles}.",
  "panel.syncing.progress": "Chunks {completedChunks} / {totalChunks} · Files {completedFiles} / {totalFiles}",
  "panel.syncing.action": "Open sync settings",

  "panel.idle.title": "Up to date",
  "panel.idle.scope": "Your vault is in sync with the cloud.",
  "panel.idle.action": "Open sync settings",

  "settings.connectTitle": "Connect encrypted sync vault",
  "settings.connectDesc": "Copy a pairing link from your web console or a connected device, then paste it below to configure encrypted sync automatically.",
  "settings.pairPlaceholder": "Paste pairing link",
  "settings.connect": "Connect",
  "settings.connecting": "Connecting…",
  "settings.emptyPairError": "Please paste a pairing link first.",
  "settings.pairFailed": "Pairing failed. Please make sure the link has not expired.",
  "settings.deepLinkConnecting": "Verifying pairing link and establishing encrypted connection…",
  "settings.deepLinkSuccess": "Paired with {identity} — starting initial sync",
  "settings.manualLoginBtn": "Sign in with account & master password",
  "settings.disconnect": "Disconnect",
  "settings.cloudStorage": "Encrypted cloud storage",
  "settings.conflictBanner": "{count} unresolved file conflict(s)",
  "settings.resolveConflicts": "Resolve",
  "settings.syncNow": "Sync now",
  "settings.syncingNow": "Syncing…",
  "settings.pairNewDevice": "Pair new device",
  "settings.statusLiveSynced": "Synced live · {count} files · Last {time}",
  "settings.statusConnectedCount": "Connected · {count} files",
  "settings.statusSyncingChunks": "Syncing · Chunks {completed}/{total}",
  "settings.statusSyncingCheck": "Syncing changes…",
  "settings.statusOffline": "Offline · Waiting for connection",
  "settings.statusConflict": "{count} conflict(s) · Action needed",
  "settings.statusPaused": "Sync paused · Reconnect required",
  "settings.statusQuota": "Cloud storage full · Uploads paused",
  "settings.statusError": "Sync error · Click Sync now to retry",
  "settings.updateAvailable": "New version v{version} available",
  "settings.viewRelease": "View release",

  "settings.scopeSummary": "Sync scope",
  "settings.scopeBadgeNotesOnly": "Notes only · ≤{maxMB} MB",
  "settings.scopeBadgeWithConfig": "With config · ≤{maxMB} MB",
  "settings.syncObsidianName": "Sync plugins & appearance",
  "settings.syncObsidianDesc": "Syncs plugin and theme settings in the vault config folder. Always excludes workspace*.json, lock files, caches, and local tokens; OS Keychain secrets stay device-local and are not synced. Some changes require restarting Obsidian.",
  "settings.maxFileSizeName": "Large attachment skip limit (MB)",
  "settings.maxFileSizeDesc": "Local or remote files above this size are skipped without ever deleting existing cloud copies (platform default: {defaultMB} MB).",
  "settings.customIgnoreName": "Custom ignore paths",
  "settings.customIgnoreDesc": "One path or folder prefix per line (e.g. Private/ or *.tmp). Matching files are excluded from sync.",
  "settings.languageName": "Interface language",
  "settings.languageDesc": "Follows Obsidian's interface language by default, or pick a specific language.",
  "settings.languageAuto": "Auto (Follow Obsidian)",

  "qr.title": "Pair new device",
  "qr.ariaLabel": "Pairing QR code",
  "qr.generating": "Generating 5-minute pairing link…",
  "qr.createFailed": "Failed to create pairing link",
  "qr.countdown": "Link expires in {time}",
  "qr.expired": "Pairing link expired",
  "qr.hint": "Scan with your new device or copy the pairing link into Edge Sync settings. Valid for one use only.",
  "qr.copyLandingLink": "Copy pairing link",
  "qr.regenerate": "Regenerate pairing link",
  "qr.copied": "Copied",
  "qr.rawCodeSummary": "Copy raw pairing code (fallback)",
  "qr.copyRawCode": "Copy raw code",

  "login.title": "Sign in with master password",
  "login.serverUrl": "Sync server URL",
  "login.username": "Username",
  "login.password": "Master password (derived locally, never uploaded)",
  "login.passwordPlaceholder": "Enter master password",
  "login.showPassword": "Show master password",
  "login.hidePassword": "Hide master password",
  "login.missingFields": "Please fill in server URL, username, and master password.",
  "login.submit": "Verify & connect",
  "login.submitting": "Verifying master password…",
  "login.failed": "Connection failed. Please check your settings.",
  "login.rateLimited": "Too many attempts. Please wait {seconds}s before retrying.",

  "history.menuTitle": "View sync history",
  "history.commandName": "View sync history for current file",
  "history.modalTitle": "Sync history · {path}",
  "history.loading": "Loading the last 10 cloud versions…",
  "history.loadFailed": "Failed to load sync history",
  "history.decryptFailed": "Unable to decrypt this historical version",
  "history.empty": "No cloud version history for this file yet.",
  "history.versionDeleted": "Rev #{rev} · Deleted",
  "history.versionSize": "Rev #{rev} · {size}",
  "history.restore": "Restore version",
  "history.restoring": "Restoring…",
  "history.restoreFailed": "Restore failed",
  "history.decrypting": "Decrypting version content…",
  "history.deletedRecord": "This revision represents a deletion.",
  "history.binaryNotice": "Text diff preview is unavailable for binary files. You can restore it directly.",
  "history.identical": "Identical to current local content.",

  "conflict.title": "Resolve file conflicts",
  "conflict.empty": "No pending file conflicts.",
  "conflict.desc": "Same-line or binary concurrent edits were saved separately in the original file and conflict copy.",
  "conflict.copyMeta": "Conflict copy: {path} · {time}",
  "conflict.openOriginal": "Open original",
  "conflict.openCopy": "Open conflict copy",
  "conflict.deleteCopy": "Merged, delete conflict copy",
  "conflict.keepBoth": "Keep both & dismiss",

  "disconnect.title": "Disconnect cloud sync?",
  "disconnect.desc": "This only disconnects this device from the sync server and clears its session token. No local notes or cloud data will ever be deleted.",
  "disconnect.cancel": "Cancel",
  "disconnect.confirm": "Disconnect",

  "error.passwordInvalid": "Incorrect username or master password. Please try again.",
  "error.keyCheckMismatch": "Master password verification failed (keyCheck mismatch). Decryption blocked.",
  "error.pairingExpired": "Pairing code expired or invalid. Please generate a new one.",
  "error.pairingInvalid": "Pairing code is invalid or exceeded the 5-minute limit. Please generate a new one.",
  "error.pairingMissingKey": "This pairing link is missing the local encryption key (#k=). Copy the full link or sign in with your master password.",
  "error.pairingUnrecognized": "Unrecognized pairing link. Please copy the complete link and try again.",
  "error.pairingKeyMismatch": "Pairing key verification failed (keyCheck mismatch). Connection rejected.",
  "error.pairingFailedTitle": "Pairing failed",
  "error.pairingFailedScope": "The pairing link is invalid or expired.",
  "error.authRevoked": "Account was reset or session revoked. Sync paused with all local notes preserved.",
  "error.rateLimited": "Too many requests. Please wait {seconds}s before retrying.",
};

const JA: I18nDictionary = {
  "status.tip.unpaired": "Edge Sync：未接続",
  "status.tip.idle": "Edge Sync",
  "status.tip.syncing": "同期中",
  "status.tip.syncingChunks": "同期中 · チャンク {completed} / {total}",
  "status.tip.offline": "オフライン（接続回復を待機中）",
  "status.tip.conflict": "{count} 件のファイル競合があります",
  "status.tip.quotaExceeded": "クラウド容量上限に達したため一時停止中",
  "status.tip.authRevoked": "セッションが無効です（再接続が必要）",
  "status.tip.passwordError": "マスターパスワードの検証に失敗しました",
  "status.tip.error": "同期エラー",

  "panel.unpaired.title": "同期サービスに未接続",
  "panel.unpaired.scope": "ノートはこの端末にのみ保存されています。接続するとエンドツーエンド暗号化同期が有効になります。",
  "panel.unpaired.action": "接続する",

  "panel.offline.title": "オフラインです",
  "panel.offline.scope": "ローカル編集は安全に保持されます。ネットワーク回復後に未送信の変更が自動同期されます。",
  "panel.offline.action": "今すぐ再試行",

  "panel.conflict.title": "{count} 件の編集競合を検出",
  "panel.conflict.scope": "双方の内容を競合コピーとして完全に保持しました。文字の欠損はありません。",
  "panel.conflict.action": "競合を確認",

  "panel.quota.title": "クラウド容量の上限に到達",
  "panel.quota.scope": "新規アップロードは一時停止しています。同期済みのノートには影響ありません。",
  "panel.quota.action": "容量と設定を確認",

  "panel.authRevoked.title": "端末の認証が無効になりました",
  "panel.authRevoked.scope": "同期は停止し、ローカルのノートはすべて保持されています。再度ペアリングまたはログインしてください。",
  "panel.authRevoked.action": "再接続",

  "panel.passwordError.title": "マスターパスワード検証エラー",
  "panel.passwordError.scope": "文字化け防止のため復号を中断しました。パスワードを確認するか再度ペアリングしてください。",
  "panel.passwordError.action": "設定を開く",

  "panel.error.title": "同期が一時中断しました",
  "panel.error.scope": "ローカルファイルは安全です。しばらくしてから再試行できます。",
  "panel.error.action": "今すぐ再試行",

  "panel.syncing.title": "同期中",
  "panel.syncing.scopeIdle": "リモートの差分変更を確認しています。",
  "panel.syncing.scopeChunks": "暗号化チャンク転送中（{completedChunks} / {totalChunks}）、ファイル {completedFiles} / {totalFiles}。",
  "panel.syncing.progress": "チャンク {completedChunks} / {totalChunks} · ファイル {completedFiles} / {totalFiles}",
  "panel.syncing.action": "同期設定を開く",

  "panel.idle.title": "同期済み",
  "panel.idle.scope": "Vault はクラウドと最新状態です。",
  "panel.idle.action": "同期設定を開く",

  "settings.connectTitle": "暗号化同期ライブラリに接続",
  "settings.connectDesc": "管理画面または接続済み端末でペアリングリンクをコピーし、下に貼り付けると自動で暗号化同期を設定します。",
  "settings.pairPlaceholder": "ペアリングリンクを貼り付け",
  "settings.connect": "接続",
  "settings.connecting": "接続中…",
  "settings.emptyPairError": "先にペアリングリンクを貼り付けてください。",
  "settings.pairFailed": "ペアリングに失敗しました。リンクの有効期限を確認してください。",
  "settings.deepLinkConnecting": "ペアリングリンクを検証し、暗号化接続を確立しています…",
  "settings.deepLinkSuccess": "{identity} に接続しました — 初回同期を開始しています",
  "settings.manualLoginBtn": "アカウントとマスターパスワードでログイン",
  "settings.disconnect": "接続を解除",
  "settings.cloudStorage": "暗号化クラウド容量",
  "settings.conflictBanner": "未解決のファイル競合が {count} 件あります",
  "settings.resolveConflicts": "競合を処理",
  "settings.syncNow": "今すぐ同期",
  "settings.syncingNow": "同期中…",
  "settings.pairNewDevice": "新しい端末をペアリング",
  "settings.statusLiveSynced": "リアルタイム同期済み · {count} ファイル · 最終 {time}",
  "settings.statusConnectedCount": "接続済み · {count} ファイル",
  "settings.statusSyncingChunks": "同期中 · チャンク {completed}/{total}",
  "settings.statusSyncingCheck": "変更を同期中…",
  "settings.statusOffline": "オフライン · 接続回復を待機中",
  "settings.statusConflict": "{count} 件の競合 · 確認が必要",
  "settings.statusPaused": "同期一時停止 · 再接続が必要",
  "settings.statusQuota": "クラウド容量上限 · アップロード停止中",
  "settings.statusError": "同期エラー · 今すぐ同期で再試行",
  "settings.updateAvailable": "新バージョン v{version} が利用可能",
  "settings.viewRelease": "リリースを見る",

  "settings.scopeSummary": "同期範囲",
  "settings.scopeBadgeNotesOnly": "ノートのみ · ≤{maxMB} MB",
  "settings.scopeBadgeWithConfig": "設定含む · ≤{maxMB} MB",
  "settings.syncObsidianName": "プラグインと外観設定を同期",
  "settings.syncObsidianDesc": "設定フォルダ内のプラグイン・テーマ設定を同期します。workspace*.json、ロック、キャッシュ、端末トークンは常に除外され、OSキーチェーンのシークレットは端末ローカル管理のため同期されません。",
  "settings.maxFileSizeName": "大容量添付ファイルのスキップ上限（MB）",
  "settings.maxFileSizeDesc": "このサイズを超える添付ファイルは転送をスキップし、クラウド上の既存ファイルを削除することは決してありません（既定 {defaultMB} MB）。",
  "settings.customIgnoreName": "カスタム除外パス",
  "settings.customIgnoreDesc": "1行に1つのパスまたはフォルダ接頭辞（例：Private/ や *.tmp）。一致するファイルは同期されません。",
  "settings.languageName": "表示言語",
  "settings.languageDesc": "既定では Obsidian の言語設定に自動追従します。手動で指定することもできます。",
  "settings.languageAuto": "自動（Obsidian に追従）",

  "qr.title": "新しい端末をペアリング",
  "qr.ariaLabel": "ペアリングQRコード",
  "qr.generating": "5分間有効なペアリングリンクを生成中…",
  "qr.createFailed": "ペアリングリンクの生成に失敗しました",
  "qr.countdown": "リンク有効期限 {time}",
  "qr.expired": "ペアリングリンクの有効期限切れ",
  "qr.hint": "新しい端末でQRコードを読み取るか、下のリンクをコピーして Edge Sync 設定に貼り付けてください。1回限り有効です。",
  "qr.copyLandingLink": "ペアリングリンクをコピー",
  "qr.regenerate": "ペアリングリンクを再生成",
  "qr.copied": "コピーしました",
  "qr.rawCodeSummary": "生ペアリングコードをコピー（予備）",
  "qr.copyRawCode": "生コードをコピー",

  "login.title": "マスターパスワードでログイン",
  "login.serverUrl": "同期サーバーURL",
  "login.username": "ユーザー名",
  "login.password": "マスターパスワード（端末内で鍵導出・送信されません）",
  "login.passwordPlaceholder": "マスターパスワードを入力",
  "login.showPassword": "パスワードを表示",
  "login.hidePassword": "パスワードを隠す",
  "login.missingFields": "サーバーURL・ユーザー名・マスターパスワードをすべて入力してください。",
  "login.submit": "検証して接続",
  "login.submitting": "マスターパスワードを検証中…",
  "login.failed": "接続に失敗しました。設定を確認してください。",
  "login.rateLimited": "試行回数が多すぎます。{seconds} 秒待ってから再試行してください。",

  "history.menuTitle": "同期履歴を表示",
  "history.commandName": "現在のファイルの同期履歴を表示",
  "history.modalTitle": "同期履歴 · {path}",
  "history.loading": "直近10件のクラウド履歴を読み込み中…",
  "history.loadFailed": "同期履歴の読み込みに失敗しました",
  "history.decryptFailed": "この履歴バージョンを復号できませんでした",
  "history.empty": "このファイルのクラウド履歴はまだありません。",
  "history.versionDeleted": "リビジョン #{rev} · 削除済み",
  "history.versionSize": "リビジョン #{rev} · {size}",
  "history.restore": "このバージョンを復元",
  "history.restoring": "復元中…",
  "history.restoreFailed": "復元に失敗しました",
  "history.decrypting": "内容を復号中…",
  "history.deletedRecord": "このバージョンは削除記録です。",
  "history.binaryNotice": "バイナリファイルは差分プレビュー非対応ですが、直接復元できます。",
  "history.identical": "現在のローカル内容と完全に一致しています。",

  "conflict.title": "ファイル競合の処理",
  "conflict.empty": "未処理の競合ファイルはありません。",
  "conflict.desc": "同一行またはバイナリの同時編集は、元ファイルと競合コピーに分けて保存されています。",
  "conflict.copyMeta": "競合コピー：{path} · {time}",
  "conflict.openOriginal": "元ファイルを開く",
  "conflict.openCopy": "競合コピーを開く",
  "conflict.deleteCopy": "統合済み（競合コピーを削除）",
  "conflict.keepBoth": "両方残して通知を閉じる",

  "disconnect.title": "クラウド同期を解除しますか？",
  "disconnect.desc": "この端末とクラウドの接続およびセッショントークンのみを解除します。ローカルのノートやクラウド上のデータが削除されることは決してありません。",
  "disconnect.cancel": "キャンセル",
  "disconnect.confirm": "解除する",

  "error.passwordInvalid": "ユーザー名またはマスターパスワードが正しくありません。",
  "error.keyCheckMismatch": "マスターパスワード検証（keyCheck）に失敗したため復号を中止しました。",
  "error.pairingExpired": "ペアリングコードの有効期限が切れているか無効です。",
  "error.pairingInvalid": "ペアリングコードが無効、または5分の有効期限を過ぎています。",
  "error.pairingMissingKey": "リンクに暗号化鍵フラグメント（#k=）が含まれていません。完全なリンクをコピーするかマスターパスワードでログインしてください。",
  "error.pairingUnrecognized": "有効なペアリングリンクとして認識できませんでした。リンク全体をコピーして再試行してください。",
  "error.pairingKeyMismatch": "ペアリング鍵の検証（keyCheck）に失敗しました。接続を拒否しました。",
  "error.pairingFailedTitle": "ペアリング失敗",
  "error.pairingFailedScope": "ペアリングリンクが無効または期限切れです。",
  "error.authRevoked": "アカウントがリセットまたはセッションが失効しました。同期は停止しローカルノートは保持されます。",
  "error.rateLimited": "リクエストが多すぎます。{seconds} 秒後に再試行してください。",
};

const KO: I18nDictionary = {
  "status.tip.unpaired": "Edge Sync: 연결되지 않음",
  "status.tip.idle": "Edge Sync",
  "status.tip.syncing": "동기화 중",
  "status.tip.syncingChunks": "동기화 중 · 청크 {completed} / {total}",
  "status.tip.offline": "오프라인 (연결 복구 대기 중)",
  "status.tip.conflict": "파일 충돌 {count}건 발생",
  "status.tip.quotaExceeded": "클라우드 용량 초과로 동기화 일시 중지",
  "status.tip.authRevoked": "세션이 만료되어 재연결이 필요합니다",
  "status.tip.passwordError": "마스터 비밀번호 검증 실패",
  "status.tip.error": "동기화 오류",

  "panel.unpaired.title": "동기화 서비스에 연결되지 않음",
  "panel.unpaired.scope": "현재 노트는 이 기기에만 저장됩니다. 연결하면 종단간 암호화 동기화가 시작됩니다.",
  "panel.unpaired.action": "연결하기",

  "panel.offline.title": "오프라인 상태",
  "panel.offline.scope": "로컬 편집은 안전합니다. 네트워크가 복구되면 대기 중인 변경 사항이 자동으로 동기화됩니다.",
  "panel.offline.action": "지금 다시 시도",

  "panel.conflict.title": "편집 충돌 {count}건 발견",
  "panel.conflict.scope": "양쪽 내용을 모두 보존하여 충돌 사본을 생성했습니다. 유실된 텍스트는 없습니다.",
  "panel.conflict.action": "충돌 처리",

  "panel.quota.title": "클라우드 저장 공간 한도 도달",
  "panel.quota.scope": "새 업로드가 일시 중지되었습니다. 기존에 동기화된 노트는 안전합니다.",
  "panel.quota.action": "공간 및 설정 보기",

  "panel.authRevoked.title": "기기 인증이 해제되었습니다",
  "panel.authRevoked.scope": "동기화가 일시 중지되었으며 로컬 노트는 그대로 유지됩니다. 다시 페어링하거나 로그인하세요.",
  "panel.authRevoked.action": "다시 연결",

  "panel.passwordError.title": "마스터 비밀번호 확인 실패",
  "panel.passwordError.scope": "깨진 파일 생성을 막기 위해 복호화를 차단했습니다. 비밀번호를 확인하거나 다시 페어링하세요.",
  "panel.passwordError.action": "설정 열기",

  "panel.error.title": "동기화가 일시 중단되었습니다",
  "panel.error.scope": "로컬 파일은 안전합니다. 잠시 후 다시 시도할 수 있습니다.",
  "panel.error.action": "지금 다시 시도",

  "panel.syncing.title": "동기화 중",
  "panel.syncing.scopeIdle": "원격 증분 변경 사항을 확인하는 중입니다.",
  "panel.syncing.scopeChunks": "암호화 청크 전송 중 ({completedChunks} / {totalChunks}), 파일 {completedFiles} / {totalFiles}.",
  "panel.syncing.progress": "청크 {completedChunks} / {totalChunks} · 파일 {completedFiles} / {totalFiles}",
  "panel.syncing.action": "동기화 설정 열기",

  "panel.idle.title": "최신 상태",
  "panel.idle.scope": "현재 Vault가 클라우드와 일치합니다.",
  "panel.idle.action": "동기화 설정 열기",

  "settings.connectTitle": "암호화 동기화 보관함 연결",
  "settings.connectDesc": "웹 콘솔이나 연결된 기기에서 페어링 링크를 복사해 아래에 붙여넣으면 암호화 동기화가 자동으로 구성됩니다.",
  "settings.pairPlaceholder": "페어링 링크 붙여넣기",
  "settings.connect": "연결",
  "settings.connecting": "연결 중…",
  "settings.emptyPairError": "먼저 페어링 링크를 붙여넣어 주세요.",
  "settings.pairFailed": "페어링에 실패했습니다. 링크 만료 여부를 확인하세요.",
  "settings.deepLinkConnecting": "페어링 링크를 확인하고 암호화 연결을 설정하는 중…",
  "settings.deepLinkSuccess": "{identity}에 연결되었습니다 — 초기 동기화를 시작합니다",
  "settings.manualLoginBtn": "계정과 마스터 비밀번호로 로그인",
  "settings.disconnect": "연결 해제",
  "settings.cloudStorage": "암호화 클라우드 용량",
  "settings.conflictBanner": "해결되지 않은 파일 충돌 {count}건",
  "settings.resolveConflicts": "충돌 처리",
  "settings.syncNow": "지금 동기화",
  "settings.syncingNow": "동기화 중…",
  "settings.pairNewDevice": "새 기기 페어링",
  "settings.statusLiveSynced": "실시간 동기화됨 · {count}개 파일 · 최근 {time}",
  "settings.statusConnectedCount": "연결됨 · {count}개 파일",
  "settings.statusSyncingChunks": "동기화 중 · 청크 {completed}/{total}",
  "settings.statusSyncingCheck": "변경 사항 동기화 중…",
  "settings.statusOffline": "오프라인 · 연결 복구 대기 중",
  "settings.statusConflict": "충돌 {count}건 · 확인 필요",
  "settings.statusPaused": "동기화 일시 중지 · 재연결 필요",
  "settings.statusQuota": "클라우드 용량 초과 · 업로드 중지됨",
  "settings.statusError": "동기화 오류 · 지금 동기화로 재시도",
  "settings.updateAvailable": "새 버전 v{version} 사용 가능",
  "settings.viewRelease": "릴리스 보기",

  "settings.scopeSummary": "동기화 범위",
  "settings.scopeBadgeNotesOnly": "노트만 · ≤{maxMB} MB",
  "settings.scopeBadgeWithConfig": "설정 포함 · ≤{maxMB} MB",
  "settings.syncObsidianName": "플러그인 및 외관 설정 동기화",
  "settings.syncObsidianDesc": "설정 폴더의 플러그인·테마 설정을 동기화합니다. workspace*.json, 잠금 파일, 캐시 및 로컬 토큰은 항상 제외되며, OS 키체인 시크릿은 기기 로컬로 관리되어 동기화되지 않습니다.",
  "settings.maxFileSizeName": "대용량 첨부파일 건너뛰기 기준 (MB)",
  "settings.maxFileSizeDesc": "이 크기를 초과하는 로컬/원격 파일은 전송을 건너뛰며, 클라우드의 기존 파일을 삭제하지 않습니다(기본 {defaultMB} MB).",
  "settings.customIgnoreName": "사용자 지정 제외 경로",
  "settings.customIgnoreDesc": "한 줄에 하나의 경로 또는 폴더 접두사(예: Private/ 또는 *.tmp). 일치하는 파일은 동기화에서 제외됩니다.",
  "settings.languageName": "인터페이스 언어",
  "settings.languageDesc": "기본적으로 Obsidian 인터페이스 언어를 따르며 직접 지정할 수도 있습니다.",
  "settings.languageAuto": "자동 (Obsidian 따름)",

  "qr.title": "새 기기 페어링",
  "qr.ariaLabel": "페어링 QR 코드",
  "qr.generating": "5분 유효 페어링 링크 생성 중…",
  "qr.createFailed": "페어링 링크 생성 실패",
  "qr.countdown": "링크 유효 {time}",
  "qr.expired": "페어링 링크 만료",
  "qr.hint": "새 기기에서 QR 코드를 스캔하거나 아래 페어링 링크를 복사해 Edge Sync 설정에 붙여넣으세요. 1회만 사용할 수 있습니다.",
  "qr.copyLandingLink": "페어링 링크 복사",
  "qr.regenerate": "페어링 링크 다시 생성",
  "qr.copied": "복사됨",
  "qr.rawCodeSummary": "원본 페어링 코드 복사 (대체)",
  "qr.copyRawCode": "원본 코드 복사",

  "login.title": "마스터 비밀번호로 로그인",
  "login.serverUrl": "동기화 서버 주소",
  "login.username": "사용자 이름",
  "login.password": "마스터 비밀번호 (로컬에서만 키 유도, 서버 전송 안 됨)",
  "login.passwordPlaceholder": "마스터 비밀번호 입력",
  "login.showPassword": "비밀번호 보기",
  "login.hidePassword": "비밀번호 숨기기",
  "login.missingFields": "서버 주소, 사용자 이름, 마스터 비밀번호를 모두 입력하세요.",
  "login.submit": "확인 및 연결",
  "login.submitting": "마스터 비밀번호 확인 중…",
  "login.failed": "연결에 실패했습니다. 설정을 확인하세요.",
  "login.rateLimited": "시도가 너무 많습니다. {seconds}초 후에 다시 시도하세요.",

  "history.menuTitle": "동기화 기록 보기",
  "history.commandName": "현재 파일의 동기화 기록 보기",
  "history.modalTitle": "동기화 기록 · {path}",
  "history.loading": "최근 10개 클라우드 버전을 불러오는 중…",
  "history.loadFailed": "동기화 기록 불러오기 실패",
  "history.decryptFailed": "이 과거 버전을 복호화할 수 없습니다",
  "history.empty": "이 파일의 클라우드 기록이 아직 없습니다.",
  "history.versionDeleted": "버전 #{rev} · 삭제됨",
  "history.versionSize": "버전 #{rev} · {size}",
  "history.restore": "이 버전 복원",
  "history.restoring": "복원 중…",
  "history.restoreFailed": "복원 실패",
  "history.decrypting": "버전 내용 복호화 중…",
  "history.deletedRecord": "이 버전은 삭제 기록입니다.",
  "history.binaryNotice": "바이너리 파일은 텍스트 차이 미리보기를 지원하지 않으며 바로 복원할 수 있습니다.",
  "history.identical": "현재 로컬 내용과 완전히 일치합니다.",

  "conflict.title": "파일 충돌 처리",
  "conflict.empty": "처리할 충돌 파일이 없습니다.",
  "conflict.desc": "동일 행 또는 바이너리 동시 수정 내용이 원본 파일과 충돌 사본에 각각 보존되었습니다.",
  "conflict.copyMeta": "충돌 사본: {path} · {time}",
  "conflict.openOriginal": "원본 파일 열기",
  "conflict.openCopy": "충돌 사본 열기",
  "conflict.deleteCopy": "병합 완료, 충돌 사본 삭제",
  "conflict.keepBoth": "둘 다 유지하고 알림 닫기",

  "disconnect.title": "클라우드 동기화 연결을 해제할까요?",
  "disconnect.desc": "이 기기의 클라우드 연결과 세션 토큰만 해제합니다. 로컬 노트나 클라우드 데이터는 절대 삭제되지 않습니다.",
  "disconnect.cancel": "취소",
  "disconnect.confirm": "연결 해제",

  "error.passwordInvalid": "사용자 이름 또는 마스터 비밀번호가 올바르지 않습니다.",
  "error.keyCheckMismatch": "마스터 비밀번호 검증(keyCheck)에 실패하여 복호화를 차단했습니다.",
  "error.pairingExpired": "페어링 코드가 만료되었거나 유효하지 않습니다.",
  "error.pairingInvalid": "페어링 코드가 유효하지 않거나 5분 유효 시간을 초과했습니다.",
  "error.pairingMissingKey": "링크에 로컬 암호화 키(#k=)가 없습니다. 전체 링크를 복사하거나 마스터 비밀번호로 로그인하세요.",
  "error.pairingUnrecognized": "유효한 페어링 링크를 인식하지 못했습니다. 전체 링크를 복사한 뒤 다시 시도해 주세요.",
  "error.pairingKeyMismatch": "페어링 키 검증(keyCheck)에 실패하여 연결을 거부했습니다.",
  "error.pairingFailedTitle": "페어링 실패",
  "error.pairingFailedScope": "페어링 링크가 유효하지 않거나 만료되었습니다.",
  "error.authRevoked": "계정이 초기화되었거나 세션이 만료되었습니다. 동기화가 일시 중지되었으며 로컬 노트는 보존됩니다.",
  "error.rateLimited": "요청이 너무 많습니다. {seconds}초 후에 다시 시도하세요.",
};

export const I18N_DICTIONARIES: Record<SupportedLocale, I18nDictionary> = {
  "zh-CN": ZH_CN,
  "zh-TW": ZH_TW,
  en: EN,
  ja: JA,
  ko: KO,
};

export const LANGUAGE_LABELS: Record<SupportedLocale, string> = {
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文",
  en: "English",
  ja: "日本語",
  ko: "한국어",
};

export function detectRuntimeLocale(): SupportedLocale {
  let raw: string | null | undefined;
  try {
    if (typeof getLanguage === "function") {
      raw = getLanguage();
    }
  } catch {
    raw = undefined;
  }
  if (!raw && typeof window !== "undefined") {
    const maybeMoment = (window as Window & { moment?: { locale?: () => string } }).moment;
    if (maybeMoment && typeof maybeMoment.locale === "function") {
      raw = maybeMoment.locale();
    }
    if (!raw && window.navigator?.language) {
      raw = window.navigator.language;
    }
  }
  return resolveLocale(raw);
}

export function isSupportedLocale(value: string): value is SupportedLocale {
  for (const loc of SUPPORTED_LOCALES) {
    if (loc === value) return true;
  }
  return false;
}

export function isLanguageSetting(value: string): value is LanguageSetting {
  return value === "auto" || isSupportedLocale(value);
}

export function resolveActiveLocale(setting: LanguageSetting | undefined): SupportedLocale {
  if (setting && setting !== "auto" && isSupportedLocale(setting)) {
    return setting;
  }
  return detectRuntimeLocale();
}

export function translate(
  locale: SupportedLocale,
  key: I18nKey,
  params?: Record<string, string | number>
): string {
  const dict = I18N_DICTIONARIES[locale] ?? I18N_DICTIONARIES.en;
  let template = dict[key] ?? I18N_DICTIONARIES.en[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      template = template.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
    }
  }
  return template;
}
