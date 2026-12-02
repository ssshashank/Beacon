import Prism from "prismjs";

// Ensure dynamically imported Prism language grammars attach to the shared instance.
Prism.manual = true;
(globalThis as typeof globalThis & { Prism?: typeof Prism }).Prism = Prism;

export interface LanguageInfo {
  lang: string;
  label: string;
}

const FILENAME_MAP: Record<string, LanguageInfo> = {
  dockerfile: { lang: "docker", label: "Dockerfile" },
  containerfile: { lang: "docker", label: "Dockerfile" },
  makefile: { lang: "makefile", label: "Makefile" },
  "nginx.conf": { lang: "nginx", label: "Nginx" },
  ".bashrc": { lang: "bash", label: "Shell" },
  ".zshrc": { lang: "bash", label: "Shell" },
  ".profile": { lang: "bash", label: "Shell" },
  ".env": { lang: "ini", label: "Env" },
  ".gitignore": { lang: "ini", label: "Ignore" },
  ".dockerignore": { lang: "ini", label: "Ignore" },
};

const EXT_MAP: Record<string, LanguageInfo> = {
  ts: { lang: "typescript", label: "TypeScript" },
  mts: { lang: "typescript", label: "TypeScript" },
  cts: { lang: "typescript", label: "TypeScript" },
  tsx: { lang: "tsx", label: "TSX" },
  js: { lang: "javascript", label: "JavaScript" },
  mjs: { lang: "javascript", label: "JavaScript" },
  cjs: { lang: "javascript", label: "JavaScript" },
  jsx: { lang: "jsx", label: "JSX" },
  json: { lang: "json", label: "JSON" },
  jsonc: { lang: "json", label: "JSON" },
  yml: { lang: "yaml", label: "YAML" },
  yaml: { lang: "yaml", label: "YAML" },
  toml: { lang: "toml", label: "TOML" },
  ini: { lang: "ini", label: "INI" },
  conf: { lang: "nginx", label: "Config" },
  cfg: { lang: "ini", label: "Config" },
  env: { lang: "ini", label: "Env" },
  sh: { lang: "bash", label: "Shell" },
  bash: { lang: "bash", label: "Bash" },
  zsh: { lang: "bash", label: "Zsh" },
  py: { lang: "python", label: "Python" },
  go: { lang: "go", label: "Go" },
  rs: { lang: "rust", label: "Rust" },
  c: { lang: "c", label: "C" },
  h: { lang: "c", label: "C Header" },
  cpp: { lang: "cpp", label: "C++" },
  hpp: { lang: "cpp", label: "C++" },
  java: { lang: "java", label: "Java" },
  rb: { lang: "ruby", label: "Ruby" },
  php: { lang: "php", label: "PHP" },
  sql: { lang: "sql", label: "SQL" },
  md: { lang: "markdown", label: "Markdown" },
  markdown: { lang: "markdown", label: "Markdown" },
  html: { lang: "markup", label: "HTML" },
  htm: { lang: "markup", label: "HTML" },
  xml: { lang: "markup", label: "XML" },
  svg: { lang: "markup", label: "SVG" },
  css: { lang: "css", label: "CSS" },
  scss: { lang: "css", label: "SCSS" },
  diff: { lang: "diff", label: "Diff" },
  patch: { lang: "diff", label: "Patch" },
  dockerfile: { lang: "docker", label: "Dockerfile" },
  log: { lang: "plaintext", label: "Log" },
  txt: { lang: "plaintext", label: "Plain Text" },
};

const BINARY_EXTENSIONS = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "ico", "bmp", "tiff",
  "pdf", "zip", "tar", "gz", "tgz", "bz2", "xz", "7z", "rar",
  "so", "dylib", "dll", "exe", "bin", "wasm", "o", "a",
  "woff", "woff2", "ttf", "otf", "eot",
  "mp3", "mp4", "wav", "mov", "avi", "mkv",
  "db", "sqlite", "sqlite3", "pyc", "class", "jar",
]);

