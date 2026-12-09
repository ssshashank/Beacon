import type { JSX } from "@solidjs/web/jsx-runtime";

export interface AnsiSegment {
  text: string;
  style?: JSX.CSSProperties;
}

interface AnsiState {
  fg?: string;
  bg?: string;
  bold: boolean;
  dim: boolean;
  italic: boolean;
  underline: boolean;
  inverse: boolean;
  strikethrough: boolean;
}

const STANDARD_COLORS: Record<number, string> = {
  0: "#52525b", // Black (kept legible on #0A0A0B)
  1: "#f87171", // Red
  2: "#4ade80", // Green
  3: "#fbbf24", // Yellow
  4: "#60a5fa", // Blue
  5: "#c084fc", // Magenta
  6: "#22d3ee", // Cyan
  7: "#e5e7eb", // White
};

const BRIGHT_COLORS: Record<number, string> = {
  0: "#71717a", // Bright Black (Gray)
  1: "#fca5a5", // Bright Red
  2: "#86efac", // Bright Green
  3: "#fde047", // Bright Yellow
  4: "#93c5fd", // Bright Blue
  5: "#d8b4fe", // Bright Magenta
  6: "#67e8f9", // Bright Cyan
  7: "#ffffff", // Bright White
};

// Matches CSI (\x1b[...cmd), OSC (\x1b]...BEL/ST), or 2-byte ESC sequences
// oxlint-disable-next-line eslint/no-control-regex
const ANSI_TOKEN_REGEX = /\x1b(?:\[([0-9:;?]*)([A-Za-z@~])|\][^\x07\x1b]*(?:\x07|\x1b\\)|[@-Z\\-_])/g;

// Strips non-printable C0/DEL control characters (preserving \t, \n, and \x1b for ANSI) and U+FFFD
// oxlint-disable-next-line eslint/no-control-regex
const UNPRINTABLE_LOG_CHAR_REGEX = /[\u0000-\u0008\u000b-\u001a\u001c-\u001f\u007f\ufffd]+/g;

function createInitialState(): AnsiState {
  return {
    fg: undefined,
    bg: undefined,
    bold: false,
    dim: false,
    italic: false,
    underline: false,
    inverse: false,
    strikethrough: false,
  };
}

