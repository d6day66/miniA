# StealthTicker

一个基于 Tauri 2 + React 19 的桌面盯盘小工具，强调轻量、半透明、快捷隐藏和快速查看自选股/轻情报。

## 当前能力

- 自选股分组管理
- 股票搜索并加入当前分组
- 报价轮询、指数概览、轻情报面板
- 透明度、置顶、鼠标穿透、紧凑模式等参数控制
- 全局快捷键
  - 隐藏/显示主窗：`Alt+Shift+Z`
  - 鼠标穿透切换：`Alt+Shift+X`
- 系统托盘入口

## 技术栈

- 前端：React 19、TypeScript、Vite、Zustand
- 桌面端：Tauri 2
- 数据源：东方财富公开接口

## 项目结构

- `src/`：前端界面、状态管理、服务层
- `src-tauri/`：Tauri 桌面壳与构建配置
- `dist/`：前端构建产物

## 开发启动

在项目根目录执行：

```powershell
cd E:\miniapp\miniA
npm.cmd install
npm.cmd run tauri:dev
```

如果当前终端还没有继承 Rust 到 E 盘的新环境，先执行：

```powershell
$env:RUSTUP_HOME='E:\Rust\rustup-home'
$env:CARGO_HOME='E:\Rust\cargo-home'
$env:Path='E:\Rust\cargo-home\bin;' + $env:Path
```

然后再执行：

```powershell
npm.cmd run tauri:dev
```

## 前端构建

```powershell
npm.cmd run build
```

## 打包 / 生成 exe

当前 `src-tauri/tauri.conf.json` 中 `bundle.active` 为 `false`，因此更接近“生成 release 可执行文件”，而不是安装包。

正式构建命令：

```powershell
$env:RUSTUP_HOME='E:\Rust\rustup-home'
$env:CARGO_HOME='E:\Rust\cargo-home'
$env:Path='E:\Rust\cargo-home\bin;' + $env:Path
npm.cmd run tauri:build
```

默认可执行文件位置：

- 开发版：`src-tauri\target\debug\stealth-ticker.exe`
- 正式版：`src-tauri\target\release\stealth-ticker.exe`

如果后续要出安装包，需要把 `src-tauri/tauri.conf.json` 里的 `bundle.active` 改成 `true`，并补齐 Windows 打包所需资源。

## 常见问题

### 1. `rustc -vV` / `cargo` 指向了 C 盘坏掉的工具链

现在默认 Rust 环境应当在：

- `RUSTUP_HOME=E:\Rust\rustup-home`
- `CARGO_HOME=E:\Rust\cargo-home`

如果新终端没有生效，重新打开终端或手动设置上面的环境变量再执行构建命令。

### 2. `tauri.conf.json` 解析失败

该文件必须是 UTF-8 无 BOM。当前仓库里的版本已经修正。

### 3. 修改后界面没有更新

前端小改动通常会被 `tauri dev` 热更新；涉及 Tauri 配置、权限、窗口行为时，必须重启 `tauri dev`。

## 产物说明

本项目当前主要交付物是单文件桌面程序 `stealth-ticker.exe`。如果你只想直接运行，优先用 release 版。