const LANGUAGE_LOADERS: Record<string, () => Promise<unknown>> = {
  clike: () => import("prismjs/components/prism-clike"),
  c: () => import("prismjs/components/prism-c"),
  cpp: () => import("prismjs/components/prism-cpp"),
  javascript: () => import("prismjs/components/prism-javascript"),
  jsx: () => import("prismjs/components/prism-jsx"),
  typescript: () => import("prismjs/components/prism-typescript"),
  tsx: () => import("prismjs/components/prism-tsx"),
  json: () => import("prismjs/components/prism-json"),
  yaml: () => import("prismjs/components/prism-yaml"),
  toml: () => import("prismjs/components/prism-toml"),
  ini: () => import("prismjs/components/prism-ini"),
  bash: () => import("prismjs/components/prism-bash"),
  docker: () => import("prismjs/components/prism-docker"),
  nginx: () => import("prismjs/components/prism-nginx"),
  python: () => import("prismjs/components/prism-python"),
  go: () => import("prismjs/components/prism-go"),
  rust: () => import("prismjs/components/prism-rust"),
  java: () => import("prismjs/components/prism-java"),
  ruby: () => import("prismjs/components/prism-ruby"),
  php: () => import("prismjs/components/prism-php"),
  sql: () => import("prismjs/components/prism-sql"),
  markdown: () => import("prismjs/components/prism-markdown"),
  markup: () => import("prismjs/components/prism-markup"),
  markupTemplating: () => import("prismjs/components/prism-markup-templating"),
  css: () => import("prismjs/components/prism-css"),
  diff: () => import("prismjs/components/prism-diff"),
  makefile: () => import("prismjs/components/prism-makefile"),
};

const LANGUAGE_DEPS: Record<string, string[]> = {
  c: ["clike"],
  cpp: ["clike", "c"],
  javascript: ["clike"],
  jsx: ["markup", "clike", "javascript"],
  typescript: ["clike", "javascript"],
  tsx: ["markup", "clike", "javascript", "jsx", "typescript"],
  nginx: ["clike"],
  java: ["clike"],
  go: ["clike"],
  php: ["markup", "clike", "markupTemplating"],
};

const loadedLanguages = new Map<string, Promise<void>>();

function loadLanguageUnit(key: string): Promise<void> {
  const existing = loadedLanguages.get(key);
  if (existing) return existing;

  const loader = LANGUAGE_LOADERS[key];
  if (!loader) return Promise.resolve();

  const promise = (async () => {
    const deps = LANGUAGE_DEPS[key] ?? [];
    for (const dep of deps) {
      await loadLanguageUnit(dep);
    }
    await loader();
  })();

  loadedLanguages.set(key, promise);
  return promise;
}

export function detectLanguage(filename: string): LanguageInfo {
  const lower = filename.toLowerCase();
  if (FILENAME_MAP[lower]) {
    return FILENAME_MAP[lower];
  }
  if (lower.startsWith(".env.")) {
    return { lang: "ini", label: "Env" };
  }
  if (lower.startsWith("dockerfile.")) {
    return { lang: "docker", label: "Dockerfile" };
  }

  const lastDot = lower.lastIndexOf(".");
  if (lastDot > 0 && lastDot < lower.length - 1) {
    const ext = lower.slice(lastDot + 1);
    if (EXT_MAP[ext]) {
      return EXT_MAP[ext];
    }
  }

  return { lang: "plaintext", label: "Plain Text" };
}

export function isLikelyBinaryFile(filename: string): boolean {
  const lower = filename.toLowerCase();
  const lastDot = lower.lastIndexOf(".");
  if (lastDot <= 0 || lastDot >= lower.length - 1) return false;
  return BINARY_EXTENSIONS.has(lower.slice(lastDot + 1));
}

export function hasBinaryContent(text: string): boolean {
  if (!text) return false;
  const sample = text.slice(0, 4096);
  let suspicious = 0;
  for (let i = 0; i < sample.length; i++) {
    const code = sample.charCodeAt(i);
    if (code === 0) return true;
    if (code < 32 && code !== 9 && code !== 10 && code !== 13) {
      suspicious++;
    }
  }
  return suspicious / sample.length > 0.1;
}

export function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

// Highlights file content with lazy-loaded PrismJS grammars,
export async function highlightCode(
  code: string,
  filename: string
): Promise<{ html: string; lang: string; label: string }> {
  const info = detectLanguage(filename);
  if (info.lang === "plaintext") {
    return { html: escapeHtml(code), lang: "plaintext", label: info.label };
  }

  try {
    await loadLanguageUnit(info.lang);
    const grammar = Prism.languages[info.lang];
    if (grammar) {
      return {
        html: Prism.highlight(code, grammar, info.lang),
        lang: info.lang,
        label: info.label,
      };
    }
  } catch {
    // catch
  }

  return { html: escapeHtml(code), lang: "plaintext", label: info.label };
}
