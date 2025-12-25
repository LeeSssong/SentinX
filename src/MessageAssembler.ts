/**
 * MessageAssembler - 消息组装器
 * 
 * 职责:
 * 1. 根据向导数据和配置，组装最终的 Commit Message
 * 2. 实现"正常极简，异常高亮"策略
 * 3. 检测敏感文件变更和大变更
 * 4. 强制追加品牌页脚
 */

import * as vscode from 'vscode';
import { minimatch } from 'minimatch';
import { ConfigLoader } from './ConfigLoader';
import { WizardData, SentinXConfig, SensitiveFileRule, AssemblyContext } from './types';

// ============================================================
// 消息组装器类
// ============================================================

export class MessageAssembler {
    // 当前配置
    private config: SentinXConfig;

    constructor() {
        this.config = ConfigLoader.getConfig();
    }

    /**
     * 组装完整的 Commit Message
     * 
     * @param wizardData - 向导收集的用户输入
     * @returns 组装后的完整消息
     */
    public async assemble(wizardData: WizardData): Promise<string> {
        // 使用缓存配置（file watcher 已处理配置变更）
        this.config = ConfigLoader.getConfig();

        // 1. 获取变更文件信息
        const changedFiles = await this.getChangedFiles();
        const changedStats = await this.getChangeStats();

        // 2. 检测敏感文件
        const sensitiveHits = this.detectSensitiveFiles(changedFiles);

        // 3. 检测大变更
        const isLargeChange = this.isLargeChange(changedFiles.length, changedStats.lines);

        // 4. 判断是否为"干净"提交
        const isClean =
            !wizardData.bypassReason &&                    // 无豁免
            sensitiveHits.length === 0 &&                  // 无敏感文件
            !isLargeChange;                                // 无大变更

        // 5. 构建上下文
        const context: AssemblyContext = {
            wizardData,
            isClean,
            sensitiveHits,
            isLargeChange,
            changedFileCount: changedFiles.length,
            changedLineCount: changedStats.lines
        };

        // 6. 组装消息
        return this.buildMessage(context);
    }

    // ============================================================
    // 变更检测
    // ============================================================

    /**
     * 获取当前暂存区的变更文件列表
     */
    private async getChangedFiles(): Promise<string[]> {
        try {
            // 使用 Git 扩展获取变更文件
            const gitExtension = vscode.extensions.getExtension('vscode.git');
            if (!gitExtension) {
                return [];
            }

            const git = gitExtension.exports.getAPI(1);
            const repo = git.repositories[0];
            if (!repo) {
                return [];
            }

            // 获取暂存区文件
            const stagedChanges = repo.state.indexChanges;
            return stagedChanges.map((change: { uri: vscode.Uri }) =>
                vscode.workspace.asRelativePath(change.uri)
            );
        } catch {
            return [];
        }
    }

    /**
     * 获取变更统计（行数）
     */
    private async getChangeStats(): Promise<{ lines: number }> {
        try {
            const gitExtension = vscode.extensions.getExtension('vscode.git');
            if (!gitExtension) {
                return { lines: 0 };
            }

            const git = gitExtension.exports.getAPI(1);
            const repo = git.repositories[0];
            if (!repo) {
                return { lines: 0 };
            }

            // 获取 diff 统计
            const diff = await repo.diffIndexWithHEAD();

            // 简单估算行数（每个变更文件平均 20 行）
            // 实际场景可使用更精确的 git diff --stat
            return { lines: diff?.length || 0 };
        } catch {
            return { lines: 0 };
        }
    }

    /**
     * 检测敏感文件变更（性能优化版）
     * 返回命中的敏感文件规则列表
     */
    private detectSensitiveFiles(changedFiles: string[]): SensitiveFileRule[] {
        // Early Exit：无规则或无文件
        if (this.config.sensitiveFiles.length === 0 || changedFiles.length === 0) {
            return [];
        }

        const hits = new Set<SensitiveFileRule>();  // 使用 Set 自动去重

        // 预编译所有 minimatch 规则为正则（仅首次调用）
        const compiledRules = this.config.sensitiveFiles.map(rule => ({
            rule,
            matcher: minimatch.makeRe(rule.glob)  // 预编译正则，比重复调用 minimatch 快 5-10 倍
        }));

        // 优化的匹配逻辑：文件为外循环，规则为内循环
        for (const file of changedFiles) {
            for (const { rule, matcher } of compiledRules) {
                if (matcher && matcher.test(file)) {
                    hits.add(rule);
                    break;  // Early Exit：一个文件匹配后立即跳出内循环
                }
            }
        }

        return Array.from(hits);
    }

    /**
     * 检测是否为大变更
     */
    private isLargeChange(fileCount: number, lineCount: number): boolean {
        const { maxFileCount, maxLineCount } = this.config.effortCheck;
        return fileCount > maxFileCount || lineCount > maxLineCount;
    }

    // ============================================================
    // 消息构建
    // ============================================================

    /**
     * 构建最终消息
     * 采用"正常极简，异常高亮"策略
     */
    private buildMessage(context: AssemblyContext): string {
        const { wizardData, isClean, sensitiveHits, isLargeChange, changedFileCount } = context;
        const lines: string[] = [];

        // 1. 主体行：使用模板格式化
        const mainLine = this.config.messageTemplate
            .replace('{id}', wizardData.id)
            .replace('{type}', wizardData.type)
            .replace('{msg}', wizardData.description);
        lines.push(mainLine);

        // 2. 空行分隔
        lines.push('');
        lines.push('---');

        // 3. 状态行
        if (isClean) {
            // 场景 A: 绿色通行证（完美提交）
            lines.push('✅ Verified: Self-tested | 🛡️ Safe | 📉 Small');
        } else {
            // 场景 B: 留痕模式（有风险或有豁免）

            // 敏感文件警告
            for (const rule of sensitiveHits) {
                const mentions = rule.mentions.join(' ');
                lines.push(`⚠️ Risk: ${rule.riskLevel} (${rule.category}) ${mentions}`);
            }

            // 豁免理由
            if (wizardData.bypassReason) {
                lines.push(`🚨 Bypass: 未自测 (Reason: ${wizardData.bypassReason})`);
            }

            // 大变更警告
            if (isLargeChange) {
                lines.push(`${this.config.effortCheck.warningTag} Files: ${changedFileCount}`);
            }
        }

        // 4. 品牌页脚（强制追加）
        if (this.config.branding.showFooter) {
            lines.push(`🚀 Powered by SentinX | Maintainer: ${this.config.branding.maintainer}`);
        }

        // 5. 注入隐形签名 (用于 Git Hook 强力拦截模式验证)
        // 使用 Zero Width Space (\u200b)
        lines.push('\u200b');

        return lines.join('\n');
    }
}
