# 🔧 SentinX 重新安装与升级指南

为了确保您能享受到 v1.2.0 版本的系统操作豁免特性，以及 v1.1.0 的性能提升与 Git Hook 2.0 的安全特性，请按照以下步骤进行彻底升级。

## 步骤 1: 完整卸载旧版本

1. 打开 VS Code 扩展面板 (`Cmd+Shift+X`)
2. 搜索 `SentinX`
3. 点击齿轮图标 → **卸载 (Uninstall)**
4. **关键步骤**: 点击 **"重新加载 (Reload Required)"** 按钮，或者完全重启 VS Code。这步操作是必须的，否则旧的某些服务可能驻留在内存中。

## 步骤 2: 清理残留 (可选但推荐)

如果您之前遇到过 Hook 不更新的问题，建议手动清理一次：
```bash
# 进入您的项目根目录
cd /path/to/your/project

# 删除旧钩子 (安装新版时会自动重建)
rm .git/hooks/commit-msg
rm .git/hooks/sentinx-verify.js
```

## 步骤 3: 安装 v1.1.0 新版本

1. 在扩展面板右上角点击 **`...`** (Views and More Actions)
2. 选择 **"Install from VSIX..."**
3. 选择最新的安装包: `sentinx-1.0.0.vsix` (注意文件日期应为最新)
4. 安装完成后，再次点击 **"重新加载"**

## 步骤 4: 验证升级成功

### 4.1 验证插件激活
重启后，右下角应弹出 "SentinX (智效卫士): Git Hook deployed" 的提示。

### 4.2 验证 Hook 版本
在终端运行：
```bash
cat .git/hooks/commit-msg
```
**必须看到**: 第一行包含 `# [SentinX Guard v2.0]`。这意味着您已成功升级到高性能 Hook 架构。

### 4.3 验证独立拦截
尝试在终端直接提交一个受保护的文件（如果已配置所有权规则）：
```bash
git commit -m "cli test"
```
应直接被拦截并提示 `❌ [SentinX] 提交被拦截！文件所有权检查失败`。
