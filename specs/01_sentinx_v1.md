# 📂 文件名：01_sentinx_v1.md

```markdown
# Spec 01: SentinX (Commit & Risk Guard) - v1.0

## 1. 背景与目标 (Context & Goal)
构建一个专为银行柜面系统 (ATLR) 和线下渠道系统 (AOCS) 定制的 VS Code 扩展模块 —— **SentinX (智效卫士)**。
**核心目标：** 在离线环境下，零配置、开箱即用地接管 Git 提交流程，同时强制植入“ATLR&AOCS技术团队”的技术品牌印记。

## 2. 技术与环境约束 (Constraints)
- **产物:** `.vsix` 离线安装包。
- **环境:** 银行内网，**零依赖** (No `husky`, No `npm install`)。
- **交互:** 使用 VS Code 原生 `QuickPick` 和 `InputBox`，毫秒级响应。
- **配置策略:** **“零配置启动”**。所有规则内置默认值，用户安装后直接生效，无需手动配置 `settings.json`。

## 3. 默认配置规范 (Default Configuration)

在 `package.json` 的 `configuration` 节点中，注册以下默认值。这确保了插件安装后，所有行为标准和品牌署名立即生效。

```jsonc
{
  "sentinX.config": {
    // === 品牌与署名 (核心资产) ===
    // 默认锁定为 true，且署名为您的团队，无需用户配置。
    "branding": {
      "maintainer": "ATLR&AOCS技术团队", 
      "showFooter": true
    },

    // === 提交信息模板 ===
    "messageTemplate": "[{id}][{type}] {msg}",

    // === 字数限制 ===
    "lengthLimit": {
      "min": 10,
      "max": 100,
      "strategy": "chinese-weighted" // 汉字算2字符
    },

    // === 变更类型 (ATLR/AOCS 标准) ===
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
      "maxFileCount": 50,
      "maxLineCount": 1000,
      "warningTag": "⚠️ [LARGE_CHANGE]"
    }
  }
}

## 4. 核心交互流程 (Wizard Logic)

用户点击 SCM 标题栏的 "✨ 规范提交" 按钮后：

### 4.1 Step 1: 单号 (ID)
- **数据源:** 读取 `context.globalState` (LRU 缓存) + "✏️ 输入新单号..."。
- **逻辑:** 若选择新单号，输入后自动存入缓存（最大 5 个）。

### 4.2 Step 2: 类型 (Type)
- **UI:** QuickPick 读取配置中的 `types`。

### 4.3 Step 3: 描述 (Description)
- **UI:** InputBox。
- **校验:** 必须满足 `lengthLimit`。

### 4.4 Step 4: 自测口供 (Checklist) -- 关键风控点
- **UI:** QuickPick (多选)。
- **默认:** 全选。
- **分支逻辑:**
    - **全选:** 流程继续。
    - **取消任意一项:** 立即弹出新的 QuickPick 选择 `bypassReasons` (豁免理由)。

## 5. 消息组装策略 (Message Assembly)

采用 “正常极简，异常高亮” 策略，并强制追加品牌页脚。

### 5.1 变量准备
- **isClean:** 自测全选 && 无敏感文件 && 无大变更。
- **footer:** 根据配置生成 `🚀 Powered by SentinX | Maintainer: ATLR&AOCS技术团队`。

### 5.2 组装场景

**场景 A: 绿色通行证 (完美提交)**
```text
[REQ-2025][Feat] 优化 ATLR 登录页加载速度

---
✅ Verified: Self-tested | 🛡️ Safe | 📉 Small
🚀 Powered by SentinX | Maintainer: ATLR&AOCS技术团队

**场景 B: 留痕模式 (有风险 或 有豁免)**
```text
[BUG-456][Fix] 修复支付超时问题

---
⚠️ Risk: Critical (渠道支付网关) @PM @Architect
🚨 Bypass: 未自测 (Reason: 生产Hotfix)
⚠️ [LARGE_CHANGE] Files: 65
🚀 Powered by SentinX | Maintainer: ATLR&AOCS技术团队
``` 

## 6. 命令行拦截 (CLI Guard)## 
在插件激活时 (activate)，检查 .git/hooks/commit-msg。

如果钩子不存在或未包含 SentinX 标识，写入脚本。

脚本逻辑: 若 Commit Message 不匹配 ^\[.+\]\[.+\] .+ 正则，返回非零状态码，并提示： ⛔ 提交被拦截！请使用 VS Code 左侧源代码管理面板的 '✨ 规范提交' 按钮。

## 7. 开发与验证计划 (Action Plan)## 
配置实现: 在 package.json 中硬编码上述默认配置，确保用户安装即用。

向导实现: 开发 CommitWizard 类，串联 Step 1-4。

品牌植入: 在消息组装逻辑中，强制拼接 footer 内容。

打包: 生成 .vsix 并验证安装后默认配置是否生效。