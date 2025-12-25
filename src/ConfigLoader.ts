/**
 * ConfigLoader - 配置加载器
 * 
 * 职责:
 * 1. 从工作区根目录读取 .sentinx.jsonc 配置文件
 * 2. 使用 jsonc-parser 解析带注释的 JSON
 * 3. 深度合并用户配置与内置默认配置
 * 4. 强制锁定品牌配置，不允许用户覆盖
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as jsonc from 'jsonc-parser';
import { SentinXConfig } from './types';

// ============================================================
// 内置默认配置 - 零配置即可使用
// ============================================================

/**
 * 内置默认配置
 * 当用户没有提供 .sentinx.jsonc 时，使用此配置
 * 品牌配置 (branding) 即使用户覆盖也会被强制还原
 */
const DEFAULT_CONFIG: SentinXConfig = {
    // === Git Hook 策略 ===
    gitHook: {
        blockManualCommits: false
    },

    // === 品牌与署名 (核心资产，不可覆盖) ===
    branding: {
        maintainer: 'ATLR&AOCS技术团队',
        showFooter: true
    },

    // === 提交信息模板 ===
    messageTemplate: '[{id}][{type}] {msg}',

    // === 字数限制 ===
    lengthLimit: {
        min: 10,
        max: 100,
        strategy: 'chinese-weighted' // 汉字算2字符
    },

    // === 变更类型 (ATLR/AOCS 标准) ===
    types: [
        { label: 'Feat', description: '✨ 新功能 (ATLR/AOCS 业务需求)' },
        { label: 'Fix', description: '🐛 修缺陷 (生产/测试 BUG)' },
        { label: 'Docs', description: '📚 改文档 (不涉及代码)' },
        { label: 'Refactor', description: '♻️ 重构 (不改变业务逻辑)' }
    ],

    // === 自测口供清单 (默认全选) ===
    checklist: [
        '✅ [ATLR] 柜面端模拟器运行通过',
        '✅ [AOCS] 线下渠道联调环境验证通过',
        '✅ 已清理所有 console.log 及生产敏感调试代码',
        '✅ 核心逻辑已按照规范添加注释'
    ],

    // === 豁免理由 (紧急通道) ===
    bypassReasons: [
        '🔥 生产环境紧急修复 (Hotfix)',
        '🛠️ 仅用于测试环境调试',
        '👑 项目经理/架构师特批'
    ],

    // === 敏感文件雷达 (内置风控规则) ===
    sensitiveFiles: [
        {
            category: '柜面核心鉴权 (ATLR)',
            glob: 'src/views/auth/**',
            riskLevel: 'High',
            mentions: ['@GroupLeader']
        },
        {
            category: '渠道支付网关 (AOCS)',
            glob: 'src/api/payment/**',
            riskLevel: 'Critical',
            mentions: ['@PM', '@Architect']
        }
    ],

    // === 效能卡点 (静默预警) ===
    effortCheck: {
        maxFileCount: 50,
        maxLineCount: 1000,
        warningTag: '⚠️ [LARGE_CHANGE]'
    },

    // === 文件所有权管控 (默认关闭) ===
    ownership: {
        enableLock: false,  // 默认关闭，需用户主动开启
        rules: []           // 默认无规则
    }
};

// ============================================================
// 配置加载器类
// ============================================================

export class ConfigLoader {
    // 配置文件名
    private static readonly CONFIG_FILE_NAME = '.sentinx.jsonc';

    // 缓存已加载的配置，避免重复读取
    private static cachedConfig: SentinXConfig | null = null;

    /**
     * 获取当前配置
     * 优先读取 .sentinx.jsonc，若不存在则使用默认配置
     * 
     * @param forceReload - 是否强制重新加载（忽略缓存）
     * @returns 合并后的完整配置
     */
    public static getConfig(forceReload = false): SentinXConfig {
        // 使用缓存（除非强制刷新）
        if (this.cachedConfig && !forceReload) {
            return this.cachedConfig;
        }

        // 获取工作区根目录
        const workspaceRoot = this.getWorkspaceRoot();
        if (!workspaceRoot) {
            // 无工作区时使用默认配置
            this.cachedConfig = { ...DEFAULT_CONFIG };
            return this.cachedConfig;
        }

        // 读取并合并用户配置
        const userConfig = this.loadUserConfig(workspaceRoot);
        this.cachedConfig = this.mergeConfigs(DEFAULT_CONFIG, userConfig);

        return this.cachedConfig;
    }

