import { useEffect, useRef } from "react";

export type GroupDialogState =
  | {
      mode: "create";
      name: string;
    }
  | {
      mode: "rename";
      groupId: string;
      name: string;
      originalName: string;
    }
  | {
      mode: "delete";
      groupId: string;
      name: string;
    };

type GroupDialogProps = {
  state: GroupDialogState | null;
  onClose: () => void;
  onSubmit: () => void;
  onNameChange: (value: string) => void;
};

export function GroupDialog({ state, onClose, onSubmit, onNameChange }: GroupDialogProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!state) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }

      if (event.key === "Enter" && state.mode !== "delete") {
        event.preventDefault();
        onSubmit();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, onSubmit, state]);

  useEffect(() => {
    if (!state || state.mode === "delete") {
      return;
    }

    inputRef.current?.focus();
    inputRef.current?.select();
  }, [state]);

  if (!state) {
    return null;
  }

  const isDelete = state.mode === "delete";
  const title =
    state.mode === "create"
      ? "新建分组"
      : state.mode === "rename"
        ? "重命名分组"
        : "删除分组";
  const description =
    state.mode === "create"
      ? "给当前盯盘列表补一个新的分组入口"
      : state.mode === "rename"
        ? "调整这个分组的显示名称"
        : `确认删除“${state.name}”分组？组内股票也会一并移除。`;
  const confirmLabel = isDelete ? "确认删除" : state.mode === "create" ? "创建分组" : "保存名称";
  const isSubmitDisabled = !isDelete && state.name.trim().length === 0;

  return (
    <div className="group-dialog-backdrop" onClick={onClose}>
      <div className="group-dialog" onClick={(event) => event.stopPropagation()}>
        <div className="group-dialog__head">
          <div>
            <strong>{title}</strong>
            <p>{description}</p>
          </div>
          <button type="button" className="tool-btn tool-btn--ghost" onClick={onClose}>
            关闭
          </button>
        </div>

        {!isDelete ? (
          <label className="field group-dialog__field">
            <span>分组名称</span>
            <input
              ref={inputRef}
              className="group-dialog__input"
              placeholder={state.mode === "create" ? "例如：连板池 / 低吸池" : "输入新的分组名称"}
              value={state.name}
              onChange={(event) => onNameChange(event.target.value)}
            />
          </label>
        ) : (
          <div className="group-dialog__warning">
            <strong>{state.name}</strong>
            <p>删除后不可恢复，这个分组下的自选股票会一起移除。</p>
          </div>
        )}

        <div className="group-dialog__actions">
          <button type="button" className="mini-btn" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className={`mini-btn ${isDelete ? "mini-btn--danger" : ""}`}
            onClick={onSubmit}
            disabled={isSubmitDisabled}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
