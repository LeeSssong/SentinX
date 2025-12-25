/**
 * SentinX Extension 入口文件
 * 
 * 职责:
 * 1. 注册 sentinX.commit 命令
 * 2. 激活时部署 Git Hook
 * 3. 协调 CommitWizard 和 MessageAssembler 完成提交流程
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { CommitWizard } from './CommitWizard';
import { MessageAssembler } from './MessageAssembler';
import { GitHookManager } from './GitHookManager';
import { ConfigLoader } from './ConfigLoader';
import { OwnershipGuard } from './OwnershipGuard';

// ============================================================
// 扩展激活入口
// ============================================================

/**
 * 扩展激活时调用
 * @param context - VS Code 扩展上下文
 */
export async function activate(context: vscode.ExtensionContext): Promise<void> {
  console.log('SentinX (智效卫士) 已激活');

  // 0. 预热配置缓存（后台异步，不阻塞激活）
  setImmediate(() => ConfigLoader.getConfig());

  // 1. 部署 Git Hook (强制刷新，确保升级到 v2.0)
  await GitHookManager.deploy(true);

  // 2. 注册"规范提交"命令
  const commitCommand = vscode.commands.registerCommand('sentinX.commit', async () => {
    await executeCommit(context);
  });

  // 3. 注册"生成配置文件"命令
  const generateConfigCommand = vscode.commands.registerCommand('sentinX.generateConfig', async () => {
    await generateConfigFile();
  });

  // 4. 注册"部署 Git Hook"命令 (手动修复用)
  const deployHookCommand = vscode.commands.registerCommand('sentinX.deployHook', async () => {
    await GitHookManager.deploy(true); // 强制部署
  });

  context.subscriptions.push(commitCommand, generateConfigCommand, deployHookCommand);

  // 4. 监听配置文件变更，清除缓存
  const watcher = vscode.workspace.createFileSystemWatcher('**/.sentinx.jsonc');
  watcher.onDidChange(async () => {
    ConfigLoader.clearCache();
    await GitHookManager.deploy(true); // 强制刷新
  });
  watcher.onDidCreate(async () => {
    ConfigLoader.clearCache();
    await GitHookManager.deploy(true); // 强制刷新
  });
  watcher.onDidDelete(async () => {
    ConfigLoader.clearCache();
    await GitHookManager.deploy(true); // 强制刷新
  });
  context.subscriptions.push(watcher);
}

// ============================================================
// 核心提交逻辑
// ============================================================

/**
 * 执行规范提交流程
 * 1. 启动向导收集用户输入
 * 2. 组装 Commit Message
 * 3. 写入 SCM 输入框或直接执行提交
 */
async function executeCommit(context: vscode.ExtensionContext): Promise<void> {
  console.log('[SentinX Debug] 🚀 executeCommit command triggered!'); // 确认命令被调用
  // 检查是否有 Git 仓库
  const gitExtension = vscode.extensions.getExtension('vscode.git');
  if (!gitExtension) {
    vscode.window.showErrorMessage('SentinX: 未检测到 Git 扩展，请确保已安装');
    return;
  }

  const git = gitExtension.exports.getAPI(1);
  const repo = git.repositories[0];
  if (!repo) {
    vscode.window.showErrorMessage('SentinX: 未检测到 Git 仓库，请先打开一个 Git 项目');
    return;
  }

  // 检查是否有暂存的文件
  if (repo.state.indexChanges.length === 0) {
    vscode.window.showWarningMessage('SentinX: 暂存区为空，请先使用 git add 添加文件');
    return;
  }

  // 检查文件所有权（在启动向导之前）
  const changedFiles = repo.state.indexChanges.map((change: { uri: vscode.Uri }) =>
    vscode.workspace.asRelativePath(change.uri)
  );

  const ownershipError = await OwnershipGuard.validate(changedFiles);
  if (ownershipError) {
    // 所有权检查失败，阻止提交
    vscode.window.showErrorMessage(ownershipError);
    return;
  }

  // 启动向导
  const wizard = new CommitWizard(context);
  const wizardData = await wizard.run();

  if (!wizardData) {
    // 用户取消了向导
    return;
  }

  // 组装消息
  const assembler = new MessageAssembler();
  const commitMessage = await assembler.assemble(wizardData);

  // 将消息写入 SCM 输入框
  repo.inputBox.value = commitMessage;

  // 显示预览并询问是否立即提交
  const action = await vscode.window.showInformationMessage(
    'SentinX: 提交信息已生成，是否立即提交？',
    { modal: false },
    '✅ 立即提交',
    '📝 仅填写（手动提交）'
  );

  if (action === '✅ 立即提交') {
    try {
      // 执行提交
      await repo.commit(commitMessage);
      vscode.window.showInformationMessage('SentinX: 提交成功！');
    } catch (error) {
      vscode.window.showErrorMessage(`SentinX: 提交失败 - ${error}`);
    }
  }
}

