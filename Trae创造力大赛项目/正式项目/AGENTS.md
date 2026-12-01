# AGENTS.md — 灯塔 Lighthouse（工作区入口）

> **本文件是指引，不是规范正文。**
> 完整项目规范见 **[项目/AGENTS.md](项目/AGENTS.md)**，所有代码改动前请先读它。

## 项目定位

面向视障与低视力新生的校园事务助手原型。把校园通知变成「听得懂、办得完」的结构化任务卡。

## 工作区结构

```
正式项目/
├─ AGENTS.md                # 本文件（入口指引）
├─ 项目/                    # ★ 唯一交付物，以下全部内容都在里面
│  ├─ AGENTS.md             #   完整规范（技术栈 / 规则 / 自查清单）
│  ├─ Open/index.html       #   全部前端代码（唯一需要改的文件）
│  ├─ scripts/
│  │  ├─ validate.js        #   规范校验脚本（22 项，零依赖）
│  │  ├─ viewport-check.js  #   移动端视口实测（CDP，零依赖）
│  │  └─ serve.js           #   本地静态预览服务器（零依赖）
│  ├─ package.json          #   零依赖，仅声明 scripts
│  ├─ .gitignore
│  ├─ 灯塔项目需求分析报告.docx   # 需求口径来源（勿改）
│  └─ .trae/documents/      #   计划与规格文档
├─ .uploads/                # 用户上传素材，只读
└─ .screenshots/            # 工具临时目录
```

## 操作指引

```powershell
# 校验（改完代码必跑，退出码 0 = 全通过）
cd 项目
node scripts/validate.js

# 移动端视口实测（改动布局后必跑）
cd 项目
node scripts/viewport-check.js

# 本地预览
cd 项目
node scripts/serve.js          # → http://localhost:4173/
```

三个脚本均为**零依赖**（只用 Node 内置模块），无需 `npm install`。

## 三条最要紧的约束

1. **零外部依赖** —— 禁止 CDN、图标库、字体、`fetch` 远程数据、模型 API；必须能断网双击打开。
2. **样式只用令牌** —— 一律引用 `var(--color-*)` / `var(--space-*)` / `var(--text-*)`，不写死颜色和尺寸。
3. **无障碍硬指标** —— 触控目标 ≥ 48px、正文行高 ≥ 1.7、选中态不能只靠颜色、焦点可见、状态用 `aria-live` 播报。

其余条款（ES5 语法边界、数据边界、信息架构、中英双语、提交前自查清单等）见 [项目/AGENTS.md](项目/AGENTS.md)。
