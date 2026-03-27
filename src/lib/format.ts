export function formatSignedNumber(value: number, digits = 2) {
  if (!Number.isFinite(value)) {
    return "--";
  }

  const fixed = value.toFixed(digits);
  return value > 0 ? `+${fixed}` : fixed;
}

export function formatPercent(value: number, digits = 2) {
  if (!Number.isFinite(value)) {
    return "--";
  }

  return `${formatSignedNumber(value, digits)}%`;
}

export function formatCurrency(value: number) {
  if (!Number.isFinite(value)) {
    return "--";
  }

  if (Math.abs(value) >= 1_0000_0000) {
    return `${(value / 1_0000_0000).toFixed(2)}亿`;
  }
  if (Math.abs(value) >= 1_0000) {
    return `${(value / 1_0000).toFixed(2)}万`;
  }
  return value.toFixed(0);
}

export function formatAmountCompact(value: number) {
  if (!Number.isFinite(value)) {
    return "--";
  }

  if (Math.abs(value) >= 1_0000_0000) {
    return `${(value / 1_0000_0000).toFixed(1)}亿`;
  }
  if (Math.abs(value) >= 1_0000) {
    return `${(value / 1_0000).toFixed(0)}万`;
  }
  return value.toFixed(0);
}

export function formatClockLabel(isoTime: string | null) {
  if (!isoTime) {
    return "--:--:--";
  }

  const date = new Date(isoTime);
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  const second = String(date.getSeconds()).padStart(2, "0");
  return `${hour}:${minute}:${second}`;
}

export function classForChange(value: number) {
  if (value > 0) {
    return "up";
  }
  if (value < 0) {
    return "down";
  }
  return "flat";
}

export function clampOpacity(value: number) {
  if (!Number.isFinite(value)) {
    return 0.78;
  }

  return Math.max(0.08, Math.min(0.96, Number(value.toFixed(2))));
}

