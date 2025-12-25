/**
 * CommitWizard - 4 步提交向导
 * 
 * 职责:
 * 1. Step 1: 单号选择 (ID) - LRU 缓存 + 新单号输入
 * 2. Step 2: 类型选择 (Type) - QuickPick 读取配置
 * 3. Step 3: 描述输入 (Description) - InputBox + 字数校验
 * 4. Step 4: 自测口供 (Checklist) - 多选 + 豁免理由分支
 */

import * as vscode from 'vscode';
import { ConfigLoader } from './ConfigLoader';
import { CacheManager } from './CacheManager';
import { WizardData, SentinXConfig } from './types';

// ============================================================
// 向导类
// ============================================================

export class CommitWizard {
    // 缓存管理器实例
    private cacheManager: CacheManager;

    // 当前配置
    private config: SentinXConfig;

    /**
     * 构造函数
     * @param context - VS Code 扩展上下文
     */
    constructor(context: vscode.ExtensionContext) {
        this.cacheManager = new CacheManager(context);
        this.config = ConfigLoader.getConfig();
    }

    /**
     * 启动向导流程
     * 按顺序执行 4 个步骤，任一步骤取消则终止流程
     * 
     * @returns 向导收集的数据，若用户取消则返回 undefined
     */
    public async run(): Promise<WizardData | undefined> {
        // 刷新配置（用户可能修改了 .sentinx.jsonc）
        this.config = ConfigLoader.getConfig(true);

        // Step 1: 选择或输入单号
        const id = await this.stepSelectId();
        if (!id) {
            return undefined; // 用户取消
        }

        // Step 2: 选择变更类型
        const type = await this.stepSelectType();
        if (!type) {
            return undefined;
        }

        // Step 3: 输入描述
        const description = await this.stepInputDescription();
        if (!description) {
            return undefined;
        }

        // Step 4: 自测口供
        const checklistResult = await this.stepChecklist();
        if (!checklistResult) {
            return undefined;
        }

        // 组装返回数据
        return {
            id,
            type,
            description,
            checklist: checklistResult.checklist,
            bypassReason: checklistResult.bypassReason
        };
    }

    // ============================================================
    // Step 1: 单号选择
    // ============================================================

    /**
     * Step 1: 选择或输入单号
     * 显示最近使用的单号列表 + "输入新单号"选项
     */
    private async stepSelectId(): Promise<string | undefined> {
        // 获取缓存的单号列表
        const recentIds = this.cacheManager.getAll();

        // 构建 QuickPick 选项
        const items: vscode.QuickPickItem[] = [
            // 新单号输入选项
            {
                label: '✏️ 输入新单号...',
                description: '手动输入一个新的单号',
                alwaysShow: true
            },
            // 分隔线
            ...(recentIds.length > 0 ? [{ label: '', kind: vscode.QuickPickItemKind.Separator }] : []),
            // 最近使用的单号
            ...recentIds.map(id => ({
                label: id,
                description: '最近使用'
            }))
        ];

        // 显示 QuickPick
        const selected = await vscode.window.showQuickPick(items, {
            title: 'SentinX - Step 1/4: 选择单号',
            placeHolder: '选择最近使用的单号，或输入新单号'
        });

        if (!selected) {
            return undefined; // 用户取消
        }

        // 如果选择"输入新单号"
        if (selected.label === '✏️ 输入新单号...') {
            const newId = await vscode.window.showInputBox({
                title: 'SentinX - Step 1/4: 输入新单号',
                prompt: '请输入单号（如 REQ-2025, BUG-456）',
                placeHolder: 'REQ-XXXX 或 BUG-XXXX',
                validateInput: (value) => {
                    if (!value || value.trim().length === 0) {
                        return '单号不能为空';
                    }
                    return undefined;
                }
            });

            if (!newId) {
                return undefined;
            }

            // 将新单号添加到缓存
            await this.cacheManager.add(newId.trim());
            return newId.trim();
        }

        // 选择了已有单号
        return selected.label;
    }

