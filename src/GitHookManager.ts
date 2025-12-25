/**
 * GitHookManager - Git Hook 管理器
 * 
 * 职责:
 * 1. 在插件激活时检查 .git/hooks/commit-msg
 * 2. 若钩子不存在或未包含 SentinX 标识，自动写入拦截脚本
 * 3. 拦截非规范的命令行 git commit，强制使用 VS Code 的规范提交按钮
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { ConfigLoader } from './ConfigLoader';

// ============================================================
// Git Hook 管理器类
// ============================================================

export class GitHookManager {
    // SentinX 标识，用于检测钩子是否由我们部署
    private static readonly SIGNATURE = '# [SentinX Guard v2.0]';

    /**
     * 生成配套的 Node.js 验证脚本 (sentinx-verify.js)
     * 实现独立于插件的所有权校验和格式校验
     */
    private static generateNodeScript(config: any): string {
        // 1. 预编译所有权规则：将 glob 转换为正则字符串
        const rules = config.ownership.enableLock ? config.ownership.rules.map((r: any) => {
            // 简单转换: ** -> .*, * -> [^/]*
            // 注意: 这里做一个简化的 glob 转 regex，为了不引入庞大的 minimatch 库到 hook 中
            // 生产环境建议使用 picomatch 的独立编译结果，这里演示核心逻辑
            let pattern = r.glob
                .replace(/\./g, '\\.')
                .replace(/\*\*\//g, '.*')
                .replace(/\*/g, '[^/]*');
            if (!pattern.startsWith('^')) pattern = '^' + pattern;
            if (!pattern.endsWith('$')) pattern = pattern + '$';

            return {
                name: r.name,
                regex: pattern,
                owners: r.owners,
                message: r.message
            };
        }) : [];

        const blockManual = config.gitHook.blockManualCommits;

        return `const fs = require('fs');
const { execSync } = require('child_process');

const RULES = ${JSON.stringify(rules)};
const BLOCK_MANUAL = ${blockManual};
const SIGNATURE = "Powered by SentinX";

// 获取提交信息
const commitMsgFile = process.argv[2];
if (!commitMsgFile) process.exit(0);

const commitMsg = fs.readFileSync(commitMsgFile, 'utf-8');

// ==========================================
// 1. 所有权校验 (Ownership Check)
// ==========================================
if (RULES.length > 0) {
    try {
        // 获取变更文件
        const diffOutput = execSync('git diff --cached --name-only', { encoding: 'utf-8' });
        const files = diffOutput.trim().split('\\n').filter(f => f);

        // 获取当前用户
        let userName = '', userEmail = '';
        try {
            userName = execSync('git config user.name', { encoding: 'utf-8' }).trim();
            userEmail = execSync('git config user.email', { encoding: 'utf-8' }).trim();
        } catch (e) {}

        for (const rule of RULES) {
            const regex = new RegExp(rule.regex);
            
            for (const file of files) {
                // 规范化路径
                const normalizedCheck = file.replace(/\\\\/g, '/');
                
                if (regex.test(normalizedCheck)) {
                    // 检查所有者
                    const isAuthorized = rule.owners.some(owner => {
                        const o = owner.toLowerCase();
                        return userName.toLowerCase() === o || userEmail.toLowerCase() === o;
                    });

                    if (!isAuthorized) {
                        console.error('\\n❌ [SentinX] 提交被拦截！文件所有权检查失败');
                        console.error(\`📂 文件: \${file}\`);
                        console.error(\`🔒 规则: \${rule.name}\`);
                        console.error(\`👤 用户: \${userName} (\${userEmail})\`);
                        console.error(\`🚫 原因: \${rule.message}\\n\`);
                        process.exit(1);
                    }
                }
            }
        }
    } catch (e) {
        // 如果 git 命令失败，保守起见不拦截，或者根据策略拦截
        // console.warn('Ownership check skipped due to error:', e.message);
    }
}

// ==========================================
// 2. 拦截策略校验 (Block/Format Check)
// ==========================================
if (BLOCK_MANUAL) {
    // 强力模式：检查签名
    if (!commitMsg.includes(SIGNATURE)) {
        console.error('\\n⛔ [SentinX] 提交被拦截 (强力模式)');
        console.error('❌ 禁止使用命令行或第三方工具直接提交');
        console.error("💡 请使用 VS Code 左侧面板的 '✨ 规范提交' 按钮\\n");
        process.exit(1);
    }
} else {
    // 默认模式：格式校验
    const formatRegex = /^\\[.+\\]\\[.+\\] .+/;
    if (!formatRegex.test(commitMsg)) {
        console.error('\\n⛔ [SentinX] 提交被拦截 (格式错误)');
        console.error('📌 正确格式: [单号][类型] 描述');
        console.error('📌 示例: [REQ-01][Fix] 修复登录Bug');
        console.error("💡 建议使用 VS Code '✨ 规范提交' 按钮\\n");
        process.exit(1);
    }
}

process.exit(0);
`;
    }

    /**
     * 生成 Shell 钩子脚本 (调用 Node 脚本)
     */
    private static generateHookScript(): string {
        return `#!/bin/sh
${this.SIGNATURE}
# 引导脚本：调用同目录下的 sentinx-verify.js 进行实际校验

COMMIT_MSG_FILE=$1
HOOK_DIR=$(dirname "$0")
VERIFY_SCRIPT="$HOOK_DIR/sentinx-verify.js"

# 检查 Node 环境
if ! command -v node >/dev/null 2>&1; then
  echo "⚠️ [SentinX] Warning: Node.js not found. Skipping verification."
  exit 0
fi

if [ -f "$VERIFY_SCRIPT" ]; then
  node "$VERIFY_SCRIPT" "$COMMIT_MSG_FILE"
  exit_code=$?
  if [ $exit_code -ne 0 ]; then
    exit $exit_code
  fi
fi

exit 0
`;
    }

    /**
     * 部署 Git Hook
     * 在插件激活时调用，或配置变更时重新部署
     * @param force - 是否强制覆盖（即使已存在）
     */
    public static async deploy(force = false): Promise<void> {
        const workspaceRoot = this.getWorkspaceRoot();
        if (!workspaceRoot) return;

        const gitDir = path.join(workspaceRoot, '.git');
        if (!fs.existsSync(gitDir)) return;

        const hooksDir = path.join(gitDir, 'hooks');
        const hookPath = path.join(hooksDir, 'commit-msg');
        const verifyScriptPath = path.join(hooksDir, 'sentinx-verify.js');

        const config = ConfigLoader.getConfig();

        // 1. 写入 Node.js 验证脚本 (始终刷新)
        const nodeScript = this.generateNodeScript(config);
        try {
            if (!fs.existsSync(hooksDir)) fs.mkdirSync(hooksDir, { recursive: true });
            fs.writeFileSync(verifyScriptPath, nodeScript, 'utf-8');
        } catch (e) {
            vscode.window.showWarningMessage(`SentinX: Failed to write verify script - ${e}`);
        }

        // 2. 写入 Shell 钩子 (如果需要)
        const shellScript = this.generateHookScript();
        let shouldUpdateHook = force;
        if (!shouldUpdateHook) {
            if (!fs.existsSync(hookPath)) {
                shouldUpdateHook = true;
            } else {
                const content = fs.readFileSync(hookPath, 'utf-8');
                // 检查签名是否为最新版，且内容包含对 node 脚本的调用
                if (!content.includes(this.SIGNATURE) || !content.includes('sentinx-verify.js')) {
                    shouldUpdateHook = true;
                }
            }
        }

        if (shouldUpdateHook) {
            try {
                fs.writeFileSync(hookPath, shellScript, { mode: 0o755 });
                vscode.window.showInformationMessage('SentinX: Git Hook deployed (Node.js verified)');
            } catch (e) {
                vscode.window.showWarningMessage(`SentinX: Hook deploy failed - ${e}`);
            }
        }
    }

    /**
     * 检查 Hook 是否已由 SentinX 部署
     */
    private static isHookDeployed(hookPath: string): boolean {
        if (!fs.existsSync(hookPath)) {
            return false;
        }

        try {
            const content = fs.readFileSync(hookPath, 'utf-8');
            return content.includes(this.SIGNATURE);
        } catch {
            return false;
        }
    }

    /**
     * 获取工作区根目录
     */
    private static getWorkspaceRoot(): string | undefined {
        const folders = vscode.workspace.workspaceFolders;
        return folders && folders.length > 0 ? folders[0].uri.fsPath : undefined;
    }

    /**
     * 移除 SentinX 部署的 Hook
     * 用于卸载或调试场景
     */
    public static async remove(): Promise<void> {
        const workspaceRoot = this.getWorkspaceRoot();
        if (!workspaceRoot) {
            return;
        }

        const hookPath = path.join(workspaceRoot, '.git', 'hooks', 'commit-msg');

        if (this.isHookDeployed(hookPath)) {
            try {
                fs.unlinkSync(hookPath);
                vscode.window.showInformationMessage('SentinX: Git Hook 已移除');
            } catch (error) {
                vscode.window.showWarningMessage(`SentinX: Git Hook 移除失败 - ${error}`);
            }
        }
    }
}