function ansi256ToHex(index: number): string | undefined {
  if (index < 0 || index > 255 || !Number.isInteger(index)) return undefined;
  if (index < 8) return STANDARD_COLORS[index];
  if (index < 16) return BRIGHT_COLORS[index - 8];

  if (index < 232) {
    const offset = index - 16;
    const rIdx = Math.floor(offset / 36);
    const gIdx = Math.floor((offset % 36) / 6);
    const bIdx = offset % 6;
    const toChannel = (v: number) => (v === 0 ? 0 : 55 + v * 40);
    return `rgb(${toChannel(rIdx)}, ${toChannel(gIdx)}, ${toChannel(bIdx)})`;
  }

  const gray = 8 + (index - 232) * 10;
  return `rgb(${gray}, ${gray}, ${gray})`;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function applySgrParams(state: AnsiState, rawParams: string): void {
  const normalized = rawParams.replace(/:/g, ";");
  const codes = normalized === "" ? [0] : normalized.split(";").map((part) => (part === "" ? 0 : Number(part)));

  for (let i = 0; i < codes.length; i++) {
    const code = codes[i];
    if (Number.isNaN(code)) continue;

    if (code === 0) {
      state.fg = undefined;
      state.bg = undefined;
      state.bold = false;
      state.dim = false;
      state.italic = false;
      state.underline = false;
      state.inverse = false;
      state.strikethrough = false;
    } else if (code === 1) {
      state.bold = true;
    } else if (code === 2) {
      state.dim = true;
    } else if (code === 3) {
      state.italic = true;
    } else if (code === 4) {
      state.underline = true;
    } else if (code === 7) {
      state.inverse = true;
    } else if (code === 9) {
      state.strikethrough = true;
    } else if (code === 22) {
      state.bold = false;
      state.dim = false;
    } else if (code === 23) {
      state.italic = false;
    } else if (code === 24) {
      state.underline = false;
    } else if (code === 27) {
      state.inverse = false;
    } else if (code === 29) {
      state.strikethrough = false;
    } else if (code >= 30 && code <= 37) {
      state.fg = STANDARD_COLORS[code - 30];
    } else if (code === 39) {
      state.fg = undefined;
    } else if (code >= 40 && code <= 47) {
      state.bg = STANDARD_COLORS[code - 40];
    } else if (code === 49) {
      state.bg = undefined;
    } else if (code >= 90 && code <= 97) {
      state.fg = BRIGHT_COLORS[code - 90];
    } else if (code >= 100 && code <= 107) {
      state.bg = BRIGHT_COLORS[code - 100];
    } else if (code === 38 || code === 48) {
      const isBg = code === 48;
      const mode = codes[i + 1];
      if (mode === 5 && i + 2 < codes.length) {
        const color = ansi256ToHex(codes[i + 2]);
        if (color) {
          if (isBg) state.bg = color;
          else state.fg = color;
        }
        i += 2;
      } else if (mode === 2 && i + 4 < codes.length) {
        const r = codes[i + 2];
        const g = codes[i + 3];
        const b = codes[i + 4];
        if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
          const color = `rgb(${clampByte(r)}, ${clampByte(g)}, ${clampByte(b)})`;
          if (isBg) state.bg = color;
          else state.fg = color;
        }
        i += 4;
      }
    }
  }
}

function stateToStyle(state: AnsiState): JSX.CSSProperties | undefined {
  const style: JSX.CSSProperties = {};
  let hasStyle = false;

  const fg = state.inverse ? (state.bg ?? "#0A0A0B") : state.fg;
  const bg = state.inverse ? (state.fg ?? "#e5e7eb") : state.bg;

  if (fg) {
    style.color = fg;
    hasStyle = true;
  }
  if (bg) {
    style["background-color"] = bg;
    hasStyle = true;
  }
  if (state.bold) {
    style["font-weight"] = "700";
    hasStyle = true;
  }
  if (state.dim) {
    style.opacity = "0.7";
    hasStyle = true;
  }
  if (state.italic) {
    style["font-style"] = "italic";
    hasStyle = true;
  }
  if (state.underline || state.strikethrough) {
    const parts: string[] = [];
    if (state.underline) parts.push("underline");
    if (state.strikethrough) parts.push("line-through");
    style["text-decoration"] = parts.join(" ");
    hasStyle = true;
  }

  return hasStyle ? style : undefined;
}

export function sanitizeLogText(text: string): string {
  if (!text) return text;
  return text.replace(UNPRINTABLE_LOG_CHAR_REGEX, "");
}

export function stripAnsi(text: string): string {
  if (!text || !text.includes("\x1b")) return text;
  return text.replace(ANSI_TOKEN_REGEX, "");
}

export function parseAnsi(text: string): AnsiSegment[] {
  if (!text) return [];
  if (!text.includes("\x1b")) {
    return [{ text }];
  }

  const segments: AnsiSegment[] = [];
  const state = createInitialState();
  let lastIndex = 0;

  ANSI_TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = ANSI_TOKEN_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const chunk = text.slice(lastIndex, match.index);
      if (chunk) {
        segments.push({ text: chunk, style: stateToStyle(state) });
      }
    }

    const params = match[1];
    const cmd = match[2];
    if (cmd === "m" && params !== undefined) {
      applySgrParams(state, params);
    }

    lastIndex = ANSI_TOKEN_REGEX.lastIndex;
  }

  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex);
    if (tail) {
      segments.push({ text: tail, style: stateToStyle(state) });
    }
  }

  return segments;
}