// ============================================================
// 生成配置文件
// ============================================================

/**
 * 生成 .sentinx.jsonc 配置文件模板
 * 用户可通过命令面板执行此命令
 */
async function generateConfigFile(): Promise<void> {
  // 获取工作区根目录
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders || workspaceFolders.length === 0) {
    vscode.window.showErrorMessage('SentinX: 请先打开一个工作区');
    return;
  }

  const workspaceRoot = workspaceFolders[0].uri.fsPath;
  const configPath = path.join(workspaceRoot, '.sentinx.jsonc');

  // 检查文件是否已存在
  if (fs.existsSync(configPath)) {
    const overwrite = await vscode.window.showWarningMessage(
      'SentinX: .sentinx.jsonc 已存在，是否覆盖？',
      '覆盖',
      '取消'
    );
    if (overwrite !== '覆盖') {
      return;
    }
  }

  // 配置文件模板内容
  const configTemplate = `{
  // === Git Hook 策略 ===
  "gitHook": {
    "blockManualCommits": false  // 设为 true 开启强力拦截 (仅允许通过插件按钮提交)
  },

  // === 品牌与署名 (核心资产，不可覆盖) =========================================================
  // SentinX 用户配置文件
  // 此文件会覆盖插件的默认配置（品牌配置除外）
  // ============================================================

  // === 提交信息模板 ===
  // 可用变量: {id} 单号, {type} 类型, {msg} 描述
  "messageTemplate": "[{id}][{type}] {msg}",

  // === 字数限制 ===
  "lengthLimit": {
    "min": 10,                    // 最小字符数
    "max": 100,                   // 最大字符数
    "strategy": "chinese-weighted" // 计算策略: 汉字算2字符
  },

  // === 变更类型 (可自定义) ===
  "types": [
    { "label": "Feat", "description": "✨ 新功能 (ATLR/AOCS 业务需求)" },
    { "label": "Fix",  "description": "🐛 修缺陷 (生产/测试 BUG)" },
    { "label": "Docs", "description": "📚 改文档 (不涉及代码)" },
    { "label": "Refactor", "description": "♻️ 重构 (不改变业务逻辑)" }
  ],

  // === 自测口供清单 (默认全选) ===
  // 用户若取消任意一项，必须强制填写豁免理由
  "checklist": [
    "✅ [ATLR] 柜面端模拟器运行通过",
    "✅ [AOCS] 线下渠道联调环境验证通过",
    "✅ 已清理所有 console.log 及生产敏感调试代码",
    "✅ 核心逻辑已按照规范添加注释"
  ],

  // === 豁免理由 (紧急通道) ===
  "bypassReasons": [
    "🔥 生产环境紧急修复 (Hotfix)",
    "🛠️ 仅用于测试环境调试",
    "👑 项目经理/架构师特批"
  ],

  // === 敏感文件雷达 (内置风控规则) ===
  "sensitiveFiles": [
    {
      "category": "柜面核心鉴权 (ATLR)", 
      "glob": "src/views/auth/**", 
      "riskLevel": "High", 
      "mentions": ["@GroupLeader"] 
    },
    {
      "category": "渠道支付网关 (AOCS)", 
      "glob": "src/api/payment/**", 
      "riskLevel": "Critical", 
      "mentions": ["@PM", "@Architect"]
    }
  ],

  // === 效能卡点 (静默预警) ===
  "effortCheck": {
    "maxFileCount": 50,             // 文件数阈值
    "maxLineCount": 1000,           // 行数阈值
    "warningTag": "⚠️ [LARGE_CHANGE]" // 警告标签
  },

  // === 文件所有权管控 (可选) ===
  "ownership": {
    "enableLock": false,            // 开关：是否启用文件锁定
    "rules": [
      {
        "name": "核心架构文件",
        "glob": "src/core/**/*",
        "owners": ["tech-lead", "architect"],
        "message": "⛔️ 核心架构代码仅限架构组修改"
      }
    ]
  }
}
`;

  try {
    // 写入配置文件
    fs.writeFileSync(configPath, configTemplate, 'utf-8');

    // 打开文件供用户编辑
    const doc = await vscode.workspace.openTextDocument(configPath);
    await vscode.window.showTextDocument(doc);

    vscode.window.showInformationMessage('SentinX: 配置文件已生成，请根据需要修改');
  } catch (error) {
    vscode.window.showErrorMessage(`SentinX: 配置文件生成失败 - ${error}`);
  }
}

// ============================================================
// 扩展停用入口
// ============================================================

/**
 * 扩展停用时调用
 */
export function deactivate(): void {
  console.log('SentinX (智效卫士) 已停用');
}
