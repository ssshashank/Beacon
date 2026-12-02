import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { FilesIcon } from "../../../global/components/_icons/files";
import { ChevronRightIcon } from "../../../global/components/_icons/chevronRight";
import { ChevronDownIcon } from "../../../global/components/_icons/chevronDown";
import { FolderIcon } from "../../../global/components/_icons/folder";
import { FileIcon } from "../../../global/components/_icons/file";
import { SectionCard } from "../../../global/components/_common/card";
import { Spinner } from "../../../global/components/_common/spinner";
import { CopyIcon } from "../../../global/components/_icons/copy";
import { EyeIcon } from "../../../global/components/_icons/eye";
import ExecAPI from "../../exec/api";
import ExecStreamAPI from "../../exec/stream";
import ContainerStream from "../stream";
import { ExecDTO } from "../../exec/dto";
import { Button } from "../../../global/components/_common/button";
import { _CN } from "../../../global/utils/cn";
import {
  detectLanguage,
  escapeHtml,
  hasBinaryContent,
  highlightCode,
  isLikelyBinaryFile,
} from "../utils/highlight";

const MAX_PREVIEW_BYTES = 262144; // 256 KB cap keeps read-only preview responsive

interface SelectedFile {
  path: string;
  name: string;
  size: string;
  modifiedDate: string;
  kind: string;
}

interface FileTreeRowProps {
  item: ExecDTO;
  parentPath: string;
  containerId: string;
  level: number;
  compact?: boolean;
  selectedPath?: string;
  onSelectFile?: (file: SelectedFile) => void;
}

function extractExecId(res: any): string | undefined {
  return (
    res?.responseBody?.body?.Id ||
    res?.responseBody?.Id ||
    res?.body?.Id ||
    res?.data?.Id
  );
}

// Smart loader: tries Exec first (ls -la); falls back to Archive stream if distroless/failed
function fetchDirectory(
  containerId: string,
  path: string,
  onItem: (item: ExecDTO) => void,
  onDone: () => void
): () => void {
  let isClosed = false;
  let hasItems = false;
  let activeEs: EventSource | null = null;

  const closeActive = () => {
    if (activeEs) {
      activeEs.onmessage = null;
      activeEs.onerror = null;
      activeEs.close();
      activeEs = null;
    }
  };

  const startArchiveStream = () => {
    if (isClosed) return;
    try {
      const es = ContainerStream.streamFileSystem(containerId, path);
      activeEs = es;

      es.onmessage = (event) => {
        if (isClosed || !event?.data) return;
        try {
          const parsed = JSON.parse(event.data);
          if (parsed.event === "end" || parsed.status === "completed") {
            closeActive();
            onDone();
            return;
          }
          const name = parsed.name?.trim();
          if (!name || name === "." || name === ".." || name.includes("root root")) return;
          hasItems = true;
          onItem(parsed as ExecDTO);
        } catch { }
      };

      es.addEventListener("end", () => {
        closeActive();
        onDone();
      });

      es.onerror = () => {
        closeActive();
        onDone();
      };
    } catch {
      onDone();
    }
  };

  // 1. Try Exec first (ls -la)
  ExecAPI.createAnExecByContainerID(containerId, path)
    .then((res: any) => {
      if (isClosed) return;
      const execId = extractExecId(res);

      if (!execId) {
        startArchiveStream();
        return;
      }

      const es = ExecStreamAPI.createAnExec(execId);
      activeEs = es;

      es.onmessage = (event) => {
        if (isClosed || !event?.data) return;
        try {
          const parsed = JSON.parse(event.data);
          if (parsed.event === "end" || parsed.status === "completed") {
            closeActive();
            if (!hasItems) {
              // Exec returned nothing (e.g. distroless without ls) -> fallback to archive
              startArchiveStream();
            } else {
              onDone();
            }
            return;
          }
          const name = parsed.name?.trim();
          if (!name || name === "." || name === ".." || name.includes("root root")) return;
          hasItems = true;
          onItem(parsed as ExecDTO);
        } catch { }
      };

      es.addEventListener("end", () => {
        closeActive();
        if (!hasItems) {
          startArchiveStream();
        } else {
          onDone();
        }
      });

      es.onerror = () => {
        closeActive();
        if (!hasItems) {
          startArchiveStream();
        } else {
          onDone();
        }
      };
    })
    .catch(() => {
      if (!isClosed) {
        startArchiveStream();
      }
    });

  return () => {
    isClosed = true;
    closeActive();
  };
}

