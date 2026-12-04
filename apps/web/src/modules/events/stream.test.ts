import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockCreateEvent = vi.fn();

vi.mock("../../global/reactivity/createEvent", () => ({
  default: (...args: unknown[]) => mockCreateEvent(...args),
}));

describe("EventStream singleton connection", () => {
  beforeEach(() => {
    vi.resetModules();
    mockCreateEvent.mockReset();
    vi.stubGlobal("EventSource", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens only one EventSource across layout connect and multiple panel subscribers", async () => {
    const fakeEs = {
      onmessage: null as ((e: MessageEvent) => void) | null,
      onerror: null as (() => void) | null,
      close: vi.fn(),
    };
    mockCreateEvent.mockReturnValue(fakeEs);

    const { default: EventStream } = await import("./stream");
    const disconnect = EventStream.connectDockerEvents();

    const listenerA = vi.fn();
    const listenerB = vi.fn();
    const unsubA = EventStream.subscribeDockerEvents(listenerA);
    const unsubB = EventStream.subscribeDockerEvents(listenerB);

    expect(mockCreateEvent).toHaveBeenCalledTimes(1);

    fakeEs.onmessage?.({
      data: JSON.stringify({ Type: "container", Action: "destroy", id: "abc" }),
    } as MessageEvent);

    expect(listenerA).toHaveBeenCalledWith({ Type: "container", Action: "destroy", id: "abc" });
    expect(listenerB).toHaveBeenCalledWith({ Type: "container", Action: "destroy", id: "abc" });

    unsubA();
    unsubB();
    disconnect();
    expect(fakeEs.close).toHaveBeenCalledTimes(1);
  });
});
