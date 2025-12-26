import * as vscode from 'vscode';
import * as cp from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import { ConfigLoader } from './ConfigLoader';

/**
 * 报表条目接口
 */
interface ReportEntry {
    hash: string;
    author: string;
    date: string;
    subject: string;
    body: string;

    // 解析出的字段
    isSentinX: boolean;    // 是否为 SentinX 规范提交
    ticketId?: string;     // 需求单号
    type?: string;         // 提交类型 (Feat/Fix...)
    description: string;   // 原始描述
    risk?: string;         // 风险等级 (High/Critical)
    bypass?: string;       // 豁免理由
    isLarge: boolean;      // 是否为大变更
    isSystem: boolean;     // 是否为系统操作 (Merge/Revert)
}

/**
 * SentinX 报表生成器 (智能日报)
 * 负责从 Git Log 中提取数据并生成可视化报告
 */
export class ReportGenerator {
    private static readonly SIGNATURE = 'Maintainer: ATLR&AOCS技术团队';

    /**
     * 生成并展示报表
     */
    public static async generate() {
        // 1. 获取时间范围
        const range = await this.promptTimeRange();
        if (!range) return;

        try {
            // 2. 拉取 Git Log
            await vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: "SentinX: 正在分析 Git Log...",
                cancellable: false
            }, async (progress) => {
                const workspaceRoot = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
                if (!workspaceRoot) throw new Error('未找到工作区根目录');

                const logs = await this.fetchGitLogs(workspaceRoot, range.since, range.until);
                const entries = this.parseLogs(logs);

                // 3. 生成 Markdown 报表
                const markdown = this.renderMarkdown(entries, range);

                // 4. 展示报表
                const fileName = `SentinX_Report_${new Date().toISOString().split('T')[0].replace(/-/g, '')}.md`;
                const filePath = path.join(workspaceRoot, fileName);

                fs.writeFileSync(filePath, markdown, 'utf8');
                const doc = await vscode.workspace.openTextDocument(filePath);
                await vscode.window.showTextDocument(doc, { preview: true });

                // 提示用户
                vscode.window.showInformationMessage(`✅ 报表已生成: ${fileName}`);
            });
        } catch (error: any) {
            vscode.window.showErrorMessage(`❌ 生成报表失败: ${error.message}`);
        }
    }

    /**
     * 弹出时间范围选择器
     */
    private static async promptTimeRange(): Promise<{ since: string; until: string; label: string } | null> {
        const items = [
            { label: '📅 今日 (Today)', since: '00:00', until: '', detail: '拉取今天零点之后的所有提交' },
            { label: '🌅 昨天 (Yesterday)', since: 'yesterday 00:00', until: 'yesterday 23:59', detail: '拉取昨天的所有提交' },
            { label: '📆 本周 (This Week)', since: '1 week ago', until: '', detail: '拉推过去 7 天的所有提交' },
            { label: '⏱️ 自定义 (Custom)', since: 'custom', until: '', detail: '手动输入特定的开始与结束时间' }
        ];

        const selected = await vscode.window.showQuickPick(items, {
            placeHolder: '选择报表统计的时间范围'
        });

        if (!selected) return null;

        if (selected.since === 'custom') {
            const start = await vscode.window.showInputBox({
                prompt: '请输入开始时间 (如: 2025-12-25 09:00)',
                placeHolder: 'YYYY-MM-DD HH:mm'
            });
            if (!start) return null;

            const end = await vscode.window.showInputBox({
                prompt: '请输入结束时间 (默认当前)',
                placeHolder: 'YYYY-MM-DD HH:mm (可选)'
            });

            return { since: start, until: end || '', label: `自定义 (${start} ~ ${end || '至今'})` };
        }

        return {
            since: selected.since,
            until: selected.until,
            label: selected.label.split(' ')[1]
        };
    }

    /**
     * 调用 Git 命令获取日志
     */
    private static fetchGitLogs(cwd: string, since: string, until: string): Promise<string> {
        return new Promise((resolve, reject) => {
            let cmd = `git log --since="${since}"`;
            if (until) cmd += ` --until="${until}"`;

            // 使用自定义分隔符保证解析准确
            // 哈希|作者|日期|主题|正文
            cmd += ` --pretty=format:"%h|%an|%cd|%s|%b%n---SENTINX_COMMIT_END---" --date=format:"%Y-%m-%d %H:%M"`;

            cp.exec(cmd, { cwd, maxBuffer: 10 * 1024 * 1024 }, (err, stdout) => {
                if (err) reject(err);
                else resolve(stdout);
            });
        });
    }

    /**
     * 解析原始日志数据
     */
    private static parseLogs(rawLogs: string): ReportEntry[] {
        if (!rawLogs.trim()) return [];

        const commitBlocks = rawLogs.split('---SENTINX_COMMIT_END---');
        const entries: ReportEntry[] = [];

        for (const block of commitBlocks) {
            const trimmed = block.trim();
            if (!trimmed) continue;

            const parts = trimmed.split('|');
            if (parts.length < 4) continue;

            const [hash, author, date, subject] = parts;
            const body = parts.slice(4).join('|'); // 正文可能包含 |

            const isSentinX = body.includes(this.SIGNATURE);

            // 默认值
            let entry: ReportEntry = {
                hash, author, date, subject, body,
                isSentinX,
                description: subject,
                isLarge: body.includes('[LARGE_CHANGE]'),
                isSystem: false
            };

            // 1. 系统操作识别
            const systemPatterns = [/^Merge\s/i, /^Revert\s/i, /^cherry.pick\s/i, /^v?\d+/];
            if (systemPatterns.some(p => p.test(subject))) {
                entry.isSystem = true;
            }

            // 2. SentinX 字段提取 (正则匹配)
            if (isSentinX) {
                // 提取标题中的 [ID][Type]
                // 匹配格式: [REQ-123][Feat] 描述内容
                const titleMatch = subject.match(/^\[(.+?)\]\[(.+?)\]\s+(.+)$/);
                if (titleMatch) {
                    entry.ticketId = titleMatch[1];
                    entry.type = titleMatch[2];
                    entry.description = titleMatch[3];
                }

                // 提取风险标签
                const riskMatch = body.match(/Risk Level: (High|Critical)/);
                if (riskMatch) entry.risk = riskMatch[1];

                // 提取豁免理由
                const bypassMatch = body.match(/🚨 Bypass: 未自测 \(Reason: (.+?)\)/);
                if (bypassMatch) entry.bypass = bypassMatch[1];
            }

            entries.push(entry);
        }

        return entries;
    }

    /**
     * 渲染最终的 Markdown 报表
     */
    private static renderMarkdown(entries: ReportEntry[], range: any): string {
        const total = entries.length;
        const authors = new Set(entries.map(e => e.author));
        const sentinxCount = entries.filter(e => e.isSentinX).length;
        const rogueCount = total - sentinxCount - entries.filter(e => e.isSystem).length;
        const riskEntries = entries.filter(e => e.risk || e.bypass || e.isLarge);

        let md = `# 📅 SentinX 数据透视报表\n\n`;
        md += `> **生成时间**: ${new Date().toLocaleString()}\n`;
        md += `> **统计范围**: ${range.label}\n\n`;

        // 4.1 概览仪表盘
        md += `## 📊 概览仪表盘 (Overview)\n\n`;
        md += `- **总提交数**: ${total} 次\n`;
        md += `- **参与人数**: ${authors.size} 人\n`;
        md += `- **合规度分析**:\n`;
        md += `    - 🟢 合规提交 (SentinX): ${sentinxCount} 次\n`;
        md += `    - 🟡 系统操作 (Merge/Revert): ${entries.filter(e => e.isSystem).length} 次\n`;
        if (rogueCount > 0) {
            md += `    - 🔴 **违规绕过**: ${rogueCount} 次 (疑似未使用插件提交) 🚨\n`;
        } else {
            md += `    - 🔵 违规绕过: 0 次 (100% 规范落地) ✨\n`;
        }
        md += `\n---\n\n`;

        // 4.2 风险审计
        md += `## 🚨 风险审计 (Risk Audit)\n\n`;
        if (riskEntries.length > 0) {
            md += `| 提交人 | 风险类型 | 详情 | 提交哈希 |\n`;
            md += `| :--- | :--- | :--- | :--- |\n`;
            for (const e of riskEntries) {
                let riskType = '';
                if (e.risk) riskType = `**${e.risk} RISK**`;
                else if (e.bypass) riskType = `**豁免自测**`;
                else if (e.isLarge) riskType = `*效能警告 (Large)*`;

                const details = e.bypass ? `原因: ${e.bypass}` : (e.ticketId ? `[${e.ticketId}] ${e.description.substring(0, 15)}...` : e.description.substring(0, 20));
                md += `| ${e.author} | ${riskType} | ${details} | \`${e.hash}\` |\n`;
            }
        } else {
            md += `✨ 暂无高风险提交记录。\n`;
        }
        md += `\n---\n\n`;

        // 5. Excel 原始数据区
        md += `\n---\n\n## 📋 原始数据区 (Copy to Excel)\n\n`;
        md += `> **使用提示**: 请直接复制下方代码块内容，在 Excel 中点击“粘贴”即可自动分列。\n\n`;
        md += `\`\`\`text\n`;
        md += `提交哈希\t提交人\t时间\t单号\t类型\t描述\t风险标签\t豁免理由\t合规状态\n`;
        for (const e of entries) {
            const status = e.isSentinX ? '✅合规' : (e.isSystem ? '🔀系统' : '⛔违规');
            const row = [
                e.hash,
                e.author,
                e.date,
                e.ticketId || '-',
                e.type || '-',
                e.description.replace(/\n/g, ' '),
                e.risk || '-',
                e.bypass || '-',
                status
            ];
            md += row.join('\t') + '\n';
        }
        md += `\`\`\`\n`;

        return md;
    }
}
