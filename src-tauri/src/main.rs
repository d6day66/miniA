#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{
    menu::MenuBuilder,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};
use tauri_plugin_global_shortcut::GlobalShortcutExt;

const EVENT_SHOW_MAIN: &str = "native://show-main";
const EVENT_OPEN_SEARCH: &str = "native://open-search";
const EVENT_OPEN_SETTINGS: &str = "native://open-settings";
const EVENT_MODE_FOCUS: &str = "native://mode-focus";
const EVENT_MODE_GHOST: &str = "native://mode-ghost";
const EVENT_MODE_HIDDEN: &str = "native://mode-hidden";
const EVENT_TOGGLE_CLICK_THROUGH: &str = "native://toggle-click-through";

const HOTKEY_TOGGLE_WINDOW: &str = "Alt+Shift+Z";
const HOTKEY_TOGGLE_CLICK_THROUGH: &str = "Alt+Shift+X";

fn emit_event<R: tauri::Runtime>(app: &AppHandle<R>, event: &str) {
    let _ = app.emit(event, ());
}

fn reveal_main_window<R: tauri::Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            let tray_menu = MenuBuilder::new(app)
                .text("show", "显示主窗")
                .text("search", "添加自选")
                .text("settings", "打开设置")
                .separator()
                .text("focus", "盯盘模式")
                .text("ghost", "潜伏模式")
                .text("hide", "隐藏窗口")
                .text("click-through", "切换穿透")
                .separator()
                .text("quit", "退出")
                .build()?;

            let _tray = TrayIconBuilder::with_id("main-tray")
                .menu(&tray_menu)
                .tooltip(format!("偷看盘 {}", HOTKEY_TOGGLE_WINDOW))
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => {
                        emit_event(app, EVENT_SHOW_MAIN);
                        reveal_main_window(app);
                    }
                    "search" => {
                        emit_event(app, EVENT_OPEN_SEARCH);
                        reveal_main_window(app);
                    }
                    "settings" => {
                        emit_event(app, EVENT_OPEN_SETTINGS);
                        reveal_main_window(app);
                    }
                    "focus" => {
                        emit_event(app, EVENT_MODE_FOCUS);
                        reveal_main_window(app);
                    }
                    "ghost" => {
                        emit_event(app, EVENT_MODE_GHOST);
                        reveal_main_window(app);
                    }
                    "hide" => {
                        emit_event(app, EVENT_MODE_HIDDEN);
                        reveal_main_window(app);
                    }
                    "click-through" => {
                        emit_event(app, EVENT_TOGGLE_CLICK_THROUGH);
                        reveal_main_window(app);
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        emit_event(app, EVENT_SHOW_MAIN);
                        reveal_main_window(app);
                    }
                })
                .build(app)?;

            app.global_shortcut().on_shortcut(HOTKEY_TOGGLE_WINDOW, |app, _, _| {
                emit_event(app, EVENT_SHOW_MAIN);
                reveal_main_window(app);
            })?;

            app.global_shortcut().on_shortcut(HOTKEY_TOGGLE_CLICK_THROUGH, |app, _, _| {
                emit_event(app, EVENT_TOGGLE_CLICK_THROUGH);
                reveal_main_window(app);
            })?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
