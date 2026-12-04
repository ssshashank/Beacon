import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import ContainerLogs, { formatLogTimestamp, LogTimestampMode, parseLogLine } from "./containerLogs";

const mockStreamContainerLogs = vi.fn();

vi.mock("../stream", () => ({
  default: {
    streamContainerLogs: (id: string) => mockStreamContainerLogs(id),
  },
}));

describe("containerLogs timestamp formatting", () => {
  beforeEach(() => {
    mockStreamContainerLogs.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("formats actual timestamps without local timezone conversion", () => {
    const raw = "2026-12-03T07:34:39.906735579Z";
    expect(formatLogTimestamp(raw, "actual")).toBe("03/12/2026 07:34:39");
  });

  it("parses docker RFC3339 timestamps and message body", () => {
    const parsed = parseLogLine(
      "2026-12-03T07:34:39.906735579Z 2026-12-03T07:34:39.906735579+00:00 [INFO] hello",
      "stdout"
    );
    expect(parsed.rawTimestamp).toBe("2026-12-03T07:34:39.906735579Z");
    expect(parsed.message).toBe("2026-12-03T07:34:39.906735579+00:00 [INFO] hello");
    expect(parsed.level).toBe("info");
  });

  it("updates rendered log timestamps reactively when timestampMode toggles", async () => {
    const handlers: { onmessage: ((event: { data: string }) => void) | null } = {
      onmessage: null,
    };

    mockStreamContainerLogs.mockReturnValue({
      set onmessage(fn: ((event: { data: string }) => void) | null) {
        handlers.onmessage = fn;
      },
      get onmessage() {
        return handlers.onmessage;
      },
      set onerror(_fn: (() => void) | null) {},
      close: vi.fn(),
    });

    const [mode, setMode] = createSignal<LogTimestampMode>("local");

    const { getByText } = render(() => (
      <div>
        <button type="button" onClick={() => setMode("actual")}>
          Actual
        </button>
        <ContainerLogs params={{ id: "container-1" }} timestampMode={mode()} />
      </div>
    ));

    await waitFor(() => {
      expect(mockStreamContainerLogs).toHaveBeenCalledWith("container-1");
      expect(handlers.onmessage).not.toBeNull();
    });

    handlers.onmessage?.({
      data: JSON.stringify({
        stream: "stdout",
        message: "2026-12-03T07:34:39.906735579Z [INFO] started",
      }),
    });

    const expectedLocal = formatLogTimestamp("2026-12-03T07:34:39.906735579Z", "local");
    await waitFor(() => {
      expect(getByText(expectedLocal)).toBeInTheDocument();
    });

    fireEvent.click(getByText("Actual"));
    await waitFor(() => {
      expect(getByText("03/12/2026 07:34:39")).toBeInTheDocument();
    });
  });
});
