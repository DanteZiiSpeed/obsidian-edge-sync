/**
 * Full-site 5-language SSR + inline client i18n for Edge Sync Server.
 * Supports zh-CN, zh-TW, en, ja, ko with zero flash of untranslated text.
 * Resolves locale strictly by: ?lang= > Cookie(edge_sync_lang) > Accept-Language > 'en'.
 */

import {
  resolveLocale,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from '@edge-sync/protocol';

export type ServerLocale = SupportedLocale;

export const SERVER_LOCALES = SUPPORTED_LOCALES;

export const LANG_COOKIE_NAME = 'edge_sync_lang';

export const LOCALE_NATIVE_LABELS: Record<ServerLocale, string> = {
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
};

export interface ServerTranslations {
  htmlLang: string;
  // Shared
  appName: string;
  close: string;
  cancel: string;
  done: string;
  copy: string;
  copied: string;
  retry: string;
  logout: string;
  adminBadge: string;
  youBadge: string;
  statusActive: string;
  statusResetPending: string;
  statusValid: string;
  statusExpired: string;
  statusExhausted: string;
  statusRevoked: string;
  networkError: string;
  cryptoError: string;
  keyCheckFailed: string;
  usernameLabel: string;
  passwordLabel: string;
  masterPasswordLabel: string;
  confirmPasswordLabel: string;
  passwordMismatch: string;
  derivingKey: string;
  rateLimitedWait: string; // uses {s}
  // Pairing card shared
  openObsidianPair: string;
  copyPairLink: string;
  copyRawCodeTitle: string;
  copyRawCodeBtn: string;
  pairCountdownPrefix: string; // {s}
  pairExpiredHint: string;
  pairSendingObsidian: string;
  pairActiveVaultNote: string;
  pairFallbackHint: string;
  pairOpenPluginBtn: string;
  pairInstallPrefix: string;
  pairInstallLink: string;
  pairCopiedHint: string;
  pairRegenerateBtn: string;
  landingWechatWarn: string;
  landingStep1Done: string;
  // Bootstrap
  bootTitle: string;
  bootHeading: string;
  bootSub: string;
  bootUsernameLabel: string;
  bootPasswordLabel: string;
  bootSubmit: string;
  bootDoneHeading: string;
  bootDoneSub: string;
  recoveryKeyTitle: string;
  copyRecoveryKey: string;
  enterAdmin: string;
  bootFailed: string;
  // Portal (/)
  portalTitle: string;
  portalSub: string;
  rememberMeLabel: string;
  loginBtn: string;
  loginFailed: string;
  pairCreateFailed: string;
  // Invite (/invite/:code)
  inviteUnavailableTitle: string;
  inviteUnavailableHeading: string;
  inviteUnavailableDefault: string;
  backHome: string;
  inviteJoinHeading: string;
  inviteResetHeading: string;
  inviteSubQuota: string; // {quota} {maxFile}
  invitePasswordLabel: string;
  inviteCreateBtn: string;
  inviteResetBtn: string;
  inviteReadyHeading: string;
  inviteReadySub: string;
  recoveryKeyWarn: string;
  inviteRegisterFailed: string;
  // Pairing Landing Page (/p/:code)
  landingTitle: string;
  landingHeading: string;
  landingSub: string;
  landingInvalidHeading: string;
  landingInvalidSub: string;
  landingExpiredSub: string;
  landingMissingKey: string;
  landingFirstTimeTitle: string;
  landingSwitchPlatform: string;
  landingMacLinuxStep1: string;
  landingWindowsStep1: string;
  landingMobileOfficialStep1: string;
  landingMobileOfficialBtn: string;
  landingMobileBratStep1: string;
  landingMobileBratOpenBtn: string;
  landingMobileBratCopyRepo: string;
  landingStep2Return: string;
  landingCopyCmd: string;
  landingStep1Title: string;
  landingStep1Note: string;
  landingStep2Title: string;
  landingStep2Btn: string;
  landingStep2Returned: string;
  landingManualFold: string;
  landingCliFold: string;
  inviteInstallHint: string;
  inviteInstallBtn: string;
  ptrPulling: string;
  ptrRelease: string;
  ptrRefreshing: string;
  // Admin Console (/admin)
  adminTitle: string;
  adminSub: string; // {user}
  zeroKnowledgeFootnote: string;
  statUsers: string;
  statTotalUsed: string;
  statActiveInvites: string;
  usersSectionTitle: string;
  usersEmpty: string;
  colUsername: string;
  colUsageQuota: string;
  colMaxFile: string;
  colLastActive: string;
  colStatus: string;
  colActions: string;
  btnConfig: string;
  btnPairSelf: string;
  btnSelfEntry: string;
  btnCopiedEntry: string;
  btnResetSlot: string;
  invitesSectionTitle: string;
  btnNewInvite: string;
  invitesEmpty: string;
  colInviteCode: string;
  colUsedLimit: string;
  colQuotaMaxFile: string;
  colExpires: string;
  btnRevoke: string;
  btnCopyLink: string;
  inactiveDetailsTitle: string; // {n}
  inactiveDetailsSub: string;
  btnPruneInactive: string;
  pruningText: string;
  pruneFailed: string;
  revokeFailed: string;
  // Dialog 1: Admin Self Pairing
  pdTitle: string;
  pdLoading: string;
  pdSub: string;
  pdAccountLabel: string;
  pdSubmit: string;
  pdSessionExpired: string;
  pdWrongPassword: string;
  // Dialog 2: Account Config
  qdTitle: string;
  qdRefStrip: string; // {used} {total}
  qdWarnBelowUsed: string;
  qdQuotaLabel: string;
  qdMaxFileLabel: string;
  qdSaveBtn: string;
  qdSavingText: string;
  qdSaveFailed: string;
  valQuotaRange: string;
  valMaxFileRange: string;
  valMaxFileGtQuota: string;
  valDaysRange: string;
  valUsesRange: string;
  // Dialog 3: Reset Friend Slot
  rdTitle: string;
  rdConfirmLead: string; // {user}
  rdImpact1: string;
  rdImpact2: string;
  rdImpact3: string;
  rdSubmit: string;
  rdSubmitting: string;
  rdFailed: string;
  rdSummary: string; // {freed} {sessions}
  rdLinkLabel: string;
  rdCopyLink: string;
  // Dialog 4: New Invite
  idTitle: string;
  idDaysLabel: string;
  idUsesLabel: string;
  idQuotaLabel: string;
  idMaxFileLabel: string;
  idSubmit: string;
  idSubmitting: string;
  idFailed: string;
  idResultLead: string;
  idCopyLink: string;
  // Account menu & version check
  langLabel: string;
  versionLabel: string;
  checkUpdateBtn: string;
  checkingUpdate: string;
  upToDate: string;
  updateAvailable: string; // {v}
  viewRelease: string;
  checkUpdateFailed: string;
  // PWA Offline
  offlineTitle: string;
  offlineHeading: string;
  offlineSub: string;
}

const ZH_CN: ServerTranslations = {
  htmlLang: 'zh-CN',
  appName: 'Edge Sync',
  close: '关闭',
  cancel: '取消',
  done: '完成',
  copy: '复制',
  copied: '已复制',
  retry: '重试',
  logout: '退出',
  adminBadge: '管理员',
  youBadge: '你',
  statusActive: '正常',
  statusResetPending: '待重设',
  statusValid: '有效',
  statusExpired: '已过期',
  statusExhausted: '已用完',
  statusRevoked: '已撤销',
  networkError: '网络请求失败，请重试',
  cryptoError: '本地密钥派生或请求失败',
  keyCheckFailed: '主密码本地校验失败（keyCheck 不匹配）',
  usernameLabel: '用户名',
  passwordLabel: '密码',
  masterPasswordLabel: '主密码',
  confirmPasswordLabel: '确认主密码',
  passwordMismatch: '两次输入的密码不一致',
  derivingKey: '本地派生密钥中...',
  rateLimitedWait: '请稍候 ({s}s)',
  openObsidianPair: '打开 Obsidian 完成配对',
  copyPairLink: '复制配对链接',
  copyRawCodeTitle: '复制配对链接',
  copyRawCodeBtn: '复制配对链接',
  pairCountdownPrefix: '链接有效期 {s}s',
  pairExpiredHint: '配对链接已过期',
  pairSendingObsidian: '已发送至 Obsidian…',
  pairActiveVaultNote: '将自动配置当前打开的 Obsidian 仓库',
  pairFallbackHint: '未检测到响应？首次使用请先在 Obsidian 关闭受限模式并安装启用 Edge Sync，或复制配对链接手动粘贴。',
  pairOpenPluginBtn: '打开插件页',
  pairInstallPrefix: '未安装插件？',
  pairInstallLink: '前往 Obsidian 安装 Edge Sync',
  pairCopiedHint: '已复制，可直接粘贴到 Obsidian → Edge Sync 设置中连接。',
  pairRegenerateBtn: '重新生成配对链接',
  landingWechatWarn: '微信内无法直接唤起 Obsidian，请点右上角「···」选择在浏览器打开。',
  landingStep1Done: '已打开插件页，安装启用后点击下方配对',
  bootTitle: '初始化 Edge Sync',
  bootHeading: '初始化 Edge Sync',
  bootSub: '设置管理员账号与主密码，仅可执行一次。所有密钥在浏览器本地派生，主密码绝不发送给服务端。',
  bootUsernameLabel: '管理员用户名',
  bootPasswordLabel: '主密码（至少 8 位）',
  bootSubmit: '初始化并进入管理台',
  bootDoneHeading: '初始化完成',
  bootDoneSub: '请离线保存管理员一次性恢复密钥（服务端不存储），保存后进入管理台。',
  recoveryKeyTitle: '一次性恢复密钥（Recovery Key）',
  copyRecoveryKey: '复制密钥',
  enterAdmin: '进入管理台',
  bootFailed: '初始化失败',
  portalTitle: 'Edge Sync',
  portalSub: '主密码仅在本地派生密钥，不上传服务端。',
  rememberMeLabel: '保持登录 30 天',
  loginBtn: '登录',
  loginFailed: '用户名或主密码错误',
  pairCreateFailed: '生成配对链接失败',
  inviteUnavailableTitle: '邀请链接不可用 - Edge Sync',
  inviteUnavailableHeading: '邀请链接不可用',
  inviteUnavailableDefault: '该邀请链接无效或已过期，请联系管理员重新生成。',
  backHome: '返回首页',
  inviteJoinHeading: '加入 Edge Sync',
  inviteResetHeading: '重新初始化加密库',
  inviteSubQuota: '专属空间配额 {quota} · 单文件上限 {maxFile}。主密码仅在浏览器本地派生密钥，绝不发送给服务端。',
  invitePasswordLabel: '主密码（唯一密钥，至少 8 位）',
  inviteCreateBtn: '创建专属加密库',
  inviteResetBtn: '重设密钥并生成配对链接',
  inviteReadyHeading: '加密库已就绪',
  inviteReadySub: '请先保存下方一次性恢复密钥，再扫码或点击按钮连接 Obsidian。',
  recoveryKeyWarn: '仅在此页面展示一次，服务端永不保存。请妥善离线备份。',
  inviteRegisterFailed: '注册失败',
  landingTitle: '设备配对 - Edge Sync',
  landingHeading: '连接 Obsidian',
  landingSub: '零知识端到端加密配对，密钥仅留在当前页面本地，服务端无法获取。',
  landingInvalidHeading: '配对链接不可用',
  landingInvalidSub: '该配对链接无效或已被使用，请在已登录设备重新生成。',
  landingExpiredSub: '该配对链接已超过 5 分钟有效期，请在已登录设备重新生成。',
  landingMissingKey: '当前链接缺少本地密钥片段（#k=），请确认完整扫描或复制了配对链接。',
  landingFirstTimeTitle: '首次使用？2 步安装',
  landingSwitchPlatform: '切换平台',
  landingMacLinuxStep1: '第 1 步：在终端运行一键安装命令（自动识别 Obsidian 库并合并启用插件）',
  landingWindowsStep1: '第 1 步：在 PowerShell 运行一键安装命令（自动识别 Obsidian 库并合并启用插件）',
  landingMobileOfficialStep1: '第 1 步：在 Obsidian 插件市场安装并启用 Edge Sync',
  landingMobileOfficialBtn: '打开插件市场安装 Edge Sync',
  landingMobileBratStep1: '第 1 步：先在 Obsidian 中安装 BRAT 插件，再添加以下仓库地址',
  landingMobileBratOpenBtn: '打开 Obsidian 安装 BRAT',
  landingMobileBratCopyRepo: '复制仓库地址',
  landingStep2Return: '第 2 步：重启或切回 Obsidian 后，点击上方「打开 Obsidian 完成配对」即可自动连接。',
  landingCopyCmd: '复制安装命令',
  landingStep1Title: '安装 Edge Sync 插件',
  landingStep1Note: '已安装可跳过；首次若弹出受限模式，关闭后点击「安装 → 启用」再返回本页（需 Obsidian 1.8.7+）。',
  landingStep2Title: '连接同步库',
  landingStep2Btn: '一键完成配对',
  landingStep2Returned: '插件已就绪，点击下方按钮即可自动完成配置',
  landingManualFold: '桌面命令行一键安装（可选）',
  landingCliFold: '在终端运行即可自动下载并启用插件',
  inviteInstallHint: '新设备首次使用？先在 Obsidian 关闭受限模式并安装启用插件，再点击配对。',
  inviteInstallBtn: '打开 Obsidian 安装 Edge Sync',
  ptrPulling: '下拉刷新',
  ptrRelease: '松开刷新',
  ptrRefreshing: '刷新中…',
  adminTitle: 'Edge Sync 管理台',
  adminSub: '零知识加密 · 服务端不持有明文',
  zeroKnowledgeFootnote: '零知识加密 · 服务端不持有明文',
  statUsers: '用户',
  statTotalUsed: '总存储',
  statActiveInvites: '有效邀请',
  usersSectionTitle: '用户',
  usersEmpty: '暂无用户',
  colUsername: '用户',
  colUsageQuota: '已用 / 配额',
  colMaxFile: '单文件上限',
  colLastActive: '最近活跃',
  colStatus: '状态',
  colActions: '操作',
  btnConfig: '配置',
  btnPairSelf: '配对设备',
  btnSelfEntry: '自助入口',
  btnCopiedEntry: '已复制入口',
  btnResetSlot: '重置云端',
  invitesSectionTitle: '邀请链接',
  btnNewInvite: '新建邀请',
  invitesEmpty: '暂无有效邀请',
  colInviteCode: '邀请码',
  colUsedLimit: '已用 / 上限',
  colQuotaMaxFile: '配额 / 单文件',
  colExpires: '到期日',
  btnRevoke: '撤销',
  btnCopyLink: '复制链接',
  inactiveDetailsTitle: '已失效记录 ({n})',
  inactiveDetailsSub: '已过期或名额已满的历史邀请记录',
  btnPruneInactive: '清空失效记录',
  pruningText: '清理中...',
  pruneFailed: '清空失效记录失败',
  revokeFailed: '撤销邀请链接失败',
  pdTitle: '配对我的设备',
  pdLoading: '生成二维码…',
  pdSub: '登录状态已保持；仅需本地验证一次主密码以派生同步密钥，主密码不离开当前浏览器。',
  pdAccountLabel: '当前账号',
  pdSubmit: '生成配对链接',
  pdSessionExpired: '会话已失效，请输入主密码重新验证',
  pdWrongPassword: '主密码错误',
  qdTitle: '账户配置',
  qdRefStrip: '当前已用 {used} · 全服已用 {total} / 5.00 GB 参考上限',
  qdWarnBelowUsed: '低于当前已用将暂停新写入，不会删除已有数据',
  qdQuotaLabel: '空间配额 (MB)',
  qdMaxFileLabel: '单文件上限 (MB)',
  qdSaveBtn: '保存配置',
  qdSavingText: '保存中...',
  qdSaveFailed: '保存失败',
  valQuotaRange: '空间配额须在 1 MB 至 5120 MB（5 GB）之间',
  valMaxFileRange: '单文件上限须在 1 MB 至 200 MB 之间',
  valMaxFileGtQuota: '单文件上限不能超过空间配额',
  valDaysRange: '有效天数须在 1 至 365 天之间',
  valUsesRange: '可用人数须在 1 至 100 人之间',
  rdTitle: '重置云端数据',
  rdConfirmLead: '确认重置 {user} 的云端数据？',
  rdImpact1: '清空该账号云端密文与同步历史，立即释放空间',
  rdImpact2: '吊销全部旧设备会话，旧设备自动暂停同步',
  rdImpact3: '不删除本地设备上的任何笔记，并生成一次性重设链接',
  rdSubmit: '确认重置',
  rdSubmitting: '重置中...',
  rdFailed: '重置失败',
  rdSummary: '已释放 {freed} · 吊销 {sessions} 个旧设备会话',
  rdLinkLabel: '一次性重设邀请链接（请发给对方本人重新设定主密码）',
  rdCopyLink: '复制重设链接',
  idTitle: '新建邀请链接',
  idDaysLabel: '有效天数',
  idUsesLabel: '可用人数',
  idQuotaLabel: '单人空间配额 (MB)',
  idMaxFileLabel: '单文件上限 (MB)',
  idSubmit: '生成邀请链接',
  idSubmitting: '生成中...',
  idFailed: '生成邀请链接失败',
  idResultLead: '邀请链接已生成，发送给朋友在浏览器中打开注册',
  idCopyLink: '复制邀请链接',
  langLabel: '语言',
  versionLabel: '版本',
  checkUpdateBtn: '检查更新',
  checkingUpdate: '检查中...',
  upToDate: '已是最新',
  updateAvailable: '发现新版本 v{v}',
  viewRelease: '查看发布页',
  checkUpdateFailed: '暂无法获取最新版本',
  offlineTitle: '离线 - Edge Sync',
  offlineHeading: '当前处于离线状态',
  offlineSub: '无法连接到 Edge Sync 服务端。请检查网络连接后重试。',
};

const ZH_TW: ServerTranslations = {
  htmlLang: 'zh-TW',
  appName: 'Edge Sync',
  close: '關閉',
  cancel: '取消',
  done: '完成',
  copy: '複製',
  copied: '已複製',
  retry: '重試',
  logout: '登出',
  adminBadge: '管理員',
  youBadge: '你',
  statusActive: '正常',
  statusResetPending: '待重設',
  statusValid: '有效',
  statusExpired: '已過期',
  statusExhausted: '已用完',
  statusRevoked: '已撤銷',
  networkError: '網路請求失敗，請重試',
  cryptoError: '本機金鑰衍生或請求失敗',
  keyCheckFailed: '主密碼本機驗證失敗（keyCheck 不符）',
  usernameLabel: '使用者名稱',
  passwordLabel: '密碼',
  masterPasswordLabel: '主密碼',
  confirmPasswordLabel: '確認主密碼',
  passwordMismatch: '兩次輸入的密碼不一致',
  derivingKey: '正在本機衍生金鑰...',
  rateLimitedWait: '請稍候 ({s}s)',
  openObsidianPair: '開啟 Obsidian 完成配對',
  copyPairLink: '複製配對連結',
  copyRawCodeTitle: '複製配對連結',
  copyRawCodeBtn: '複製配對連結',
  pairCountdownPrefix: '連結有效期 {s}s',
  pairExpiredHint: '配對連結已過期',
  pairSendingObsidian: '已傳送至 Obsidian…',
  pairActiveVaultNote: '將自動設定目前開啟的 Obsidian 倉庫',
  pairFallbackHint: '未偵測到回應？首次使用請先在 Obsidian 關閉受限模式並安裝啟用 Edge Sync，或複製配對連結手動貼上。',
  pairOpenPluginBtn: '開啟外掛頁面',
  pairInstallPrefix: '尚未安裝外掛？',
  pairInstallLink: '前往 Obsidian 安裝 Edge Sync',
  pairCopiedHint: '已複製，可直接貼上到 Obsidian → Edge Sync 設定中連線。',
  pairRegenerateBtn: '重新產生配對連結',
  landingWechatWarn: '微信內無法直接喚起 Obsidian，請點右上角「···」選擇以瀏覽器開啟。',
  landingStep1Done: '已開啟外掛頁面，安裝啟用後點擊下方配對',
  bootTitle: '初始化 Edge Sync',
  bootHeading: '初始化 Edge Sync',
  bootSub: '設定管理員帳號與主密碼，僅可執行一次。所有金鑰皆在瀏覽器本機衍生，主密碼絕不傳送至伺服器。',
  bootUsernameLabel: '管理員使用者名稱',
  bootPasswordLabel: '主密碼（至少 8 位）',
  bootSubmit: '初始化並進入管理台',
  bootDoneHeading: '初始化完成',
  bootDoneSub: '請離線保存管理員一次性復原金鑰（伺服器不儲存），保存後即可進入管理台。',
  recoveryKeyTitle: '一次性復原金鑰（Recovery Key）',
  copyRecoveryKey: '複製金鑰',
  enterAdmin: '進入管理台',
  bootFailed: '初始化失敗',
  portalTitle: 'Edge Sync',
  portalSub: '主密碼僅在本機衍生金鑰，不上傳伺服器。',
  rememberMeLabel: '保持登入 30 天',
  loginBtn: '登入',
  loginFailed: '使用者名稱或主密碼錯誤',
  pairCreateFailed: '產生配對連結失敗',
  inviteUnavailableTitle: '邀請連結不可用 - Edge Sync',
  inviteUnavailableHeading: '邀請連結不可用',
  inviteUnavailableDefault: '此邀請連結無效或已過期，請聯絡管理員重新產生。',
  backHome: '返回首頁',
  inviteJoinHeading: '加入 Edge Sync',
  inviteResetHeading: '重新初始化加密庫',
  inviteSubQuota: '專屬空間配額 {quota} · 單檔上限 {maxFile}。主密碼僅在瀏覽器本機衍生金鑰，絕不傳送至伺服器。',
  invitePasswordLabel: '主密碼（唯一金鑰，至少 8 位）',
  inviteCreateBtn: '建立專屬加密庫',
  inviteResetBtn: '重設金鑰並產生配對連結',
  inviteReadyHeading: '加密庫已就緒',
  inviteReadySub: '請先保存下方一次性復原金鑰，再掃碼或點擊按鈕連線 Obsidian。',
  recoveryKeyWarn: '僅在此頁面顯示一次，伺服器永不保存。請妥善離線備份。',
  inviteRegisterFailed: '註冊失敗',
  landingTitle: '裝置配對 - Edge Sync',
  landingHeading: '連線 Obsidian',
  landingSub: '零知識端到端加密配對，金鑰僅保留於目前頁面本機，伺服器無法取得。',
  landingInvalidHeading: '配對連結不可用',
  landingInvalidSub: '此配對連結無效或已被使用，請在已登入裝置重新產生。',
  landingExpiredSub: '此配對連結已超過 5 分鐘有效期，請在已登入裝置重新產生。',
  landingMissingKey: '目前連結缺少本機金鑰片段（#k=），請確認已完整掃描或複製配對連結。',
  landingFirstTimeTitle: '首次使用？2 步驟安裝',
  landingSwitchPlatform: '切換平台',
  landingMacLinuxStep1: '第 1 步：在終端機執行一鍵安裝指令（自動辨識 Obsidian 倉庫並合併啟用外掛）',
  landingWindowsStep1: '第 1 步：在 PowerShell 執行一鍵安裝指令（自動辨識 Obsidian 倉庫並合併啟用外掛）',
  landingMobileOfficialStep1: '第 1 步：在 Obsidian 外掛市場安裝並啟用 Edge Sync',
  landingMobileOfficialBtn: '開啟外掛市場安裝 Edge Sync',
  landingMobileBratStep1: '第 1 步：先在 Obsidian 安裝 BRAT 外掛，再加入以下倉庫位址',
  landingMobileBratOpenBtn: '開啟 Obsidian 安裝 BRAT',
  landingMobileBratCopyRepo: '複製倉庫位址',
  landingStep2Return: '第 2 步：重新啟動或切回 Obsidian 後，點擊上方「開啟 Obsidian 完成配對」即可自動連線。',
  landingCopyCmd: '複製安裝指令',
  landingStep1Title: '安裝 Edge Sync 外掛',
  landingStep1Note: '已安裝可略過；首次若彈出受限模式，關閉後點擊「安裝 → 啟用」再返回本頁（需 Obsidian 1.8.7+）。',
  landingStep2Title: '連線同步庫',
  landingStep2Btn: '一鍵完成配對',
  landingStep2Returned: '外掛已就緒，點擊下方按鈕即可自動完成設定',
  landingManualFold: '桌面命令列一鍵安裝（選用）',
  landingCliFold: '在終端機執行即可自動下載並啟用外掛',
  inviteInstallHint: '新裝置首次使用？先在 Obsidian 關閉受限模式並安裝啟用外掛，再點擊配對。',
  inviteInstallBtn: '開啟 Obsidian 安裝 Edge Sync',
  ptrPulling: '下拉重新整理',
  ptrRelease: '放開重新整理',
  ptrRefreshing: '重新整理中…',
  adminTitle: 'Edge Sync 管理台',
  adminSub: '零知識加密 · 伺服器不持有明文',
  zeroKnowledgeFootnote: '零知識加密 · 伺服器不持有明文',
  statUsers: '使用者',
  statTotalUsed: '總儲存',
  statActiveInvites: '有效邀請',
  usersSectionTitle: '使用者',
  usersEmpty: '尚無使用者',
  colUsername: '使用者',
  colUsageQuota: '已用 / 配額',
  colMaxFile: '單檔上限',
  colLastActive: '最近活躍',
  colStatus: '狀態',
  colActions: '操作',
  btnConfig: '設定',
  btnPairSelf: '配對裝置',
  btnSelfEntry: '自助入口',
  btnCopiedEntry: '已複製入口',
  btnResetSlot: '重設雲端',
  invitesSectionTitle: '邀請連結',
  btnNewInvite: '新增邀請',
  invitesEmpty: '尚無有效邀請',
  colInviteCode: '邀請碼',
  colUsedLimit: '已用 / 上限',
  colQuotaMaxFile: '配額 / 單檔',
  colExpires: '到期日',
  btnRevoke: '撤銷',
  btnCopyLink: '複製連結',
  inactiveDetailsTitle: '已失效紀錄 ({n})',
  inactiveDetailsSub: '已過期或名額已滿的歷史邀請紀錄',
  btnPruneInactive: '清空失效紀錄',
  pruningText: '清理中...',
  pruneFailed: '清空失效紀錄失敗',
  revokeFailed: '撤銷邀請連結失敗',
  pdTitle: '配對我的裝置',
  pdLoading: '產生 QR Code…',
  pdSub: '登入狀態已維持；僅需本機驗證一次主密碼以衍生同步金鑰，主密碼不離開目前瀏覽器。',
  pdAccountLabel: '目前帳號',
  pdSubmit: '產生配對連結',
  pdSessionExpired: '工作階段已失效，請輸入主密碼重新驗證',
  pdWrongPassword: '主密碼錯誤',
  qdTitle: '帳號設定',
  qdRefStrip: '目前已用 {used} · 全站已用 {total} / 5.00 GB 參考上限',
  qdWarnBelowUsed: '低於目前已用量將暫停新寫入，不會刪除既有資料',
  qdQuotaLabel: '空間配額 (MB)',
  qdMaxFileLabel: '單檔上限 (MB)',
  qdSaveBtn: '儲存設定',
  qdSavingText: '儲存中...',
  qdSaveFailed: '儲存失敗',
  valQuotaRange: '空間配額須介於 1 MB 至 5120 MB（5 GB）之間',
  valMaxFileRange: '單檔上限須介於 1 MB 至 200 MB 之間',
  valMaxFileGtQuota: '單檔上限不可超過空間配額',
  valDaysRange: '有效天數須介於 1 至 365 天之間',
  valUsesRange: '可用人數須介於 1 至 100 人之間',
  rdTitle: '重設雲端資料',
  rdConfirmLead: '確認重設 {user} 的雲端資料？',
  rdImpact1: '清空該帳號雲端密文與同步歷史，立即釋放空間',
  rdImpact2: '撤銷所有舊裝置工作階段，舊裝置自動暫停同步',
  rdImpact3: '不刪除本機裝置上的任何筆記，並產生一次性重設連結',
  rdSubmit: '確認重設',
  rdSubmitting: '重設中...',
  rdFailed: '重設失敗',
  rdSummary: '已釋放 {freed} · 撤銷 {sessions} 個舊裝置工作階段',
  rdLinkLabel: '一次性重設邀請連結（請傳送給對方本人重新設定主密碼）',
  rdCopyLink: '複製重設連結',
  idTitle: '新增邀請連結',
  idDaysLabel: '有效天數',
  idUsesLabel: '可用人數',
  idQuotaLabel: '單人空間配額 (MB)',
  idMaxFileLabel: '單檔上限 (MB)',
  idSubmit: '產生邀請連結',
  idSubmitting: '產生中...',
  idFailed: '產生邀請連結失敗',
  idResultLead: '邀請連結已產生，傳送給朋友在瀏覽器開啟即可註冊',
  idCopyLink: '複製邀請連結',
  langLabel: '語言',
  versionLabel: '版本',
  checkUpdateBtn: '檢查更新',
  checkingUpdate: '檢查中...',
  upToDate: '已是最新',
  updateAvailable: '發現新版本 v{v}',
  viewRelease: '查看發布頁',
  checkUpdateFailed: '暫無法取得最新版本',
  offlineTitle: '離線 - Edge Sync',
  offlineHeading: '目前處於離線狀態',
  offlineSub: '無法連線至 Edge Sync 伺服器。請檢查網路連線後重試。',
};

const EN: ServerTranslations = {
  htmlLang: 'en',
  appName: 'Edge Sync',
  close: 'Close',
  cancel: 'Cancel',
  done: 'Done',
  copy: 'Copy',
  copied: 'Copied',
  retry: 'Retry',
  logout: 'Sign out',
  adminBadge: 'Admin',
  youBadge: 'You',
  statusActive: 'Active',
  statusResetPending: 'Reset pending',
  statusValid: 'Valid',
  statusExpired: 'Expired',
  statusExhausted: 'Exhausted',
  statusRevoked: 'Revoked',
  networkError: 'Network request failed. Please try again.',
  cryptoError: 'Local key derivation or request failed.',
  keyCheckFailed: 'Master password verification failed (keyCheck mismatch).',
  usernameLabel: 'Username',
  passwordLabel: 'Password',
  masterPasswordLabel: 'Master password',
  confirmPasswordLabel: 'Confirm master password',
  passwordMismatch: 'Passwords do not match.',
  derivingKey: 'Deriving keys locally...',
  rateLimitedWait: 'Wait ({s}s)',
  openObsidianPair: 'Open Obsidian to Pair',
  copyPairLink: 'Copy pairing link',
  copyRawCodeTitle: 'Copy pairing link',
  copyRawCodeBtn: 'Copy pairing link',
  pairCountdownPrefix: 'Link expires in {s}s',
  pairExpiredHint: 'Pairing link expired',
  pairSendingObsidian: 'Opening Obsidian…',
  pairActiveVaultNote: 'Configures your currently active Obsidian vault.',
  pairFallbackHint: 'No response? First-time devices must disable Restricted Mode and install/enable Edge Sync, or paste the pairing link manually.',
  pairOpenPluginBtn: 'Open plugin page',
  pairInstallPrefix: 'Plugin not installed?',
  pairInstallLink: 'Install Edge Sync in Obsidian',
  pairCopiedHint: 'Copied. Paste it in Obsidian → Edge Sync settings to connect.',
  pairRegenerateBtn: 'Regenerate pairing link',
  landingWechatWarn: 'WeChat blocks direct Obsidian links. Tap "···" in the top-right and open in your system browser.',
  landingStep1Done: 'Plugin page opened — return here once enabled',
  bootTitle: 'Initialize Edge Sync',
  bootHeading: 'Initialize Edge Sync',
  bootSub: 'Create the one-time admin account. All keys are derived locally in your browser and never sent to the server.',
  bootUsernameLabel: 'Admin username',
  bootPasswordLabel: 'Master password (min 8 chars)',
  bootSubmit: 'Initialize & Open Console',
  bootDoneHeading: 'Initialization Complete',
  bootDoneSub: 'Save your one-time Recovery Key offline before entering the console. The server never stores it.',
  recoveryKeyTitle: 'One-Time Recovery Key',
  copyRecoveryKey: 'Copy key',
  enterAdmin: 'Open Admin Console',
  bootFailed: 'Initialization failed',
  portalTitle: 'Edge Sync',
  portalSub: 'Sign in with your username and master password. Keys are derived locally and never leave your browser.',
  rememberMeLabel: 'Stay signed in for 30 days',
  loginBtn: 'Sign in',
  loginFailed: 'Invalid username or master password.',
  pairCreateFailed: 'Failed to create pairing link.',
  inviteUnavailableTitle: 'Invite Unavailable - Edge Sync',
  inviteUnavailableHeading: 'Invite Unavailable',
  inviteUnavailableDefault: 'This invite link is invalid or expired. Ask the admin for a new one.',
  backHome: 'Back to Home',
  inviteJoinHeading: 'Join Edge Sync',
  inviteResetHeading: 'Re-initialize Encrypted Vault',
  inviteSubQuota: 'Storage quota {quota} · Max file {maxFile}. Your master password derives keys locally and never leaves this browser.',
  invitePasswordLabel: 'Master password (min 8 chars)',
  inviteCreateBtn: 'Create Encrypted Vault',
  inviteResetBtn: 'Reset Key & Generate Pairing Link',
  inviteReadyHeading: 'Vault Ready',
  inviteReadySub: 'Save your one-time Recovery Key first, then scan or click below to connect Obsidian.',
  recoveryKeyWarn: 'Shown once only and never stored on the server. Keep an offline backup.',
  inviteRegisterFailed: 'Registration failed',
  landingTitle: 'Pair Device - Edge Sync',
  landingHeading: 'Connect Obsidian',
  landingSub: 'Zero-knowledge E2EE pairing. Your vault key stays in the local URL fragment and is never sent to the server.',
  landingInvalidHeading: 'Pairing Link Unavailable',
  landingInvalidSub: 'This pairing link is invalid or already redeemed. Generate a new one from a signed-in device.',
  landingExpiredSub: 'This pairing link expired after 5 minutes. Generate a new one from a signed-in device.',
  landingMissingKey: 'Missing local key fragment (#k=). Please scan the QR code or copy the complete link.',
  landingFirstTimeTitle: 'First time? 2-step install',
  landingSwitchPlatform: 'Switch platform',
  landingMacLinuxStep1: 'Step 1: Run the one-line installer in Terminal (auto-detects your Obsidian vault and enables the plugin)',
  landingWindowsStep1: 'Step 1: Run the one-line installer in PowerShell (auto-detects your Obsidian vault and enables the plugin)',
  landingMobileOfficialStep1: 'Step 1: Install and enable Edge Sync from Obsidian Community Plugins',
  landingMobileOfficialBtn: 'Open Community Plugins',
  landingMobileBratStep1: 'Step 1: Install BRAT in Obsidian, then add this repository',
  landingMobileBratOpenBtn: 'Open Obsidian to Install BRAT',
  landingMobileBratCopyRepo: 'Copy repository',
  landingStep2Return: 'Step 2: Restart or switch back to Obsidian, then tap "Open Obsidian to Pair" above.',
  landingCopyCmd: 'Copy command',
  landingStep1Title: 'Install Edge Sync plugin',
  landingStep1Note: 'Skip if installed. If prompted about Restricted Mode, turn it off, tap Install & Enable, then return here (Obsidian 1.8.7+).',
  landingStep2Title: 'Connect vault',
  landingStep2Btn: 'Pair with Obsidian',
  landingStep2Returned: 'Plugin ready — tap below to finish setup automatically',
  landingManualFold: 'Desktop CLI installer (optional)',
  landingCliFold: 'Run in terminal to download and enable the plugin automatically',
  inviteInstallHint: 'First time on this device? Disable Restricted Mode and install/enable Edge Sync in Obsidian first.',
  inviteInstallBtn: 'Install Edge Sync in Obsidian',
  ptrPulling: 'Pull to refresh',
  ptrRelease: 'Release to refresh',
  ptrRefreshing: 'Refreshing…',
  adminTitle: 'Edge Sync Admin',
  adminSub: 'Zero-knowledge E2EE · Server holds no plaintext',
  zeroKnowledgeFootnote: 'Zero-knowledge E2EE · Server holds no plaintext',
  statUsers: 'Users',
  statTotalUsed: 'Storage',
  statActiveInvites: 'Active invites',
  usersSectionTitle: 'Users',
  usersEmpty: 'No users',
  colUsername: 'User',
  colUsageQuota: 'Used / Quota',
  colMaxFile: 'Max file',
  colLastActive: 'Last active',
  colStatus: 'Status',
  colActions: 'Actions',
  btnConfig: 'Config',
  btnPairSelf: 'Pair device',
  btnSelfEntry: 'Self link',
  btnCopiedEntry: 'Link copied',
  btnResetSlot: 'Reset cloud',
  invitesSectionTitle: 'Invite Links',
  btnNewInvite: 'New invite',
  invitesEmpty: 'No active invites',
  colInviteCode: 'Code',
  colUsedLimit: 'Used / Max',
  colQuotaMaxFile: 'Quota / Max file',
  colExpires: 'Expires',
  btnRevoke: 'Revoke',
  btnCopyLink: 'Copy link',
  inactiveDetailsTitle: 'Inactive records ({n})',
  inactiveDetailsSub: 'Expired or fully redeemed invite records',
  btnPruneInactive: 'Clear inactive',
  pruningText: 'Clearing...',
  pruneFailed: 'Failed to clear inactive records.',
  revokeFailed: 'Failed to revoke invite.',
  pdTitle: 'Pair My Device',
  pdLoading: 'Generating QR…',
  pdSub: 'You stay signed in; enter your master password once to unlock the sync key locally in this browser.',
  pdAccountLabel: 'Account',
  pdSubmit: 'Generate Pairing Link',
  pdSessionExpired: 'Session expired. Enter your master password to unlock.',
  pdWrongPassword: 'Incorrect master password.',
  qdTitle: 'Account Config',
  qdRefStrip: 'User used {used} · Total {total} / 5.00 GB free reference',
  qdWarnBelowUsed: 'Setting below current usage pauses new writes without deleting existing data.',
  qdQuotaLabel: 'Storage quota (MB)',
  qdMaxFileLabel: 'Max file size (MB)',
  qdSaveBtn: 'Save config',
  qdSavingText: 'Saving...',
  qdSaveFailed: 'Failed to save config.',
  valQuotaRange: 'Storage quota must be between 1 MB and 5120 MB (5 GB).',
  valMaxFileRange: 'Max file size must be between 1 MB and 200 MB.',
  valMaxFileGtQuota: 'Max file size cannot exceed storage quota.',
  valDaysRange: 'Expiry days must be between 1 and 365.',
  valUsesRange: 'Max uses must be between 1 and 100.',
  rdTitle: 'Reset Cloud Data',
  rdConfirmLead: 'Reset cloud data for {user}?',
  rdImpact1: 'Wipe all encrypted cloud chunks and sync history to reclaim space immediately',
  rdImpact2: 'Revoke all existing device sessions (old devices will pause sync gracefully)',
  rdImpact3: 'Keep all local notes on the user devices untouched and issue a one-time reset link',
  rdSubmit: 'Confirm Reset',
  rdSubmitting: 'Resetting...',
  rdFailed: 'Reset failed.',
  rdSummary: 'Freed {freed} · Revoked {sessions} sessions',
  rdLinkLabel: 'One-time reset link (send to the user to set a new master password)',
  rdCopyLink: 'Copy reset link',
  idTitle: 'New Invite Link',
  idDaysLabel: 'Valid days',
  idUsesLabel: 'Max uses',
  idQuotaLabel: 'Per-user quota (MB)',
  idMaxFileLabel: 'Max file size (MB)',
  idSubmit: 'Create Invite',
  idSubmitting: 'Creating...',
  idFailed: 'Failed to create invite.',
  idResultLead: 'Invite link created. Share it with your friend to register in their browser.',
  idCopyLink: 'Copy invite link',
  langLabel: 'Language',
  versionLabel: 'Version',
  checkUpdateBtn: 'Check updates',
  checkingUpdate: 'Checking...',
  upToDate: 'Up to date',
  updateAvailable: 'Update v{v} available',
  viewRelease: 'View release',
  checkUpdateFailed: 'Unable to check updates',
  offlineTitle: 'Offline - Edge Sync',
  offlineHeading: 'You are offline',
  offlineSub: 'Unable to reach the Edge Sync server. Check your connection and retry.',
};

const JA: ServerTranslations = {
  htmlLang: 'ja',
  appName: 'Edge Sync',
  close: '閉じる',
  cancel: 'キャンセル',
  done: '完了',
  copy: 'コピー',
  copied: 'コピー済み',
  retry: '再試行',
  logout: 'ログアウト',
  adminBadge: '管理者',
  youBadge: 'あなた',
  statusActive: '正常',
  statusResetPending: '再設定待ち',
  statusValid: '有効',
  statusExpired: '期限切れ',
  statusExhausted: '上限到達',
  statusRevoked: '取消済み',
  networkError: '通信に失敗しました。再試行してください。',
  cryptoError: 'ローカル鍵導出または通信に失敗しました。',
  keyCheckFailed: 'マスターパスワードのローカル検証に失敗しました。',
  usernameLabel: 'ユーザー名',
  passwordLabel: 'パスワード',
  masterPasswordLabel: 'マスターパスワード',
  confirmPasswordLabel: 'マスターパスワード（確認）',
  passwordMismatch: 'パスワードが一致しません。',
  derivingKey: 'ローカルで鍵を導出中...',
  rateLimitedWait: '待機 ({s}s)',
  openObsidianPair: 'Obsidian を開いてペアリング',
  copyPairLink: 'ペアリングリンクをコピー',
  copyRawCodeTitle: 'ペアリングリンクをコピー',
  copyRawCodeBtn: 'ペアリングリンクをコピー',
  pairCountdownPrefix: 'リンク有効期限 {s}s',
  pairExpiredHint: 'ペアリングリンク期限切れ',
  pairSendingObsidian: 'Obsidian へ送信中…',
  pairActiveVaultNote: '現在開いている Obsidian 保管庫に自動設定されます。',
  pairFallbackHint: '応答がない場合は、Obsidian で制限モードを解除し Edge Sync を導入・有効化するか、リンクをコピーして手動貼り付けしてください。',
  pairOpenPluginBtn: 'プラグイン画面を開く',
  pairInstallPrefix: '未インストールですか？',
  pairInstallLink: 'Obsidian で Edge Sync をインストール',
  pairCopiedHint: 'コピーしました。Obsidian → Edge Sync 設定に貼り付けて接続できます。',
  pairRegenerateBtn: 'ペアリングリンクを再生成',
  landingWechatWarn: 'WeChat 内では Obsidian を直接起動できません。右上の「···」から標準ブラウザで開いてください。',
  landingStep1Done: 'プラグイン画面を開きました',
  bootTitle: 'Edge Sync 初期設定',
  bootHeading: 'Edge Sync 初期設定',
  bootSub: '管理者アカウントを作成します（1回限り）。鍵はブラウザ内で生成され、パスワードは送信されません。',
  bootUsernameLabel: '管理者ユーザー名',
  bootPasswordLabel: 'マスターパスワード（8文字以上）',
  bootSubmit: '初期化して管理画面へ',
  bootDoneHeading: '初期化が完了しました',
  bootDoneSub: '管理画面へ進む前に、ワンタイム復旧キーをオフラインで保存してください。',
  recoveryKeyTitle: 'ワンタイム復旧キー（Recovery Key）',
  copyRecoveryKey: 'キーをコピー',
  enterAdmin: '管理画面を開く',
  bootFailed: '初期化に失敗しました',
  portalTitle: 'Edge Sync',
  portalSub: 'ユーザー名とマスターパスワードでログインします。鍵はローカルでのみ導出されます。',
  rememberMeLabel: '30日間ログインを維持',
  loginBtn: 'ログイン',
  loginFailed: 'ユーザー名またはマスターパスワードが正しくありません。',
  pairCreateFailed: 'ペアリングリンクの生成に失敗しました。',
  inviteUnavailableTitle: '招待リンク無効 - Edge Sync',
  inviteUnavailableHeading: '招待リンクを利用できません',
  inviteUnavailableDefault: 'この招待リンクは無効または期限切れです。管理者に再発行を依頼してください。',
  backHome: 'ホームへ戻る',
  inviteJoinHeading: 'Edge Sync に参加',
  inviteResetHeading: '暗号化保管庫を再初期化',
  inviteSubQuota: '割当容量 {quota} · 最大ファイル {maxFile}。マスターパスワードはローカルで鍵導出され送信されません。',
  invitePasswordLabel: 'マスターパスワード（8文字以上）',
  inviteCreateBtn: '専用保管庫を作成',
  inviteResetBtn: '鍵を再設定してリンク生成',
  inviteReadyHeading: '保管庫の準備が完了しました',
  inviteReadySub: 'まず復旧キーを保存し、QR読み取りまたはボタンから Obsidian を接続してください。',
  recoveryKeyWarn: 'この画面で1度だけ表示され、サーバーには保存されません。必ず控えてください。',
  inviteRegisterFailed: '登録に失敗しました',
  landingTitle: 'デバイスペアリング - Edge Sync',
  landingHeading: 'Obsidian を接続',
  landingSub: 'ゼロ知識 E2EE ペアリング。鍵は URL フラグメント内に留まりサーバーへは送信されません。',
  landingInvalidHeading: 'ペアリングリンク無効',
  landingInvalidSub: 'このリンクは無効または使用済みです。ログイン済み端末で再生成してください。',
  landingExpiredSub: 'このリンクは5分間の有効期限を超過しました。ログイン済み端末で再生成してください。',
  landingMissingKey: 'リンクにローカル鍵フラグメント（#k=）が含まれていません。完全なリンクを開いてください。',
  landingFirstTimeTitle: '初めての方：2ステップ導入',
  landingSwitchPlatform: 'OS切替',
  landingMacLinuxStep1: '手順1：ターミナルで1行インストールを実行（Vault を自動検出しプラグインを有効化）',
  landingWindowsStep1: '手順1：PowerShell で1行インストールを実行（Vault を自動検出しプラグインを有効化）',
  landingMobileOfficialStep1: '手順1：Obsidian コミュニティプラグインから Edge Sync を導入・有効化',
  landingMobileOfficialBtn: 'プラグイン画面を開く',
  landingMobileBratStep1: '手順1：Obsidian で BRAT を導入し、以下のリポジトリを追加',
  landingMobileBratOpenBtn: 'Obsidian で BRAT を開く',
  landingMobileBratCopyRepo: 'リポジトリをコピー',
  landingStep2Return: '手順2：Obsidian を再起動または切替後、上の「Obsidian を開いてペアリング」を押してください。',
  landingCopyCmd: 'コマンドをコピー',
  landingStep1Title: 'Edge Sync プラグインをインストール',
  landingStep1Note: '導入済みなら不要です。制限モードが表示されたら解除し「インストール → 有効化」後に戻ってください（Obsidian 1.8.7+）。',
  landingStep2Title: '保管庫を接続',
  landingStep2Btn: 'ワンタップでペアリング',
  landingStep2Returned: '準備完了。下のボタンで自動設定を完了できます',
  landingManualFold: 'デスクトップ CLI 導入（任意）',
  landingCliFold: 'ターミナル実行で自動インストール・有効化できます',
  inviteInstallHint: '初回端末の場合は、Obsidian で制限モードを解除しプラグインを導入・有効化してください。',
  inviteInstallBtn: 'Obsidian で Edge Sync を導入',
  ptrPulling: '下に引いて更新',
  ptrRelease: '離して更新',
  ptrRefreshing: '更新中…',
  adminTitle: 'Edge Sync 管理',
  adminSub: 'ゼロ知識暗号化 · サーバーは平文を保持しません',
  zeroKnowledgeFootnote: 'ゼロ知識暗号化 · サーバーは平文を保持しません',
  statUsers: 'ユーザー',
  statTotalUsed: '総容量',
  statActiveInvites: '有効な招待',
  usersSectionTitle: 'ユーザー',
  usersEmpty: 'ユーザーなし',
  colUsername: 'ユーザー',
  colUsageQuota: '使用量 / 上限',
  colMaxFile: '最大ファイル',
  colLastActive: '最終利用',
  colStatus: '状態',
  colActions: '操作',
  btnConfig: '設定',
  btnPairSelf: '端末ペアリング',
  btnSelfEntry: '入口リンク',
  btnCopiedEntry: 'コピー済み',
  btnResetSlot: 'クラウド初期化',
  invitesSectionTitle: '招待リンク',
  btnNewInvite: '招待を作成',
  invitesEmpty: '有効な招待はありません',
  colInviteCode: 'コード',
  colUsedLimit: '使用 / 上限',
  colQuotaMaxFile: '容量 / 最大ファイル',
  colExpires: '有効期限',
  btnRevoke: '取消',
  btnCopyLink: 'リンクコピー',
  inactiveDetailsTitle: '失効済み履歴 ({n})',
  inactiveDetailsSub: '期限切れまたは上限に達した招待履歴',
  btnPruneInactive: '失効履歴を削除',
  pruningText: '削除中...',
  pruneFailed: '失効履歴の削除に失敗しました。',
  revokeFailed: '招待の取消に失敗しました。',
  pdTitle: '自分の端末をペアリング',
  pdLoading: 'QR を生成中…',
  pdSub: 'ログイン状態は維持されています。同期鍵をローカルで復号するためマスターパスワードを一度入力してください。',
  pdAccountLabel: 'アカウント',
  pdSubmit: 'ペアリングリンクを生成',
  pdSessionExpired: 'セッション期限切れです。マスターパスワードを再入力してください。',
  pdWrongPassword: 'マスターパスワードが正しくありません。',
  qdTitle: 'アカウント設定',
  qdRefStrip: '現在使用 {used} · 全体使用 {total} / 5.00 GB 目安',
  qdWarnBelowUsed: '現在使用量未満に設定すると新規書込が一時停止されます（既存データは削除されません）。',
  qdQuotaLabel: '容量上限 (MB)',
  qdMaxFileLabel: '単一ファイル上限 (MB)',
  qdSaveBtn: '設定を保存',
  qdSavingText: '保存中...',
  qdSaveFailed: '保存に失敗しました。',
  valQuotaRange: '容量上限は 1 MB 〜 5120 MB（5 GB）の範囲で指定してください。',
  valMaxFileRange: '単一ファイル上限は 1 MB 〜 200 MB の範囲で指定してください。',
  valMaxFileGtQuota: '単一ファイル上限は容量上限を超えられません。',
  valDaysRange: '有効日数は 1 〜 365 日の範囲で指定してください。',
  valUsesRange: '利用上限人数は 1 〜 100 人の範囲で指定してください。',
  rdTitle: 'クラウドデータ初期化',
  rdConfirmLead: '{user} のクラウドデータを初期化しますか？',
  rdImpact1: 'クラウド上の暗号化データと履歴を全消去し、容量を即時解放します',
  rdImpact2: '旧端末のセッショントークンを全失効させます（同期は安全に一時停止）',
  rdImpact3: '端末ローカルのノートは一切削除せず、再設定用ワンタイムリンクを発行します',
  rdSubmit: 'リセット実行',
  rdSubmitting: 'リセット中...',
  rdFailed: 'リセットに失敗しました。',
  rdSummary: '{freed} 解放 · {sessions} 件のセッションを失効',
  rdLinkLabel: 'ワンタイム再設定リンク（本人へ共有してください）',
  rdCopyLink: '再設定リンクをコピー',
  idTitle: '新規招待リンク',
  idDaysLabel: '有効日数',
  idUsesLabel: '利用人数',
  idQuotaLabel: '1人あたり容量 (MB)',
  idMaxFileLabel: '最大ファイル (MB)',
  idSubmit: '招待リンクを発行',
  idSubmitting: '発行中...',
  idFailed: '招待リンクの発行に失敗しました。',
  idResultLead: '招待リンクを発行しました。ブラウザで開いて登録するよう共有してください。',
  idCopyLink: '招待リンクをコピー',
  langLabel: '言語',
  versionLabel: 'バージョン',
  checkUpdateBtn: '更新を確認',
  checkingUpdate: '確認中...',
  upToDate: '最新です',
  updateAvailable: '新バージョン v{v}',
  viewRelease: 'リリースを見る',
  checkUpdateFailed: '更新を確認できません',
  offlineTitle: 'オフライン - Edge Sync',
  offlineHeading: 'オフラインです',
  offlineSub: 'Edge Sync サーバーに接続できません。ネットワークを確認して再試行してください。',
};

const KO: ServerTranslations = {
  htmlLang: 'ko',
  appName: 'Edge Sync',
  close: '닫기',
  cancel: '취소',
  done: '완료',
  copy: '복사',
  copied: '복사됨',
  retry: '다시 시도',
  logout: '로그아웃',
  adminBadge: '관리자',
  youBadge: '나',
  statusActive: '정상',
  statusResetPending: '재설정 대기',
  statusValid: '유효',
  statusExpired: '만료됨',
  statusExhausted: '소진됨',
  statusRevoked: '취소됨',
  networkError: '네트워크 요청에 실패했습니다. 다시 시도해 주세요.',
  cryptoError: '로컬 키 파생 또는 요청에 실패했습니다.',
  keyCheckFailed: '마스터 비밀번호 로컬 검증에 실패했습니다.',
  usernameLabel: '사용자 이름',
  passwordLabel: '비밀번호',
  masterPasswordLabel: '마스터 비밀번호',
  confirmPasswordLabel: '마스터 비밀번호 확인',
  passwordMismatch: '비밀번호가 일치하지 않습니다.',
  derivingKey: '로컬에서 키 파생 중...',
  rateLimitedWait: '대기 ({s}s)',
  openObsidianPair: 'Obsidian 열어 페어링',
  copyPairLink: '페어링 링크 복사',
  copyRawCodeTitle: '페어링 링크 복사',
  copyRawCodeBtn: '페어링 링크 복사',
  pairCountdownPrefix: '링크 유효 {s}s',
  pairExpiredHint: '페어링 링크 만료',
  pairSendingObsidian: 'Obsidian으로 전송 중…',
  pairActiveVaultNote: '현재 열린 Obsidian 보관함에 자동 구성됩니다.',
  pairFallbackHint: '응답이 없나요? 처음 사용 시 Obsidian에서 제한 모드를 끄고 Edge Sync를 설치·활성화하거나, 링크를 복사해 직접 붙여넣으세요.',
  pairOpenPluginBtn: '플러그인 열기',
  pairInstallPrefix: '플러그인이 없나요?',
  pairInstallLink: 'Obsidian에서 Edge Sync 설치',
  pairCopiedHint: '복사되었습니다. Obsidian → Edge Sync 설정에 붙여넣어 연결하세요.',
  pairRegenerateBtn: '페어링 링크 다시 생성',
  landingWechatWarn: 'WeChat에서는 Obsidian을 직접 열 수 없습니다. 우측 상단 "···"에서 기본 브라우저로 열어 주세요.',
  landingStep1Done: '플러그인 화면을 열었습니다',
  bootTitle: 'Edge Sync 초기화',
  bootHeading: 'Edge Sync 초기화',
  bootSub: '관리자 계정을 최초 1회 설정합니다. 모든 키는 브라우저에서 로컬 생성되며 비밀번호는 전송되지 않습니다.',
  bootUsernameLabel: '관리자 사용자 이름',
  bootPasswordLabel: '마스터 비밀번호 (8자 이상)',
  bootSubmit: '초기화 후 콘솔 열기',
  bootDoneHeading: '초기화 완료',
  bootDoneSub: '관리 콘솔로 이동하기 전에 일회용 복구 키를 오프라인에 보관하세요.',
  recoveryKeyTitle: '일회용 복구 키 (Recovery Key)',
  copyRecoveryKey: '키 복사',
  enterAdmin: '관리 콘솔 열기',
  bootFailed: '초기화에 실패했습니다',
  portalTitle: 'Edge Sync',
  portalSub: '사용자 이름과 마스터 비밀번호로 로그인하세요. 키는 로컬에서만 파생됩니다.',
  rememberMeLabel: '30일간 로그인 유지',
  loginBtn: '로그인',
  loginFailed: '사용자 이름 또는 마스터 비밀번호가 올바르지 않습니다.',
  pairCreateFailed: '페어링 링크 생성에 실패했습니다.',
  inviteUnavailableTitle: '초대 링크 사용 불가 - Edge Sync',
  inviteUnavailableHeading: '초대 링크를 사용할 수 없습니다',
  inviteUnavailableDefault: '유효하지 않거나 만료된 초대 링크입니다. 관리자에게 새로 요청하세요.',
  backHome: '홈으로',
  inviteJoinHeading: 'Edge Sync 가입',
  inviteResetHeading: '암호화 보관함 재초기화',
  inviteSubQuota: '할당 용량 {quota} · 최대 파일 {maxFile}. 마스터 비밀번호는 로컬에서 키를 파생하며 서버로 전송되지 않습니다.',
  invitePasswordLabel: '마스터 비밀번호 (8자 이상)',
  inviteCreateBtn: '전용 암호화 보관함 생성',
  inviteResetBtn: '키 재설정 및 링크 생성',
  inviteReadyHeading: '보관함 준비 완료',
  inviteReadySub: '먼저 일회용 복구 키를 저장한 뒤, QR 스캔 또는 버튼으로 Obsidian을 연결하세요.',
  recoveryKeyWarn: '이 화면에서 단 한 번만 표시되며 서버에는 저장되지 않습니다.',
  inviteRegisterFailed: '가입에 실패했습니다',
  landingTitle: '기기 페어링 - Edge Sync',
  landingHeading: 'Obsidian 연결',
  landingSub: '영지식 E2EE 페어링입니다. 키는 URL 해시(#k=)에만 머물며 서버로 전송되지 않습니다.',
  landingInvalidHeading: '페어링 링크 사용 불가',
  landingInvalidSub: '유효하지 않거나 이미 사용된 링크입니다. 로그인된 기기에서 다시 생성하세요.',
  landingExpiredSub: '이 링크는 5분 유효 기간이 만료되었습니다. 로그인된 기기에서 다시 생성하세요.',
  landingMissingKey: '링크에 로컬 키 조각(#k=)이 없습니다. 전체 링크를 다시 스캔하거나 복사해 주세요.',
  landingFirstTimeTitle: '처음이신가요? 2단계 설치',
  landingSwitchPlatform: 'OS 전환',
  landingMacLinuxStep1: '1단계: 터미널에서 한 줄 설치 실행 (Vault 자동 감지 및 플러그인 활성화)',
  landingWindowsStep1: '1단계: PowerShell에서 한 줄 설치 실행 (Vault 자동 감지 및 플러그인 활성화)',
  landingMobileOfficialStep1: '1단계: Obsidian 커뮤니티 플러그인에서 Edge Sync 설치 및 활성화',
  landingMobileOfficialBtn: '플러그인 마켓 열기',
  landingMobileBratStep1: '1단계: Obsidian에 BRAT 플러그인을 설치한 뒤 아래 저장소를 추가',
  landingMobileBratOpenBtn: 'Obsidian에서 BRAT 열기',
  landingMobileBratCopyRepo: '저장소 복사',
  landingStep2Return: '2단계: Obsidian을 재시작하거나 전환한 뒤 위의 "Obsidian 열어 페어링"을 누르세요.',
  landingCopyCmd: '명령어 복사',
  landingStep1Title: 'Edge Sync 플러그인 설치',
  landingStep1Note: '이미 설치했다면 건너뛰세요. 제한 모드가 뜨면 해제하고 설치·활성화 후 돌아오세요 (Obsidian 1.8.7+).',
  landingStep2Title: '보관함 연결',
  landingStep2Btn: '원클릭 페어링 완료',
  landingStep2Returned: '준비 완료 — 아래 버튼을 눌러 자동 설정을 완료하세요',
  landingManualFold: '데스크톱 CLI 설치 (선택)',
  landingCliFold: '터미널 실행으로 플러그인을 자동 설치 및 활성화합니다',
  inviteInstallHint: '처음 사용하는 기기라면 Obsidian에서 제한 모드를 끄고 플러그인을 설치·활성화하세요.',
  inviteInstallBtn: 'Obsidian에서 Edge Sync 설치',
  ptrPulling: '당겨서 새로고침',
  ptrRelease: '놓아서 새로고침',
  ptrRefreshing: '새로고침 중…',
  adminTitle: 'Edge Sync 관리',
  adminSub: '영지식 암호화 · 서버는 평문을 보관하지 않습니다',
  zeroKnowledgeFootnote: '영지식 암호화 · 서버는 평문을 보관하지 않습니다',
  statUsers: '사용자',
  statTotalUsed: '총 용량',
  statActiveInvites: '유효 초대',
  usersSectionTitle: '사용자',
  usersEmpty: '사용자 없음',
  colUsername: '사용자',
  colUsageQuota: '사용량 / 할당량',
  colMaxFile: '최대 파일',
  colLastActive: '최근 활동',
  colStatus: '상태',
  colActions: '작업',
  btnConfig: '설정',
  btnPairSelf: '기기 페어링',
  btnSelfEntry: '셀프 링크',
  btnCopiedEntry: '복사됨',
  btnResetSlot: '클라우드 초기화',
  invitesSectionTitle: '초대 링크',
  btnNewInvite: '초대 생성',
  invitesEmpty: '유효한 초대가 없습니다',
  colInviteCode: '코드',
  colUsedLimit: '사용 / 최대',
  colQuotaMaxFile: '할당량 / 최대 파일',
  colExpires: '만료일',
  btnRevoke: '취소',
  btnCopyLink: '링크 복사',
  inactiveDetailsTitle: '만료된 기록 ({n})',
  inactiveDetailsSub: '만료되었거나 인원이 소진된 초대 기록',
  btnPruneInactive: '만료 기록 삭제',
  pruningText: '삭제 중...',
  pruneFailed: '만료 기록 삭제에 실패했습니다.',
  revokeFailed: '초대 취소에 실패했습니다.',
  pdTitle: '내 기기 페어링',
  pdLoading: 'QR 생성 중…',
  pdSub: '로그인 상태는 유지됩니다. 로컬에서 동기화 키를 잠금 해제하려면 마스터 비밀번호를 한 번 입력하세요.',
  pdAccountLabel: '계정',
  pdSubmit: '페어링 링크 생성',
  pdSessionExpired: '세션이 만료되었습니다. 마스터 비밀번호를 다시 입력해 주세요.',
  pdWrongPassword: '마스터 비밀번호가 올바르지 않습니다.',
  qdTitle: '계정 설정',
  qdRefStrip: '현재 사용 {used} · 전체 사용 {total} / 5.00 GB 기준',
  qdWarnBelowUsed: '현재 사용량보다 낮게 설정하면 기존 데이터는 유지되고 새 쓰기만 일시 중지됩니다.',
  qdQuotaLabel: '저장 공간 할당량 (MB)',
  qdMaxFileLabel: '단일 파일 제한 (MB)',
  qdSaveBtn: '설정 저장',
  qdSavingText: '저장 중...',
  qdSaveFailed: '설정 저장에 실패했습니다.',
  valQuotaRange: '저장 공간 할당량은 1 MB ~ 5120 MB (5 GB) 사이여야 합니다.',
  valMaxFileRange: '단일 파일 제한은 1 MB ~ 200 MB 사이여야 합니다.',
  valMaxFileGtQuota: '단일 파일 제한은 저장 공간 할당량을 초과할 수 없습니다.',
  valDaysRange: '유효 일수는 1 ~ 365일 사이여야 합니다.',
  valUsesRange: '최대 인원은 1 ~ 100명 사이여야 합니다.',
  rdTitle: '클라우드 데이터 초기화',
  rdConfirmLead: '{user}의 클라우드 데이터를 초기화하시겠습니까?',
  rdImpact1: '클라우드의 모든 암호화 청크와 기록을 삭제하고 공간을 즉시 확보합니다',
  rdImpact2: '기존 기기의 모든 세션을 만료시킵니다 (동기화 안전 일시 정지)',
  rdImpact3: '사용자 기기의 로컬 노트는 삭제하지 않으며 일회용 재설정 링크를 발급합니다',
  rdSubmit: '초기화 확인',
  rdSubmitting: '초기화 중...',
  rdFailed: '초기화에 실패했습니다.',
  rdSummary: '{freed} 확보 · {sessions}개 세션 만료됨',
  rdLinkLabel: '일회용 재설정 링크 (본인에게 전달하세요)',
  rdCopyLink: '재설정 링크 복사',
  idTitle: '새 초대 링크',
  idDaysLabel: '유효 일수',
  idUsesLabel: '최대 인원',
  idQuotaLabel: '1인당 할당량 (MB)',
  idMaxFileLabel: '최대 파일 (MB)',
  idSubmit: '초대 링크 생성',
  idSubmitting: '생성 중...',
  idFailed: '초대 링크 생성에 실패했습니다.',
  idResultLead: '초대 링크가 생성되었습니다. 브라우저에서 열어 가입하도록 공유하세요.',
  idCopyLink: '초대 링크 복사',
  langLabel: '언어',
  versionLabel: '버전',
  checkUpdateBtn: '업데이트 확인',
  checkingUpdate: '확인 중...',
  upToDate: '최신 버전',
  updateAvailable: '새 버전 v{v}',
  viewRelease: '릴리스 보기',
  checkUpdateFailed: '업데이트를 확인할 수 없음',
  offlineTitle: '오프라인 - Edge Sync',
  offlineHeading: '오프라인 상태입니다',
  offlineSub: 'Edge Sync 서버에 연결할 수 없습니다. 네트워크를 확인한 뒤 다시 시도하세요.',
};

export const SERVER_TRANSLATIONS: Record<ServerLocale, ServerTranslations> = {
  'zh-CN': ZH_CN,
  'zh-TW': ZH_TW,
  en: EN,
  ja: JA,
  ko: KO,
};

export function getTranslations(locale: ServerLocale): ServerTranslations {
  return SERVER_TRANSLATIONS[locale] ?? EN;
}

export function fmtT(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_: string, k: string) =>
    vars[k] !== undefined ? String(vars[k]) : `{${k}}`,
  );
}

export function resolveServerLocale(input?: string | null): ServerLocale {
  return resolveLocale(input);
}

export function detectRequestLocale(
  request: Request,
  cookies: Record<string, string>,
): { locale: ServerLocale; fromQuery: boolean } {
  const url = new URL(request.url);
  const qLang = url.searchParams.get('lang')?.trim();
  if (qLang) {
    return { locale: resolveServerLocale(qLang), fromQuery: true };
  }
  const cookieLang = cookies[LANG_COOKIE_NAME]?.trim();
  if (cookieLang) {
    return { locale: resolveServerLocale(cookieLang), fromQuery: false };
  }
  const accept = request.headers.get('Accept-Language');
  return { locale: resolveServerLocale(accept), fromQuery: false };
}