function normalizeExecLines(lines: string[]): string {
  if (lines.length === 0) return "";
  // Strip line-number prefix added by awk/cat -n so blank lines survive server frame trimming
  const hasLinePrefixes = lines.every((line) => /^\s*\d+\t/.test(line));
  const normalized = hasLinePrefixes
    ? lines.map((line) => line.replace(/^\s*\d+\t/, ""))
    : lines;
  return normalized.join("\n");
}

function fetchFileContent(
  containerId: string,
  path: string,
  onSuccess: (content: string, truncated: boolean) => void,
  onError: (message: string) => void
): () => void {
  let isClosed = false;
  let activeEs: EventSource | null = null;
  const stdoutLines: string[] = [];
  const stderrLines: string[] = [];

  const closeActive = () => {
    if (activeEs) {
      activeEs.onmessage = null;
      activeEs.onerror = null;
      activeEs.close();
      activeEs = null;
    }
  };

  const finish = () => {
    if (isClosed) return;
    isClosed = true;
    closeActive();

    if (stdoutLines.length === 0 && stderrLines.length > 0) {
      onError(stderrLines.join("\n"));
      return;
    }

    const content = normalizeExecLines(stdoutLines);
    if (hasBinaryContent(content)) {
      onError("Binary file cannot be previewed.");
      return;
    }

    const byteLength = new TextEncoder().encode(content).length;
    onSuccess(content, byteLength >= MAX_PREVIEW_BYTES - 128);
  };

  ExecAPI.readFileByContainerID(containerId, path, MAX_PREVIEW_BYTES)
    .then((res: any) => {
      if (isClosed) return;
      const execId = extractExecId(res);
      if (!execId) {
        onError("Unable to start file preview inside this container.");
        return;
      }

      const es = ExecStreamAPI.createAnExec(execId);
      activeEs = es;

      es.onmessage = (event) => {
        if (isClosed || !event?.data) return;
        try {
          const parsed = JSON.parse(event.data);
          if (parsed.event === "end" || parsed.status === "completed") {
            finish();
            return;
          }
          if (typeof parsed.message === "string") {
            if (parsed.stream === "stderr") {
              stderrLines.push(parsed.message);
            } else {
              stdoutLines.push(parsed.message);
            }
          }
        } catch {
          stdoutLines.push(String(event.data));
        }
      };

      es.addEventListener("end", finish);
      es.onerror = finish;
    })
    .catch(() => {
      if (!isClosed) {
        onError("Failed to read file from container (exec unavailable or distroless image).");
      }
    });

  return () => {
    isClosed = true;
    closeActive();
  };
}

