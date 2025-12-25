# SentinX (智效卫士)

专为银行柜面系统 (ATLR) 和线下渠道系统 (AOCS) 定制的 VS Code 规范化 Git 提交工具。

## 核心特性

| 特性 | 说明 |
|------|------|
| **零配置启动** | 安装即用，内置完整默认配置 |
| **4 步向导** | 单号 → 类型 → 描述 → 自测口供 |
| **品牌植入** | 每条 Commit Message 强制追加 `Maintainer: ATLR&AOCS技术团队` |
| **风控拦截** | 敏感文件检测 + 大变更预警 |
| **Git Hook 守护** | 拦截非规范的命令行提交 |

## 项目结构

```
atlr&aocs-SentinX/
├── .vscode/
│   └── launch.json           # 调试配置
├── src/
│   ├── extension.ts          # 扩展入口，注册命令和 Git Hook 部署
│   ├── CommitWizard.ts       # 4 步向导核心类
│   ├── MessageAssembler.ts   # 消息组装器（敏感文件/大变更检测）
│   ├── GitHookManager.ts     # Git Hook 管理器（自动部署 commit-msg 钩子）
│   ├── ConfigLoader.ts       # 配置加载器（读取 .sentinx.jsonc）
│   ├── CacheManager.ts       # LRU 缓存管理（存储最近 5 个单号）
│   └── types.ts              # TypeScript 类型定义
├── out/                      # 编译输出目录
├── specs/
│   └── 01_sentinx_v1.md      # 需求规范文档
├── package.json              # 扩展清单 + 内置默认配置
├── tsconfig.json             # TypeScript 编译配置
├── sentinx-1.0.0.vsix        # 离线安装包
└── PROJECT_SPEC.md           # 项目说明文档（本文件）
```

## 快速开始

### 1. 安装插件

```bash
# 在 VS Code 中安装 .vsix 文件
code --install-extension sentinx-1.0.0.vsix
```

### 2. 使用规范提交

1. 打开 Git 项目
2. 在左侧 **源代码管理面板** 中点击 **"✨ 规范提交"** 按钮
3. 按照 4 步向导完成提交：单号 → 类型 → 描述 → 自测口供

### 3. 自定义配置（可选）

1. 打开命令面板：`Cmd + Shift + P` (macOS) 或 `Ctrl + Shift + P` (Windows)
2. 输入并执行：`SentinX: 生成配置文件`
3. 在生成的 `.sentinx.jsonc` 中修改配置

## 命令列表

| 命令 | 说明 |
|------|------|
| `sentinX.commit` | ✨ 规范提交 - 启动 4 步向导 |
| `sentinX.generateConfig` | 生成配置文件 - 创建 `.sentinx.jsonc` 模板 |

## 配置说明

用户可在项目根目录创建 `.sentinx.jsonc` 进行自定义配置（支持 JSONC 注释）。

| 配置项 | 说明 | 可覆盖 |
|--------|------|--------|
| `messageTemplate` | 提交信息模板 | ✅ |
| `lengthLimit` | 字数限制（支持汉字加权） | ✅ |
| `types` | 变更类型列表 | ✅ |
| `checklist` | 自测口供清单 | ✅ |
| `bypassReasons` | 豁免理由列表 | ✅ |
| `sensitiveFiles` | 敏感文件规则 | ✅ |
| `effortCheck` | 效能卡点配置 | ✅ |
| `branding` | 品牌配置 | ❌ 锁定 |

## 开发

```bash
# 安装依赖
npm install

# 编译
npm run compile

# 调试 (按 F5)

# 打包
npm run package
```

## 规范文档

详见 [specs/01_sentinx_v1.md](specs/01_sentinx_v1.md)
