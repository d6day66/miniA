import { listen } from "@tauri-apps/api/event";
import { LogicalPosition, LogicalSize, getCurrentWindow } from "@tauri-apps/api/window";
import { useAppStore } from "../store/useAppStore";

let desktopBootstrapped = false;
let desktopBootstrapTask: Promise<void> | null = null;

function isTauriEnvironment() {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function startWindowDrag() {
  if (!isTauriEnvironment()) {
    return Promise.resolve();
  }

  return getCurrentWindow().startDragging();
}

export function requestAppQuit() {
  if (!isTauriEnvironment()) {
    window.close();
    return Promise.resolve();
  }

  return getCurrentWindow().close();
}

export async function syncDesktopShell() {
  if (!isTauriEnvironment()) {
    return;
  }

  const win = getCurrentWindow();
  const state = useAppStore.getState();
  await win.setAlwaysOnTop(state.ui.mode === "hidden" ? false : state.settings.alwaysOnTop);
  await win.show();
  await win.unminimize();

  const shouldIgnoreCursorEvents =
    state.ui.mode === "hidden" ||
    (state.settings.clickThrough &&
      state.ui.mode === "ghost" &&
      !state.ui.settingsOpen &&
      !state.ui.searchOpen);

  try {
    await win.setIgnoreCursorEvents(shouldIgnoreCursorEvents);
  } catch {
    // 部分平台不支持鼠标穿透时静默降级。
  }
}

export async function bootstrapDesktopShell() {
  if (!isTauriEnvironment() || desktopBootstrapped) {
    return;
  }

  if (!desktopBootstrapTask) {
    desktopBootstrapTask = (async () => {
      const win = getCurrentWindow();
      const bounds = useAppStore.getState().settings.windowBounds;
      const rememberCurrentBounds = async () => {
        const size = await win.innerSize();
        const position = await win.outerPosition();
        useAppStore.getState().actions.rememberWindowBounds({
          x: position.x,
          y: position.y,
          width: size.width,
          height: size.height,
        });
      };

      try {
        await win.setMinSize(new LogicalSize(320, 460));
        if (bounds) {
          await win.setSize(new LogicalSize(bounds.width, bounds.height));
          await win.setPosition(new LogicalPosition(bounds.x, bounds.y));
        }
      } catch {
        // 启动时尺寸恢复失败不阻塞主流程。
      }

      await win.onResized(() => rememberCurrentBounds());
      await win.onMoved(() => rememberCurrentBounds());

      await win.onFocusChanged(({ payload }) => {
        const {
          settings,
          ui,
          actions: { setMode },
        } = useAppStore.getState();

        if (!payload && settings.autoGhostOnBlur && ui.mode === "focus") {
          setMode("ghost");
          void syncDesktopShell();
          return;
        }

        if (payload && ui.mode === "ghost") {
          setMode("focus");
          void syncDesktopShell();
        }
      });

      await listen("native://show-main", async () => {
        const { actions } = useAppStore.getState();
        actions.setClickThrough(false);
        actions.setSearchOpen(false);
        actions.setSettingsOpen(false);
        actions.setMode("focus");
        await syncDesktopShell();
      });

      await listen("native://open-search", async () => {
        const { actions } = useAppStore.getState();
        actions.setClickThrough(false);
        actions.setSettingsOpen(false);
        actions.setSearchOpen(true);
        actions.setMode("focus");
        await syncDesktopShell();
      });

      await listen("native://open-settings", async () => {
        const { actions } = useAppStore.getState();
        actions.setClickThrough(false);
        actions.setSearchOpen(false);
        actions.setSettingsOpen(true);
        actions.setMode("focus");
        await syncDesktopShell();
      });

      await listen("native://mode-focus", async () => {
        const { actions } = useAppStore.getState();
        actions.setClickThrough(false);
        actions.setMode("focus");
        await syncDesktopShell();
      });

      await listen("native://mode-ghost", async () => {
        const { actions } = useAppStore.getState();
        actions.setMode("ghost");
        await syncDesktopShell();
      });

      await listen("native://mode-hidden", async () => {
        const { actions } = useAppStore.getState();
        actions.setSearchOpen(false);
        actions.setSettingsOpen(false);
        actions.setExpandedItemId(null);
        actions.setMode("hidden");
        await syncDesktopShell();
      });

      await listen("native://toggle-click-through", async () => {
        const { settings, ui, actions } = useAppStore.getState();
        actions.setMode(ui.mode === "hidden" ? "ghost" : ui.mode === "focus" ? "ghost" : ui.mode);
        actions.setClickThrough(!settings.clickThrough);
        await syncDesktopShell();
      });

      desktopBootstrapped = true;
      await syncDesktopShell();
    })();
  }

  try {
    await desktopBootstrapTask;
    if (desktopBootstrapped) {
      desktopBootstrapTask = null;
    }
  } catch (error) {
    desktopBootstrapTask = null;
    throw error;
  }
}

export { isTauriEnvironment };
