import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@solidjs/testing-library";
import ContainersSidebarPanel from "./containersPanel";

const mockNavigate = vi.fn();
const mockRevalidate = vi.fn();
const mockDeleteContainer = vi.fn().mockResolvedValue({ responseBody: { status: "deleted" } });
const mockStartContainer = vi.fn().mockResolvedValue({ status: "started" });
const mockStopContainer = vi.fn().mockResolvedValue({ status: "stopped" });

let mockPathname = "/containers/51c5a7f5a236";
let dockerEventListener: ((data: any) => void) | null = null;

const sampleComposes = [
  {
    id: "intellifixbackend",
    label: "intellifixbackend",
    status: "running",
    containers: [
      {
        id: "51c5a7f5a23639a9d9bc34719bd3c3e64f88e48ba89df90ba870140a98010d48",
        name: "intellifix-app",
        image: "intellifixbackend-app",
        status: "running",
        ports: [],
      },
      {
        id: "9999999999990000000000000000000000000000000000000000000000000000",
        name: "intellifix-redis",
        image: "redis:7-alpine",
        status: "running",
        ports: [],
      },
    ],
  },
];

vi.mock("@solidjs/router", () => ({
  revalidate: (...args: unknown[]) => mockRevalidate(...args),
  useLocation: () => ({
    get pathname() {
      return mockPathname;
    },
  }),
  useNavigate: () => mockNavigate,
}));

vi.mock("../queries", () => {
  const listContainersQuery = Object.assign(() => sampleComposes, { key: "listContainers" });
  const inspectContainerByIDQuery = Object.assign(() => null, {
    keyFor: (id: string) => `inspectContainer(${JSON.stringify([id])})`,
  });
  return {
    listContainersQuery,
    inspectContainerByIDQuery,
    startContainer: (...args: unknown[]) => mockStartContainer(...args),
    stopContainer: (...args: unknown[]) => mockStopContainer(...args),
  };
});

vi.mock("../api", () => ({
  default: {
    deleteContainer: (...args: unknown[]) => mockDeleteContainer(...args),
  },
}));

vi.mock("../../events/stream", () => ({
  default: {
    subscribeDockerEvents: (listener: (data: any) => void) => {
      dockerEventListener = listener;
      return () => {
        dockerEventListener = null;
      };
    },
  },
}));

describe("ContainersSidebarPanel deletion URL sync", () => {
  beforeEach(() => {
    mockPathname = "/containers/51c5a7f5a236";
    mockNavigate.mockReset();
    mockRevalidate.mockReset();
    mockDeleteContainer.mockClear();
    mockStartContainer.mockClear();
    mockStopContainer.mockClear();
    vi.stubGlobal("confirm", vi.fn(() => true));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("navigates to /containers and revalidates when deleting the currently viewed container", async () => {
    const { findAllByTitle } = render(() => <ContainersSidebarPanel label="Containers" />);
    const deleteButtons = await findAllByTitle("Delete container");

    await fireEvent.click(deleteButtons[0]);

    expect(mockDeleteContainer).toHaveBeenCalledWith(sampleComposes[0].containers[0].id);
    expect(mockRevalidate).toHaveBeenCalledWith("listContainers");
    expect(mockRevalidate).toHaveBeenCalledWith('inspectContainer(["51c5a7f5a236"])');
    expect(mockNavigate).toHaveBeenCalledWith("/containers", { replace: true });
  });

  it("does not navigate away when deleting a different container", async () => {
    const { findAllByTitle } = render(() => <ContainersSidebarPanel label="Containers" />);
    const deleteButtons = await findAllByTitle("Delete container");

    await fireEvent.click(deleteButtons[1]);

    expect(mockDeleteContainer).toHaveBeenCalledWith(sampleComposes[0].containers[1].id);
    expect(mockRevalidate).toHaveBeenCalledWith("listContainers");
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("navigates to /containers when deleting a compose group containing the active container", async () => {
    const { findByTitle } = render(() => <ContainersSidebarPanel label="Containers" />);
    const deleteGroupBtn = await findByTitle("Delete all in intellifixbackend");

    await fireEvent.click(deleteGroupBtn);

    expect(mockDeleteContainer).toHaveBeenCalledTimes(2);
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/containers", { replace: true });
    });
  });

  it("navigates to /containers when an SSE destroy event arrives for the active container", async () => {
    render(() => <ContainersSidebarPanel label="Containers" />);

    dockerEventListener?.({
      Type: "container",
      Action: "destroy",
      id: sampleComposes[0].containers[0].id,
    });

    expect(mockRevalidate).toHaveBeenCalledWith("listContainers");
    expect(mockRevalidate).toHaveBeenCalledWith('inspectContainer(["51c5a7f5a236"])');
    expect(mockNavigate).toHaveBeenCalledWith("/containers", { replace: true });
  });

  it("stops an active container and revalidates list and inspect queries", async () => {
    const { findAllByTitle } = render(() => <ContainersSidebarPanel label="Containers" />);
    const stopButtons = await findAllByTitle("Stop container");

    await fireEvent.click(stopButtons[0]);

    expect(mockStopContainer).toHaveBeenCalledWith(sampleComposes[0].containers[0].id);
    expect(mockRevalidate).toHaveBeenCalledWith("listContainers");
    expect(mockRevalidate).toHaveBeenCalledWith('inspectContainer(["51c5a7f5a236"])');
  });

  it("stops all running containers in a compose group", async () => {
    const { findByTitle } = render(() => <ContainersSidebarPanel label="Containers" />);
    const stopGroupBtn = await findByTitle("Stop all in intellifixbackend");

    await fireEvent.click(stopGroupBtn);

    await waitFor(() => {
      expect(mockStopContainer).toHaveBeenCalledTimes(2);
    });
    expect(mockRevalidate).toHaveBeenCalledWith("listContainers");
  });
});