    /**
     * 清除配置缓存
     * 当检测到配置文件变更时调用
     */
    public static clearCache(): void {
        this.cachedConfig = null;
    }

    /**
     * 获取工作区根目录
     */
    private static getWorkspaceRoot(): string | undefined {
        const folders = vscode.workspace.workspaceFolders;
        return folders && folders.length > 0 ? folders[0].uri.fsPath : undefined;
    }

    /**
     * 从工作区读取 .sentinx.jsonc 文件
     * 
     * @param workspaceRoot - 工作区根目录
     * @returns 解析后的用户配置（可能为空对象）
     */
    private static loadUserConfig(workspaceRoot: string): Partial<SentinXConfig> {
        const configPath = path.join(workspaceRoot, this.CONFIG_FILE_NAME);

        // 检查文件是否存在
        if (!fs.existsSync(configPath)) {
            return {};
        }

        try {
            // 读取文件内容
            const content = fs.readFileSync(configPath, 'utf-8');

            // 使用 jsonc-parser 解析带注释的 JSON
            const errors: jsonc.ParseError[] = [];
            const parsed = jsonc.parse(content, errors);

            // 如果有解析错误，打印警告但继续使用默认配置
            if (errors.length > 0) {
                vscode.window.showWarningMessage(
                    `SentinX: .sentinx.jsonc 配置文件解析错误，将使用默认配置`
                );
                return {};
            }

            return parsed || {};
        } catch (error) {
            // 读取失败时打印警告
            vscode.window.showWarningMessage(
                `SentinX: 无法读取 .sentinx.jsonc，将使用默认配置`
            );
            return {};
        }
    }

    /**
     * 深度合并配置
     * 用户配置覆盖默认配置，但 branding 始终使用默认值（强制锁定）
     * 
     * @param defaultConfig - 默认配置
     * @param userConfig - 用户配置
     * @returns 合并后的配置
     */
    private static mergeConfigs(
        defaultConfig: SentinXConfig,
        userConfig: Partial<SentinXConfig>
    ): SentinXConfig {
        // 深度合并
        const merged: SentinXConfig = {
            // Git Hook 策略
            gitHook: userConfig.gitHook
                ? { ...defaultConfig.gitHook, ...userConfig.gitHook }
                : { ...defaultConfig.gitHook },

            // 品牌配置强制锁定，始终使用默认值
            branding: { ...defaultConfig.branding },

            // 其他配置允许用户覆盖
            messageTemplate: userConfig.messageTemplate ?? defaultConfig.messageTemplate,
            lengthLimit: userConfig.lengthLimit
                ? { ...defaultConfig.lengthLimit, ...userConfig.lengthLimit }
                : { ...defaultConfig.lengthLimit },
            types: userConfig.types ?? [...defaultConfig.types],
            checklist: userConfig.checklist ?? [...defaultConfig.checklist],
            bypassReasons: userConfig.bypassReasons ?? [...defaultConfig.bypassReasons],
            sensitiveFiles: userConfig.sensitiveFiles ?? [...defaultConfig.sensitiveFiles],
            effortCheck: userConfig.effortCheck
                ? { ...defaultConfig.effortCheck, ...userConfig.effortCheck }
                : { ...defaultConfig.effortCheck },
            ownership: userConfig.ownership
                ? {
                    enableLock: userConfig.ownership.enableLock ?? defaultConfig.ownership.enableLock,
                    rules: userConfig.ownership.rules ?? [...defaultConfig.ownership.rules]
                }
                : { ...defaultConfig.ownership }
        };

        return merged;
    }

    /**
     * 获取内置默认配置（用于生成配置文件模板等场景）
     */
    public static getDefaultConfig(): SentinXConfig {
        return { ...DEFAULT_CONFIG };
    }
}