function FileTreeRow(props: FileTreeRowProps) {
  const [isExpanded, setIsExpanded] = createSignal(false);
  const [isLoading, setIsLoading] = createSignal(false);
  const [children, setChildren] = createSignal<ExecDTO[]>([]);
  let cancelFetch: (() => void) | null = null;

  onCleanup(() => {
    cancelFetch?.();
  });

  const fullPath = () => {
    return props.parentPath === "/"
      ? `/${props.item.name}`
      : `${props.parentPath}/${props.item.name}`;
  };

  const isFolder = () => props.item.kind === "Folder";
  const isSelected = () => !isFolder() && props.selectedPath === fullPath();

  const handleRowClick = (e: MouseEvent) => {
    e.stopPropagation();

    if (!isFolder()) {
      props.onSelectFile?.({
        path: fullPath(),
        name: props.item.name,
        size: props.item.size || "-",
        modifiedDate: props.item.modified_date || "-",
        kind: props.item.kind || "File",
      });
      return;
    }

    if (isExpanded()) {
      setIsExpanded(false);
      return;
    }

    setIsExpanded(true);

    if (children().length > 0) {
      return;
    }

    setIsLoading(true);
    const accumulated: ExecDTO[] = [];
    cancelFetch?.();
    cancelFetch = fetchDirectory(
      props.containerId,
      fullPath(),
      (item) => {
        accumulated.push(item);
        setChildren([...accumulated]);
      },
      () => {
        setChildren([...accumulated]);
        setIsLoading(false);
      }
    );
  };

  const indentPx = () => props.level * (props.compact ? 14 : 18) + 8;

  return (
    <>
      <tr
        class={[
          "transition-colors select-none cursor-pointer",
          isSelected() ? "bg-[#1f232b] text-white" : "hover:bg-[#1a1b1f]",
        ]}
        onClick={handleRowClick}>
        <td
          class={[
            props.compact ? "py-1.5 pr-2" : "py-2 pr-4",
            "flex items-center gap-2 min-w-0",
          ]}
          style={{ "padding-left": `${indentPx()}px` }}>
          {/* Chevron or placeholder */}
          <span class="w-3.5 flex items-center justify-center shrink-0">
            <Show
              when={isFolder()}
              fallback={<span class="w-3.5 inline-block" />}>
              <Show
                when={!isLoading()}
                fallback={<Spinner size={10} />}>
                {isExpanded() ? (
                  <ChevronDownIcon size={12} color="#9ca3af" />
                ) : (
                  <ChevronRightIcon size={12} color="#6b7280" />
                )}
              </Show>
            </Show>
          </span>

          {/* Folder / File Icon */}
          <span class="shrink-0 flex items-center">
            <Show
              when={isFolder()}
              fallback={<FileIcon size={15} color={isSelected() ? "#60a5fa" : "#9ca3af"} />}>
              <FolderIcon size={15} color="#60a5fa" />
            </Show>
          </span>

          <span
            class={[
              "text-sm truncate",
              isFolder()
                ? "text-neutral-100 font-medium"
                : isSelected()
                  ? "text-white font-medium"
                  : "text-neutral-300",
            ]}
            title={props.item.name}>
            {props.item.name}
          </span>
        </td>

        <Show when={!props.compact}>
          <td class="py-2 pr-4 text-neutral-400 text-sm whitespace-nowrap">
            {props.item.modified_date || "-"}
          </td>
          <td class="py-2 pr-4 text-neutral-400 text-sm whitespace-nowrap">
            {props.item.size || "-"}
          </td>
          <td class="py-2 text-neutral-400 text-sm whitespace-nowrap">
            {props.item.kind || "-"}
          </td>
        </Show>
      </tr>

      {/* Recursive Children Rows */}
      <Show when={isExpanded()}>
        <Show
          when={!isLoading() || children().length > 0}
          fallback={
            <tr>
              <td
                colspan={props.compact ? 1 : 4}
                class="py-1 text-neutral-500 text-sm italic"
                style={{ "padding-left": `${(props.level + 1) * (props.compact ? 14 : 18) + 8}px` }}>
                Loading...
              </td>
            </tr>
          }>
          <For
            each={children()}
            fallback={
              <tr>
                <td
                  colspan={props.compact ? 1 : 4}
                  class="py-1 text-neutral-500 text-sm italic"
                  style={{ "padding-left": `${(props.level + 1) * (props.compact ? 14 : 18) + 8}px` }}>
                  Empty folder
                </td>
              </tr>
            }>
            {(child) => (
              <FileTreeRow
                item={child}
                parentPath={fullPath()}
                containerId={props.containerId}
                level={props.level + 1}
                compact={props.compact}
                selectedPath={props.selectedPath}
                onSelectFile={props.onSelectFile}
              />
            )}
          </For>
        </Show>
      </Show>
    </>
  );
}

interface FilePreviewPaneProps {
  file: SelectedFile | null;
  content: string;
  highlightedHtml: string;
  lang: string;
  langLabel: string;
  isLoading: boolean;
  error: string | null;
  isTruncated: boolean;
  onClose: () => void;
}

const DEFAULT_FONT_SIZE = 13;
const MIN_FONT_SIZE = 10;
const MAX_FONT_SIZE = 24;

