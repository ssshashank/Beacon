import { revalidate } from "@solidjs/router";
import { createSignal } from "solid-js";
import { listContainersQuery } from "../containers/queries";
import EventStream from "../events/stream";
import { listImagesQuery } from "../images/queries";
import { listNetworksQuery } from "../networks/queries";
import { listVolumesQuery } from "../volumes/queries";
import HostAPI, { mapSummaryToHostItem, toBackendHostPayload } from "./api";
import type { HostItem, ServerHealthDTO } from "./types";

const DEFAULT_HOSTS: HostItem[] = [
  {
    id: "local",
    name: "Local Docker",
    endpoint: "unix:///var/run/docker.sock",
    connectionType: "unix",
    apiVersion: "v1.51",
    config: {
      type: "unix",
      unix: { socketPath: "/var/run/docker.sock" },
    },
    active: true,
    saved: false,
  },
];

const [hostsStore, setHostsStore] = createSignal<HostItem[]>(DEFAULT_HOSTS);
const [activeHostIdStore, setActiveHostIdStore] = createSignal<string>(DEFAULT_HOSTS[0].id);
const [hostsLoaded, setHostsLoaded] = createSignal(false);
const [hostsLoading, setHostsLoading] = createSignal(false);
const [switchingHostLabel, setSwitchingHostLabel] = createSignal<string | null>(null);
const [serverHealth, setServerHealth] = createSignal<ServerHealthDTO | null>(null);

async function refreshServerHealth() {
  try {
    const health = await HostAPI.getHealth();
    if (health?.version) {
      setServerHealth(health);
    }
  } catch {
    // Keep last known version/health if probe temporarily fails
  }
}

function fetchActiveRoutePrimaryQuery(): Promise<unknown> {
  const pathname = typeof window !== "undefined" ? window.location.pathname : "";
  if (pathname.startsWith("/images")) {
    return Promise.resolve(listImagesQuery());
  }
  if (pathname.startsWith("/volumes")) {
    return Promise.resolve(listVolumesQuery());
  }
  if (pathname.startsWith("/networks")) {
    return Promise.resolve(listNetworksQuery());
  }
  return Promise.resolve(listContainersQuery());
}

async function refreshActiveHostResources(hostId: string) {
  EventStream.reconnectDockerEvents(hostId);
  revalidate([
    listContainersQuery.key,
    listImagesQuery.key,
    listNetworksQuery.key,
    listVolumesQuery.key,
  ]);
  await Promise.race([
    Promise.resolve(fetchActiveRoutePrimaryQuery()).catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, 10000)),
  ]);
  void refreshServerHealth();
}

export function useHostStore() {
  const loadHosts = async (force = false) => {
    if (hostsLoading() || (hostsLoaded() && !force)) return;
    setHostsLoading(true);
    try {
      const summaries = await HostAPI.listHosts();
      const mapped = summaries.map(mapSummaryToHostItem);
      if (mapped.length > 0) {
        setHostsStore(mapped);
        const active = mapped.find((h) => h.active) ?? mapped[0];
        if (active) {
          setActiveHostIdStore(active.id);
        }
      }
      setHostsLoaded(true);
      void refreshServerHealth();
    } catch (err) {
      console.error("Failed to load hosts from backend:", err);
    } finally {
      setHostsLoading(false);
    }
  };

  const addHost = async (host: Omit<HostItem, "id">): Promise<HostItem> => {
    const payload = toBackendHostPayload(host, { activate: true, save: true });
    const summary = await HostAPI.saveHost(payload);
    const created = mapSummaryToHostItem(summary);

    setHostsStore((prev) => {
      const filtered = prev.filter((item) => item.id !== created.id);
      return [...filtered.map((item) => ({ ...item, active: false })), created];
    });
    setActiveHostIdStore(created.id);
    await refreshActiveHostResources(created.id);
    return created;
  };

  const updateHost = async (id: string, host: Omit<HostItem, "id">): Promise<HostItem> => {
    const isActive = activeHostIdStore() === id;
    const payload = toBackendHostPayload(host, { id, activate: isActive, save: true });
    const summary = await HostAPI.saveHost(payload);
    const updated = mapSummaryToHostItem(summary);

    setHostsStore((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    if (updated.active) {
      setActiveHostIdStore(updated.id);
      await refreshActiveHostResources(updated.id);
    }
    return updated;
  };

  const selectHost = async (hostId: string) => {
    if (switchingHostLabel()) return;
    const target = hostsStore().find((h) => h.id === hostId);
    setSwitchingHostLabel(target ? `Switching to ${target.name}...` : "Switching host...");
    try {
      const summary = await HostAPI.activateHost(hostId);
      const activated = mapSummaryToHostItem(summary);

      setHostsStore((prev) =>
        prev.map((item) =>
          item.id === activated.id
            ? activated
            : { ...item, active: false }
        )
      );
      setActiveHostIdStore(activated.id);
      await refreshActiveHostResources(activated.id);
    } finally {
      setSwitchingHostLabel(null);
    }
  };

  const removeHost = async (hostId: string) => {
    const wasActive = activeHostIdStore() === hostId;
    if (wasActive) {
      setSwitchingHostLabel("Switching host...");
    }
    try {
      await HostAPI.deleteHost(hostId);
      setHostsLoaded(false);
      await loadHosts(true);
      await refreshActiveHostResources(activeHostIdStore());
    } finally {
      if (wasActive) {
        setSwitchingHostLabel(null);
      }
    }
  };

  return {
    hosts: hostsStore,
    activeHostId: activeHostIdStore,
    hostsLoading,
    switchingHostLabel,
    serverHealth,
    loadHosts,
    addHost,
    updateHost,
    selectHost,
    removeHost,
  };
}
