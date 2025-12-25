# 🔧 SentinX 重新安装步骤

由于之前打包的 `.vsix` 文件包含旧版本配置，请按以下步骤重新安装：

## 步骤 1: 卸载旧版本

1. 打开 VS Code 扩展面板 (`Cmd+Shift+X`)
2. 搜索 `SentinX`
3. 点击齿轮图标 → **卸载**
4. **重要**: 点击 **"重新加载"** 按钮重启 VS Code

## 步骤 2: 安装新版本

1. 在扩展面板右上角点击 **`...`** (更多操作)
2. 选择 **"Install from VSIX..."**
3. 导航到并选择:
   ```
   /Users/awen/lss/atlr&aocs-SentinX/sentinx-1.0.0.vsix
   ```
4. 安装完成后，再次点击 **"重新加载"**

## 步骤 3: 验证安装

重启后，在命令面板 (`Cmd+Shift+P`) 输入 `SentinX`，应能看到：
- ✨ 规范提交
- SentinX: 生成配置文件

如果仍然报错，请查看 **输出面板** (Output) → 选择 **Log (Extension Host)**，截图错误信息发给我。