function FilePreviewPane(props: FilePreviewPaneProps) {
  const [copied, setCopied] = createSignal(false);
  const [fontSize, setFontSize] = createSignal(DEFAULT_FONT_SIZE);
  const [codeEl, setCodeEl] = createSignal<HTMLElement | undefined>(undefined);
  let copyTimer: number | undefined;

  const lineHeight = () => Math.round(fontSize() * 1.75);
  const decreaseFontSize = () => setFontSize((size) => Math.max(MIN_FONT_SIZE, size - 1));
  const increaseFontSize = () => setFontSize((size) => Math.min(MAX_FONT_SIZE, size + 1));
  const resetFontSize = () => setFontSize(DEFAULT_FONT_SIZE);

  onCleanup(() => {
    if (copyTimer !== undefined) window.clearTimeout(copyTimer);
  });

  createEffect(
    () => [codeEl(), props.highlightedHtml] as const,
    ([el, html]) => {
      if (el) {
        el.innerHTML = html;
      }
    }
  );

  const lineCount = createMemo(() => {
    if (!props.content) return 0;
    const normalized = props.content.endsWith("\n")
      ? props.content.slice(0, -1)
      : props.content;
    return normalized.length === 0 ? 1 : normalized.split("\n").length;
  });

  const handleCopy = async () => {
    if (!props.content) return;
    try {
      await navigator.clipboard.writeText(props.content);
      setCopied(true);
      if (copyTimer !== undefined) window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(() => setCopied(false), 1500);
    } catch { }
  };

  return (
    <div class="flex-1 min-w-0 flex flex-col bg-[#0d0e11] rounded-r overflow-hidden">
      <Show
        when={props.file}
        fallback={
          <div class="flex-1 flex flex-col items-center justify-center text-neutral-500 gap-2 p-6 text-center">
            <FileIcon size={24} color="#52525b" />
            <p class="text-sm text-neutral-400">Select a file from the tree to preview</p>
            <p class="text-xs text-neutral-600">Read-only preview with PrismJS syntax highlighting</p>
          </div>
        }>
        {(file) => (
          <>
            {/* Sticky file header */}
            <div class="flex items-center justify-between gap-3 px-3 py-2 border-b border-neutral-800 bg-[#121317] shrink-0">
              <div class="flex items-center gap-2 min-w-0">
                <FileIcon size={14} color="#60a5fa" />
                <span class="text-xs font-mono text-neutral-200 truncate" title={file().path}>
                  {file().path}
                </span>
                <span class="text-[11px] px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300 shrink-0">
                  {props.langLabel}
                </span>
                <span class="text-[11px] text-neutral-500 shrink-0">
                  {file().size}
                </span>
                <Show when={props.isTruncated}>
                  <span class="text-[11px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 shrink-0">
                    Truncated (256 KB)
                  </span>
                </Show>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                <div class="inline-flex items-center rounded-md border border-neutral-800 bg-[#16171c] overflow-hidden">
                  <Button
                    type="button"
                    aria-label="Decrease font size"
                    disabled={fontSize() <= MIN_FONT_SIZE}
                    onClick={decreaseFontSize}
                    class="px-2 py-1 text-xs font-medium rounded-none bg-transparent text-neutral-300 hover:bg-[#202229] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                    -
                  </Button>
                  <Button
                    type="button"
                    title="Reset font size"
                    onClick={resetFontSize}
                    class="px-2 py-1 text-[11px] font-mono rounded-none bg-transparent text-neutral-400 border-x border-neutral-800 hover:text-white transition-colors min-w-[42px]">
                    {fontSize()}px
                  </Button>
                  <Button
                    type="button"
                    aria-label="Increase font size"
                    disabled={fontSize() >= MAX_FONT_SIZE}
                    onClick={increaseFontSize}
                    class="px-2 py-1 text-xs font-medium rounded-none bg-transparent text-neutral-300 hover:bg-[#202229] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                    +
                  </Button>
                </div>
                <Show when={!props.isLoading && !props.error && props.content.length > 0}>
                  <Button
                    type="button"
                    onClick={handleCopy}
                    class={_CN(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium border transition-all duration-150",
                      copied()
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                        : "border-neutral-700/80 bg-[#18191e] text-neutral-300 hover:border-neutral-600 hover:bg-[#202229] hover:text-white"
                    )}>
                    <CopyIcon size={12} color="currentColor" />
                    <span>{copied() ? "Copied" : "Copy"}</span>
                  </Button>
                </Show>
                <Button
                  type="button"
                  onClick={props.onClose}
                  class="inline-flex items-center gap-1 rounded-md border border-neutral-800 bg-[#16171c] px-2.5 py-1 text-xs font-medium text-neutral-400 hover:border-neutral-600 hover:bg-[#1e2026] hover:text-white transition-all duration-150">
                  Close
                </Button>
              </div>
            </div>

            {/* Preview body */}
            <Show
              when={!props.isLoading}
              fallback={
                <div class="flex-1 flex items-center justify-center gap-2 text-neutral-400 text-sm">
                  <span class="w-3.5 h-3.5 border-2 border-neutral-500 border-t-transparent rounded-full animate-spin" />
                  <span>Loading file preview...</span>
                </div>
              }>
              <Show
                when={!props.error}
                fallback={
                  <div class="flex-1 flex items-center justify-center p-6 text-center">
                    <p class="text-sm text-neutral-400 max-w-md">{props.error}</p>
                  </div>
                }>
                <Show
                  when={props.content.length > 0}
                  fallback={
                    <div class="flex-1 flex items-center justify-center p-6 text-center">
                      <p class="text-sm text-neutral-500 italic">File is empty</p>
                    </div>
                  }>
                  <div
                    class="flex-1 overflow-auto font-mono code-preview-prism"
                    style={{
                      "font-size": `${fontSize()}px`,
                      "line-height": `${lineHeight()}px`,
                    }}>
                    <div class="flex min-w-max py-3">
                      <div
                        aria-hidden="true"
                        class="select-none text-right pr-3 pl-3 text-neutral-600 border-r border-neutral-800/80 sticky left-0 bg-[#0d0e11] z-10">
                        <For each={Array.from({ length: lineCount() }, (_, i) => i + 1)}>
                          {(lineNum) => <div>{lineNum}</div>}
                        </For>
                      </div>
                      <pre class="m-0 px-4 text-[#c0caf5] bg-transparent flex-1">
                        <code ref={setCodeEl} class={`language-${props.lang}`} />
                      </pre>
                    </div>
                  </div>
                </Show>
              </Show>
            </Show>
          </>
        )}
      </Show>
    </div>
  );
}