    // ============================================================
    // Step 2: 类型选择
    // ============================================================

    /**
     * Step 2: 选择变更类型
     * 从配置中读取类型列表
     */
    private async stepSelectType(): Promise<string | undefined> {
        // 从配置读取类型列表
        const items: vscode.QuickPickItem[] = this.config.types.map(t => ({
            label: t.label,
            description: t.description
        }));

        const selected = await vscode.window.showQuickPick(items, {
            title: 'SentinX - Step 2/4: 选择变更类型',
            placeHolder: '选择本次提交的变更类型'
        });

        return selected?.label;
    }

    // ============================================================
    // Step 3: 描述输入
    // ============================================================

    /**
     * Step 3: 输入描述
     * 包含字数校验逻辑（支持汉字加权）
     */
    private async stepInputDescription(): Promise<string | undefined> {
        const { min, max, strategy } = this.config.lengthLimit;

        const description = await vscode.window.showInputBox({
            title: 'SentinX - Step 3/4: 输入描述',
            prompt: `请输入提交描述 (${min}-${max} 字符，汉字算2字符)`,
            placeHolder: '简要描述本次变更的内容',
            validateInput: (value) => {
                if (!value) {
                    return '描述不能为空';
                }

                // 计算字符长度
                const length = this.calculateLength(value, strategy);

                if (length < min) {
                    return `描述太短，当前 ${length} 字符，最少需要 ${min} 字符`;
                }
                if (length > max) {
                    return `描述太长，当前 ${length} 字符，最多允许 ${max} 字符`;
                }

                return undefined;
            }
        });

        return description?.trim();
    }

    /**
     * 计算字符串长度
     * 支持汉字加权策略（每个汉字算2字符）
     */
    private calculateLength(text: string, strategy: 'chinese-weighted' | 'simple'): number {
        if (strategy === 'simple') {
            return text.length;
        }

        // 汉字加权策略
        let length = 0;
        for (const char of text) {
            // 使用 Unicode 范围判断是否为汉字
            // CJK Unified Ideographs: U+4E00 - U+9FFF
            if (char >= '\u4e00' && char <= '\u9fff') {
                length += 2;
            } else {
                length += 1;
            }
        }
        return length;
    }

    // ============================================================
    // Step 4: 自测口供
    // ============================================================

    /**
     * Step 4: 自测口供清单
     * 默认全选，若取消任意一项则触发豁免理由选择
     */
    private async stepChecklist(): Promise<{ checklist: string[]; bypassReason?: string } | undefined> {
        // 构建多选 QuickPick 选项（默认全选）
        const items: vscode.QuickPickItem[] = this.config.checklist.map(item => ({
            label: item,
            picked: true // 默认选中
        }));

        const selectedItems = await vscode.window.showQuickPick(items, {
            title: 'SentinX - Step 4/4: 自测口供',
            placeHolder: '请确认已完成以下自测项（默认全选）',
            canPickMany: true
        });

        if (!selectedItems) {
            return undefined; // 用户取消
        }

        const selectedLabels = selectedItems.map(item => item.label);
        const allSelected = selectedLabels.length === this.config.checklist.length;

        // 如果全选，直接返回
        if (allSelected) {
            return { checklist: selectedLabels };
        }

        // 如果有未选项，触发豁免理由选择
        const bypassReason = await this.stepBypassReason();
        if (!bypassReason) {
            return undefined; // 用户取消
        }

        return {
            checklist: selectedLabels,
            bypassReason
        };
    }

    /**
     * 豁免理由选择（当用户取消任意自测项时触发）
     */
    private async stepBypassReason(): Promise<string | undefined> {
        const items: vscode.QuickPickItem[] = this.config.bypassReasons.map(reason => ({
            label: reason
        }));

        const selected = await vscode.window.showQuickPick(items, {
            title: 'SentinX - 豁免理由',
            placeHolder: '⚠️ 您未完成所有自测项，请选择豁免理由'
        });

        return selected?.label;
    }
}
