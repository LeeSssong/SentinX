/**
 * OwnershipGuard - 文件所有权检查器
 * 
 * 职责:
 * 1. 获取当前 Git 用户信息
 * 2. 检查变更文件是否违反所有权规则
 * 3. 返回违规信息或允许通过
 */

import * as vscode from 'vscode';
import { minimatch } from 'minimatch';
import { ConfigLoader } from './ConfigLoader';
import { OwnershipRule } from './types';

// ============================================================
// 文件所有权检查器类
// ============================================================

export class OwnershipGuard {
    /**
     * 验证当前变更是否符合所有权规则
     * 
     * @param changedFiles - 变更的文件列表（相对路径）
     * @returns 违规信息字符串，如果通过则返回 null
     */
    public static async validate(changedFiles: string[]): Promise<string | null> {
        // 获取配置
        const config = ConfigLoader.getConfig();

        // 检查是否启用所有权检查
        console.log(`[SentinX Debug] EnableLock: ${config.ownership.enableLock}`);
        if (!config.ownership.enableLock) {
            return null; // 功能未启用，直接通过
        }

        // 获取当前 Git 用户
        const currentUser = await this.getGitUser();
        console.log(`[SentinX Debug] Current User: ${JSON.stringify(currentUser)}`);

        if (!currentUser) {
            // 无法获取 Git 用户信息，为安全起见，建议通过但给出警告
            console.warn('SentinX: 无法获取 Git 用户信息，跳过所有权检查');
            return null;
        }

        // 遍历所有权规则
        for (const rule of config.ownership.rules) {
            const violatedFiles: string[] = [];

            // 检查每个变更文件是否匹配规则
            for (const file of changedFiles) {
                // 规范化路径：确保统一使用 / 分隔符，且不以 / 开头
                const normalizedFile = file.replace(/\\/g, '/').replace(/^\//, '');

                // 调试日志 (发布时可注释)
                console.log(`[SentinX Debug] Checking: '${normalizedFile}' vs Rule: '${rule.glob}'`);

                if (minimatch(normalizedFile, rule.glob)) {
                    console.log(`[SentinX Debug] MATCH! Checking authorization for owners: ${rule.owners}`);
                    // 文件匹配规则，检查用户是否在允许列表中
                    if (!this.isUserAuthorized(currentUser, rule.owners)) {
                        console.log(`[SentinX Debug] REJECTED! User '${currentUser.name}' not in owners.`);
                        violatedFiles.push(file);
                    } else {
                        console.log(`[SentinX Debug] AUTHORIZED.`);
                    }
                }
            }

            // 如果有违规文件，返回错误信息
            if (violatedFiles.length > 0) {
                return this.buildViolationMessage(rule, violatedFiles, currentUser);
            }
        }

        // 所有检查通过
        return null;
    }

    // ============================================================
    // 辅助方法
    // ============================================================

    /**
     * 获取当前 Git 用户信息
     * @returns Git 用户对象 { name, email }，失败返回 null
     */
    private static async getGitUser(): Promise<{ name: string; email: string } | null> {
        try {
            // 获取工作区根目录
            const folders = vscode.workspace.workspaceFolders;
            if (!folders || folders.length === 0) {
                return null;
            }
            const cwd = folders[0].uri.fsPath;

            const exec = (command: string): Promise<string> => {
                return new Promise((resolve, reject) => {
                    import('child_process').then(cp => {
                        cp.exec(command, { cwd }, (error, stdout, stderr) => {
                            if (error) {
                                reject(error);
                            } else {
                                resolve(stdout.trim());
                            }
                        });
                    });
                });
            };

            let name = '';
            let email = '';

            try {
                name = await exec('git config user.name');
            } catch (e) {
                console.warn('[SentinX] Failed to get user.name', e);
            }

            try {
                email = await exec('git config user.email');
            } catch (e) {
                console.warn('[SentinX] Failed to get user.email', e);
            }

            // 如果读取失败，返回空字符串而不是 null，以便校验逻辑能继续运行（尽管可能校验失败）
            return { name, email };
        } catch (err) {
            console.warn('[SentinX] Failed to get git user info:', err);
            return null;
        }
    }

    /**
     * 检查用户是否被授权
     * @param currentUser - 当前 Git 用户
     * @param owners - 允许的所有者列表
     * @returns 是否授权
     */
    private static isUserAuthorized(
        currentUser: { name: string; email: string },
        owners: string[]
    ): boolean {
        // 检查用户名或邮箱是否在允许列表中
        return owners.some(owner => {
            const ownerLower = owner.toLowerCase();
            return (
                currentUser.name.toLowerCase() === ownerLower ||
                currentUser.email.toLowerCase() === ownerLower
            );
        });
    }

    /**
     * 构建违规错误信息
     * @param rule - 违反的规则
     * @param violatedFiles - 违规的文件列表
     * @param currentUser - 当前用户
     * @returns 格式化的错误信息
     */
    private static buildViolationMessage(
        rule: OwnershipRule,
        violatedFiles: string[],
        currentUser: { name: string; email: string }
    ): string {
        const fileList = violatedFiles.slice(0, 3).join('\n  - '); // 最多显示 3 个文件
        const moreFiles = violatedFiles.length > 3 ? `\n  - ... 及其他 ${violatedFiles.length - 3} 个文件` : '';

        return `❌ 提交被拒绝！文件所有权检查失败

📂 受保护的文件:
  - ${fileList}${moreFiles}

🔒 规则: ${rule.name}
👤 当前用户: ${currentUser.name} (${currentUser.email})
✅ 允许的用户: ${rule.owners.join(', ')}

${rule.message}`;
    }
}