export default function ContainerFiles(props: any) {
  const [files, setFiles] = createSignal<ExecDTO[]>([]);
  const [isLoading, setIsLoading] = createSignal(true);

  const [isPreviewMode, setIsPreviewMode] = createSignal(false);
  const [selectedFile, setSelectedFile] = createSignal<SelectedFile | null>(null);
  const [fileContent, setFileContent] = createSignal("");
  const [highlightedHtml, setHighlightedHtml] = createSignal("");
  const [previewLang, setPreviewLang] = createSignal("plaintext");
  const [previewLangLabel, setPreviewLangLabel] = createSignal("Plain Text");
  const [isFileLoading, setIsFileLoading] = createSignal(false);
  const [fileError, setFileError] = createSignal<string | null>(null);
  const [isTruncated, setIsTruncated] = createSignal(false);

  let cancelFileRead: (() => void) | null = null;
  let previewRequestId = 0;

  onCleanup(() => {
    cancelFileRead?.();
  });

  createEffect(
    () => props?.params?.id,
    (id: string) => {
      if (!id) return;
      setFiles([]);
      setIsLoading(true);
      cancelFileRead?.();
      setSelectedFile(null);
      setFileContent("");
      setHighlightedHtml("");
      setFileError(null);

      const accumulated: ExecDTO[] = [];
      const cancel = fetchDirectory(
        id,
        "/",
        (item) => {
          accumulated.push(item);
          setFiles([...accumulated]);
        },
        () => {
          setFiles([...accumulated]);
          setIsLoading(false);
        }
      );

      // Cleanup
      return () => {
        cancel();
        setFiles([]);
      };
    }
  );

  const handleSelectFile = (file: SelectedFile) => {
    const containerId = props?.params?.id;
    if (!containerId) return;

    cancelFileRead?.();
    const reqId = ++previewRequestId;
    const langInfo = detectLanguage(file.name);

    setIsPreviewMode(true);
    setSelectedFile(file);
    setFileContent("");
    setHighlightedHtml("");
    setPreviewLang(langInfo.lang);
    setPreviewLangLabel(langInfo.label);
    setFileError(null);
    setIsTruncated(false);

    if (isLikelyBinaryFile(file.name)) {
      setIsFileLoading(false);
      setFileError("Binary file cannot be previewed.");
      return;
    }

    setIsFileLoading(true);
    cancelFileRead = fetchFileContent(
      containerId,
      file.path,
      async (content, truncated) => {
        if (reqId !== previewRequestId) return;
        setFileContent(content);
        setIsTruncated(truncated);
        setHighlightedHtml(escapeHtml(content));
        setIsFileLoading(false);

        const result = await highlightCode(content, file.name);
        if (reqId !== previewRequestId) return;
        setHighlightedHtml(result.html);
        setPreviewLang(result.lang);
        setPreviewLangLabel(result.label);
      },
      (errorMsg) => {
        if (reqId !== previewRequestId) return;
        setIsFileLoading(false);
        setFileError(errorMsg);
      }
    );
  };

  const togglePreviewMode = () => {
    const next = !isPreviewMode();
    setIsPreviewMode(next);
    if (!next) {
      cancelFileRead?.();
    }
  };

  return (
    <div class="rounded-md bg-[#0A0A0B] h-full overflow-y-auto">
      <div class="p-1">
        <SectionCard
          icon={<FilesIcon size={14} color="#FED703" />}
          title="Files"
          bodyClass="pt-0">
      <div class={["p-1", { "h-full": isPreviewMode() }]}>
        <div
          class={[
            "rounded bg-[#151619] p-3",
            isPreviewMode() ? "h-full flex flex-col" : "h-fit",
          ]}>
          <div class="flex items-center justify-between border-b-[0.03px] pb-3 border-neutral-700 shrink-0">
            <div class="flex items-center justify-start gap-3">
              <FilesIcon size={14} color="#FED703" />
              <span class="text-md font-medium">Files</span>
            </div>
            <Button
              type="button"
              onClick={togglePreviewMode}
              class={_CN(
                "inline-flex items-center gap-1.5 rounded border px-2 py-1 text-xs font-medium transition-all duration-150 active:scale-[0.98]",
                isPreviewMode()
                  ? "border-red-500/45 bg-red-500/12 text-red-300 shadow-[0_0_12px_rgba(239,68,68,0.14)] hover:bg-red-500/20 hover:border-red-400/70"
                  : "border-gray-500/45 bg-gray-500/12 text-gray-300 shadow-[0_0_12px_rgba(16,185,129,0.12)] hover:bg-emerald-500/20 hover:border-emerald-400/70"
              )}>
              <EyeIcon size={13} color="currentColor" />
              <span>{isPreviewMode() ? "Exit" : "Preview"}</span>
              <Show when={isPreviewMode()}>
                <span class="w-1.5 h-1.5 rounded-full bg-red-400 shrink-0" />
              </Show>
            </Button>
          </div>
          <Show
            when={!isLoading()}
            fallback={
              <p class="text-sm text-gray-500 py-4 text-center">Loading files...</p>
            }>
            <Show
              when={files().length > 0}
              fallback={
                <p class="text-sm text-gray-500 py-4 text-center">No files found</p>
              }>
              <Show
                when={isPreviewMode()}
                fallback={
                  <div class="overflow-x-auto pt-2">
                    <table class="w-full text-sm text-gray-200">
                      <tbody>
                        <For each={files()}>
                          {(item) => (
                            <FileTreeRow
                              item={item}
                              parentPath="/"
                              containerId={props?.params?.id}
                              level={0}
                              onSelectFile={handleSelectFile}
                            />
                          )}
                        </For>
                      </tbody>
                    </table>
                  </div>
                }>
                <div class="flex-1 min-h-0 flex flex-col md:flex-row mt-2 border border-neutral-800/80 rounded overflow-hidden">
                  {/* Left Pane (~30%): Compact File Tree */}
                  <div class="w-full md:w-[30%] md:min-w-[220px] md:max-w-[340px] max-h-60 md:max-h-none border-b md:border-b-0 md:border-r border-neutral-800/80 overflow-y-auto bg-[#151619]">
                    <table class="w-full table-fixed text-sm text-gray-200">
                      <tbody>
                        <For each={files()}>
                          {(item) => (
                            <FileTreeRow
                              item={item}
                              parentPath="/"
                              containerId={props?.params?.id}
                              level={0}
                              compact
                              selectedPath={selectedFile()?.path}
                              onSelectFile={handleSelectFile}
                            />
                          )}
                        </For>
                      </tbody>
                    </table>
                  </div>

                  {/* Right Pane (~70%): Read-only PrismJS Code Preview */}
                  <FilePreviewPane
                    file={selectedFile()}
                    content={fileContent()}
                    highlightedHtml={highlightedHtml()}
                    lang={previewLang()}
                    langLabel={previewLangLabel()}
                    isLoading={isFileLoading()}
                    error={fileError()}
                    isTruncated={isTruncated()}
                    onClose={() => setIsPreviewMode(false)}
                  />
                </div>
              </Show>
            </Show>
          </Show>
        </SectionCard>
      </div>
    </div>
  );
}
