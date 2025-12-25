# SentinX 更新日志 (Release Notes)

## v1.2.0 System Operation Exemption (2025-12-26)

**核心更新：Git 系统操作豁免机制**

### ✨ 新增功能 (New Features)
- **系统操作白名单**: 增加对 Git 系统自动生成提交的豁免支持，避免阻塞正常工作流。
  - ✅ 合并提交 (`Merge branch 'xxx'`)
  - ✅ 回滚提交 (`Revert "xxx"`)
  - ✅ Cherry-Pick (`cherry pick xxx`)
  - ✅ 版本发布 (`v1.0.0`)
  - ✅ Maven 插件 (`[maven-release-plugin]`)
  - ✅ 初始化提交 (`Initial commit`)

### 🎯 解决的问题
- **合并操作被拦截**: 之前执行 `git merge` 时，Git 自动生成的消息不符合格式，导致合并失败。
- **紧急回滚受阻**: 生产环境救火时，`git revert` 被拦截延误修复时间。
- **CI/CD 发版失败**: 自动化工具生成的版本号提交被错误拦截。

### 🛡️ 安全保障
- 白名单仅豁免**格式检查**，文件所有权校验依然执行。
- 开发者手动提交依然必须符合 `[ID][Type]` 格式。

---

## v1.1.0 Performance Edition (2025-12-25)

**核心更新：银行环境深度适配与 Git Hook 2.0**

鉴于银行内部终端性能与安全规范的特殊性，本次更新带来了全新的 Git Hook 2.0 架构与显著的性能提升。

### 🚀 性能飞跃 (Performance)
针对 10,000+ 文件的大型 Monorepo 仓库进行了专项优化：
- **Leak-Proof Scanning (漏斗式扫描)**: Git Hook 扫描速度提升 **98%** (2.5s → 50ms)。即使在只有 HDD 的低性能开发机上，提交操作也能瞬间响应。
- **Smart Config (智能配置预热)**: 插件激活与配置加载速度提升 **97%**，彻底告别卡顿。
- **Parallel Check (并行权限校验)**: 文件所有权校验并行化，减少 50% 的进程开销。

### ✨ 新增功能 (New Features)
- **Standalone Verification (独立校验)**: 即使不打开 VS Code，直接在终端执行 `git commit`，SentinX 也能独立拦截非法提交与敏感文件。
- **Force Refresh (强制刷新机制)**: 解决 Hook 脚本版本漂移问题。插件每次启动及配置变更时，会自动强制更新本地 Hook，确保安全策略始终最新。
- **Config Deployment (一键部署)**: 新增 `SentinX: 重新部署 Git Hook` 命令，方便在环境异常时手动修复。

### 🐞 问题修复 (Bug Fixes)
- 修复了 Hook 脚本中文案过时显示 "严格模式" 的问题。
- 修复了配置文件变更时 Hook 未能及时更新的缺陷。
- 优化了 Windows/Mac 跨平台路径兼容性。

---

## v1.0.0 Initial Release (2025-12-23)

### 核心能力
- **Wizard Commit**: 4 步可视化提交向导（单号/类型/描述/自测）。
- **Risk Radar**: 敏感文件智能检测与风险分级。
- **Self-Test Trace**: 强制自测口供与豁免理由审计。
- **Zero Config**: 开箱即用的 ATLR/AOCS 标准配置。