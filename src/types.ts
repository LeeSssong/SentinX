/**
 * SentinX 类型定义文件
 * 定义所有配置项和数据结构的 TypeScript 接口
 */

// ============================================================
// Git Hook 配置
// ============================================================

/**
 * Git Hook 拦截策略配置
 * @property blockManualCommits - 是否开启强力拦截（禁用命令行及原生按钮提交）
 */
export interface GitHookConfig {
    blockManualCommits: boolean; // 默认 false
}

// ============================================================
// 品牌配置 - 强制锁定，不可被用户覆盖
// ============================================================

/**
 * 品牌署名配置
 * @property maintainer - 维护团队名称，显示在 Commit Message 页脚
 * @property showFooter - 是否在每条 Commit Message 底部显示品牌页脚
 */
export interface BrandingConfig {
    maintainer: string;   // 维护团队，如 "ATLR&AOCS技术团队"
    showFooter: boolean;  // 是否显示页脚，强制为 true
}

// ============================================================
// 字数限制配置
// ============================================================

/**
 * 提交信息字数限制策略
 * @property min - 最小字符数
 * @property max - 最大字符数
 * @property strategy - 计算策略: "chinese-weighted" 表示汉字算2字符
 */
export interface LengthLimitConfig {
    min: number;
    max: number;
    strategy: 'chinese-weighted' | 'simple';
}

// ============================================================
// 变更类型配置
// ============================================================

/**
 * 变更类型选项
 * @property label - 类型标签，如 "Feat", "Fix"
 * @property description - 类型描述，显示在 QuickPick 中
 */
export interface CommitType {
    label: string;       // 类型标签，将写入 Commit Message
    description: string; // 描述，如 "✨ 新功能 (ATLR/AOCS 业务需求)"
}

// ============================================================
// 敏感文件检测配置
// ============================================================

/**
 * 敏感文件规则
 * @property category - 分类名称，显示在风险提示中
 * @property glob - 文件匹配模式，如 "src/views/auth/**"
 * @property riskLevel - 风险等级: "High" 或 "Critical"
 * @property mentions - 需要 @ 提醒的人员列表
 */
export interface SensitiveFileRule {
    category: string;              // 分类，如 "柜面核心鉴权 (ATLR)"
    glob: string;                  // glob 匹配模式
    riskLevel: 'High' | 'Critical'; // 风险等级
    mentions: string[];            // 提醒人员，如 ["@PM", "@Architect"]
}

// ============================================================
// 效能卡点配置
// ============================================================

/**
 * 大变更检测配置
 * @property maxFileCount - 文件数阈值，超过则警告
 * @property maxLineCount - 行数阈值，超过则警告
 * @property warningTag - 警告标签，追加到 Commit Message
 */
export interface EffortCheckConfig {
    maxFileCount: number;  // 文件数阈值，默认 50
    maxLineCount: number;  // 行数阈值，默认 1000
    warningTag: string;    // 警告标签，如 "⚠️ [LARGE_CHANGE]"
}

// ============================================================
// 文件所有权管控配置
// ============================================================

/**
 * 文件所有权规则
 * @property name - 规则名称（用于日志和提示）
 * @property glob - 受保护文件的匹配模式
 * @property owners - 允许修改的 Git 用户列表（用户名或邮箱）
 * @property message - 违规时显示的提示信息
 */
export interface OwnershipRule {
    name: string;          // 规则名称，如 "核心架构文件锁定"
    glob: string;          // glob 匹配模式，如 "src/core/**/*"
    owners: string[];      // 允许的用户，如 ["tech-lead", "architect@bank.com"]
    message: string;       // 违规提示信息
}

/**
 * 文件所有权管控配置
 * @property enableLock - 是否启用文件所有权检查（开关）
 * @property rules - 所有权规则列表
 */
export interface OwnershipConfig {
    enableLock: boolean;       // 开关：是否启用本地强拦截，默认 false
    rules: OwnershipRule[];    // 规则列表
}

// ============================================================
// 完整配置结构
// ============================================================

/**
 * SentinX 完整配置
 * 所有字段都有内置默认值，用户可通过 .sentinx.jsonc 覆盖（除 branding 外）
 */
export interface SentinXConfig {
    gitHook: GitHookConfig;             // Hook 策略
    branding: BrandingConfig;           // 品牌配置（锁定）
    messageTemplate: string;            // 消息模板，如 "[{id}][{type}] {msg}"
    lengthLimit: LengthLimitConfig;     // 字数限制
    types: CommitType[];                // 变更类型列表
    checklist: string[];                // 自测口供清单
    bypassReasons: string[];            // 豁免理由列表
    sensitiveFiles: SensitiveFileRule[]; // 敏感文件规则
    effortCheck: EffortCheckConfig;     // 效能卡点
    ownership: OwnershipConfig;         // 文件所有权管控
}

// ============================================================
// 向导流程数据结构
// ============================================================

/**
 * 向导收集的用户输入数据
 */
export interface WizardData {
    id: string;            // Step 1: 单号
    type: string;          // Step 2: 类型
    description: string;   // Step 3: 描述
    checklist: string[];   // Step 4: 已勾选的自测项
    bypassReason?: string; // Step 4 分支: 豁免理由（若有）
}

// ============================================================
// 消息组装上下文
// ============================================================

/**
 * 消息组装所需的上下文信息
 */
export interface AssemblyContext {
    wizardData: WizardData;          // 向导收集的数据
    isClean: boolean;                // 是否为"干净"提交（全选自测 && 无敏感文件 && 无大变更）
    sensitiveHits: SensitiveFileRule[]; // 命中的敏感文件规则
    isLargeChange: boolean;          // 是否为大变更
    changedFileCount: number;        // 变更的文件数
    changedLineCount: number;        // 变更的行数
}
