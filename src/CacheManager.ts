/**
 * CacheManager - LRU 缓存管理器
 * 
 * 职责:
 * 1. 使用 VS Code 的 globalState 存储最近使用的单号
 * 2. 实现 LRU (Least Recently Used) 缓存策略
 * 3. 限制缓存容量为 5 个单号
 */

import * as vscode from 'vscode';

// ============================================================
// 缓存管理器类
// ============================================================

export class CacheManager {
    // 缓存键名 - 存储在 globalState 中的 key
    private static readonly CACHE_KEY = 'sentinx.recentIds';

    // 最大缓存数量
    private static readonly MAX_SIZE = 5;

    // VS Code 扩展上下文（用于访问 globalState）
    private context: vscode.ExtensionContext;

    /**
     * 构造函数
     * @param context - VS Code 扩展上下文
     */
    constructor(context: vscode.ExtensionContext) {
        this.context = context;
    }

    /**
     * 获取所有缓存的单号列表
     * 返回按最近使用时间排序的列表（最新的在前）
     * 
     * @returns 单号列表
     */
    public getAll(): string[] {
        // 从 globalState 读取缓存
        const cached = this.context.globalState.get<string[]>(CacheManager.CACHE_KEY);
        return cached || [];
    }

    /**
     * 添加新单号到缓存
     * 如果已存在则移动到最前面（LRU 策略）
     * 如果超过最大容量则移除最老的条目
     * 
     * @param id - 要添加的单号
     */
    public async add(id: string): Promise<void> {
        // 获取当前缓存
        let cached = this.getAll();

        // 如果已存在，先移除（稍后会添加到最前面）
        cached = cached.filter(item => item !== id);

        // 添加到最前面
        cached.unshift(id);

        // 限制容量
        if (cached.length > CacheManager.MAX_SIZE) {
            cached = cached.slice(0, CacheManager.MAX_SIZE);
        }

        // 保存回 globalState
        await this.context.globalState.update(CacheManager.CACHE_KEY, cached);
    }

    /**
     * 清除所有缓存
     * 用于调试或重置场景
     */
    public async clear(): Promise<void> {
        await this.context.globalState.update(CacheManager.CACHE_KEY, []);
    }

    /**
     * 获取缓存中的单号数量
     */
    public size(): number {
        return this.getAll().length;
    }
}
