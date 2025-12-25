# SentinX (智效卫士)

专为银行柜面系统 (ATLR) 和线下渠道系统 (AOCS) 定制的 VS Code 规范化 Git 提交与代码治理工具。

## 核心特性

| 特性 | 说明 | 状态 |
|------|------|------|
| **零配置启动** | 安装即用，内置完整默认配置 | ✅ |
| **4 步向导** | 单号 → 类型 → 描述 → 自测口供 | ✅ |
| **品牌植入** | 每条 Commit Message 强制追加 `Maintainer: ATLR&AOCS技术团队` | ✅ |
| **风控拦截** | 敏感文件检测 + 大变更预警 | ✅ |
| **独立所有权校验** | **v2.0 新增**：基于 Node.js 的文件所有权独立校验（无需打开 VS Code 即可拦截） | ✅ |
| **Git Hook v2.0** | **性能优化版**：漏斗式扫描架构，毫秒级响应，适应银行大型 Monorepo | ✅ |
| **系统操作豁免** | **v1.2.0 新增**：智能识别 Merge/Revert/Release 等系统操作，自动放行 | ✅ |

## 项目结构 (v1.1.0)

```
atlr&aocs-SentinX/
├── .vscode/
│   ├── launch.json           # 调试配置
│   └── tasks.json            # 常用构建任务
├── src/
│   ├── extension.ts          # 插件入口（强制刷新 Hook，配置预热）
│   ├── CommitWizard.ts       # 4 步向导核心类（配置缓存优化）
│   ├── MessageAssembler.ts   # 消息组装器（含敏感文件检测预编译逻辑）
│   ├── GitHookManager.ts     # Git Hook 管理器（生成漏斗式扫描脚本）
│   ├── OwnershipGuard.ts     # 文件所有权卫士（并行执行 git config）
│   ├── ConfigLoader.ts       # 配置加载器（支持缓存预热，移除冗余重载）
│   ├── CacheManager.ts       # LRU 缓存管理
│   └── types.ts              # 类型定义
├── out/                      # 编译输出目录
├── specs/
│   └── 01_sentinx_v1.md      # 初始需求规范
├── package.json              # 扩展清单 + 内置默认配置
├── tsconfig.json             # TypeScript 编译配置
├── .sentinx.jsonc            # 全局配置文件示例
├── sentinx-1.0.0.vsix        # 离线安装包 (v1.1.0 Performance Edition)
├── PROJECT_SPEC.md           # 项目说明文档（本文件）
├── RELEASE_NOTES.md          # 版本更新日志
├── walkthrough.md            # 验证与性能报告
└── performance_optimization_plan.md # 性能优化设计方案
```

## Git Hook v2.0 架构

SentinX 采用了 **Shell 引导 + Node.js 核心** 的混合架构，确保拦截逻辑的复杂性与独立性。

- **Shell 引导脚本**: `.git/hooks/commit-msg` (简单引导，检查 Node.js 环境)
- **核心验证脚本**: `.git/hooks/sentinx-verify.js` (由插件动态生成，内置所有权规则)
- **校验逻辑**:
    1. **层级 1**: `sentinx-verify.js` 执行漏斗式扫描，匹配文件名规则。
    2. **层级 2**: 若文件受保护，检查当前 `git user.name/email` 是否在拥有者列表中。
    3. **层级 3**: 检查 Commit Message 格式或是否包含 SentinX 隐形签名。

## 性能表现

| 场景 (10K+ 文件仓库) | 优化前 | 优化后 | 提升幅度 |
|----------------------|--------|--------|----------|
| **Git Hook 扫描 (无匹配)** | ~2.5s | **~50ms** | 98% 🚀 |
| **Git Hook 扫描 (少量匹配)** | ~1.8s | **~300ms** | 83% 🚀 |
| **插件激活** | ~500ms | **~350ms** | 30% 🚀 |
| **Wizard 启动** | ~300ms | **~80ms** | 73% 🚀 |
| **配置加载** | ~80ms | **~2ms** | 97% 🚀 |

## 快速开始

### 1. 安装插件
```bash
# 在 VS Code 中安装 .vsix 文件
code --install-extension sentinx-1.0.0.vsix
```

### 2. 使用规范提交
1. 打开 Git 项目
2. 点击 SCM 标题栏的 **"✨ 规范提交"** 按钮
3. 完成向导：单号 → 类型 → 描述 → 自测

### 3. 自定义防护规则
1. 执行命令 `SentinX: 生成配置文件`
2. 在 `.sentinx.jsonc` 中配置：
    - `ownership.enableLock: true` (开启所有权锁)
    - `ownership.rules` (定义文件 Path 和 Owners)
    - `gitHook.blockManualCommits: true` (开启强力拦截模式)

## 命令列表

| 命令 | 说明 |
|------|------|
| `sentinX.commit` | ✨ 规范提交 - 启动 4 步向导 |
| `sentinX.generateConfig` | 生成配置文件 - 创建 `.sentinx.jsonc` 模板 |
| `sentinX.deployHook` | **手动部署 Git Hook** - 强制刷新校验脚本 (v2.0) |

## 开发指南

```bash
# 1. 安装依赖
npm install

# 2. 编译源码
npm run compile

# 3. 生成安装包
npm run package
```

## 维护团队
Designed & Maintained by **ATLR&AOCS 技术团队**

## 2025-12-26需求文档
### 需求背景
#### 1. 分支合并 (Merge Commits) - *最常见*
* **场景**：当外包把 `feature` 分支合并回 `develop` 分支时（执行 `git merge`），Git 会自动生成一条 Commit Message。
* **默认格式**：`Merge branch 'feature/login' into develop`
* **冲突点**：这句话**完全不符合** SentinX 的 `[ID][Type] Msg` 格式。
* **后果**：如果不豁免，`commit-msg` 钩子会直接拦截，导致合并失败，外包无法交代码。
* **解决方案**：在 Hook 脚本里加个判断 —— **“如果 Message 以 'Merge ' 开头，直接放行”。**

#### 2. 代码回滚 (Revert Commits)
* **场景**：上线出问题了，需要紧急回退某个版本（执行 `git revert <hash>`）。
* **默认格式**：`Revert "Fix: login error"`
* **冲突点**：同样不符合 `[ID][Type]` 格式。
* **后果**：救火分秒必争，如果这时候 SentinX 弹窗让填单号，会被运维骂死。
* **解决方案**：豁免以 `Revert ` 开头的提交。

#### 3. 版本发布与标签 (Release/Tagging)
* **场景**：使用 `maven-release-plugin` 或前端 `npm version` 自动发版时。
* **默认格式**：`[maven-release-plugin] prepare release 1.0.0` 或 `v1.0.0`
* **冲突点**：这是机器生成的，没人去填单号。
* **解决方案**：豁免特定工具生成的关键词。

#### 4. 解决冲突后的提交 (Conflict Resolution)
* **场景**：拉取代码发生冲突，手动解决后提交。
* **隐患**：有时 Git 会复用之前的 Message，或者生成特殊的冲突解决说明。

### 解决方案
> **关于 Git Hook 拦截脚本的特例处理：**
> 在编写 `.git/hooks/commit-msg` 脚本时，请务必添加**“白名单正则 (Allowlist Regex)”**。
> 
> 如果 Commit Message 匹配以下任意一种情况，**直接返回 0 (放行)**，不进行格式校验：
> 1.  `^Merge.+` (合并提交)
> 2.  `^Revert.+` (回滚提交)
> 3.  `^v[0-9]+\.[0-9]+\.[0-9]+.*` (版本号提交)
> 
> **注意**：对于这些被放行的提交，在生成“日报”时，应将其状态标记为 **“🔀 系统操作”**，而不是“违规”。

## 2025-12-26 TODO
### 1. 功能定义
提供一个**“数据透视”**工具，支持按精确时间段拉取 Git Log，并生成**可直接粘贴到 Excel** 的结构化数据报表。

### 2. 核心逻辑优化

#### 2.1 精确时间段读取 (Time Range Fetching)
不再拉取全部 Log 再过滤，而是利用 Git 原生参数减少 I/O 开销。

**交互设计**：
用户执行命令时，弹出 QuickPick 选择预设或自定义：
- 📅 **今日 (Today)**: `--since="00:00"`
- 🌅 **昨天 (Yesterday)**: `--since="yesterday 00:00" --until="yesterday 23:59"`
- ⏱️ **自定义 (Custom)**: 弹出两个 InputBox 分别输入 `Start Time` (如 `2025-12-25 09:00`) 和 `End Time`

**底层命令**：
```bash
git log --since="{start}" --until="{end}" --pretty=format:"%h|%an|%cd|%s|%b" --date=format:"%Y-%m-%d %H:%M"
```

#### 2.2 Excel 友好型输出 (Excel-Ready Output)
为了支持“完美复制到 Excel”，我们在 Markdown 预览页面的最底部，增加一个 **“📋 原始数据区 (Raw Data)”**。这里使用 **制表符分隔 (TSV)** 格式，这是 Excel 识别度最高的格式（比 CSV 更稳，不会被逗号干扰）。

### 3. 报告结构设计 (Markdown Output)

#### 3.1 📊 概览与审计 (Audit Dashboard)
*(保持原有的可视化统计，用于快速浏览)*

#### 3.2 📋 原始数据区 (Copy to Excel) - NEW
请直接复制下方代码块内容，在 Excel 中点击“粘贴”即可自动分列。

```text
提交哈希	提交人	时间	单号	类型	描述	风险标签	豁免理由	是否合规
a1b2c3d	外包A	2025-12-26 09:15	REQ-2025	Feat	优化登录逻辑	-	-	✅合规
e4f5g6h	外包B	2025-12-26 10:30	BUG-996	Fix	修复白屏	Risk:High	-	⚠️风险
x9y8z7w	外包C	2025-12-26 11:00	-	-	Merge branch...	-	-	🔀合并
r2d2c3p	外包A	2025-12-26 14:20	REQ-2025	Refactor	重构支付模块	Risk:Critical	生产Hotfix	🚨豁免
```
