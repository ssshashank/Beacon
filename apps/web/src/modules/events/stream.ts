import { BASE_URL } from "../../global/constants/network";
import createEvent from "../../global/reactivity/createEvent";

export type DockerEventListener = (data: any) => void;

const listeners = new Set<DockerEventListener>();
let activeSource: EventSource | null = null;
let currentHostId: string | undefined;

function buildStreamEndpoint(hostId?: string): string {
  if (!hostId) return "/events/streamEvents";
  return `/events/streamEvents?host=${encodeURIComponent(hostId)}`;
}

function closeEventSource() {
  if (activeSource) {
    activeSource.onmessage = null;
    activeSource.onerror = null;
    activeSource.close();
    activeSource = null;
  }
}

function ensureEventSource() {
  if (activeSource || typeof EventSource === "undefined") return;

  const es = createEvent(BASE_URL, buildStreamEndpoint(currentHostId));
  activeSource = es;

  es.onmessage = (event) => {
    if (!event?.data) return;
    try {
      const data = JSON.parse(event.data);
      for (const listener of listeners) {
        listener(data);
      }
    } catch (err) {
      console.error("Error processing docker event:", err);
    }
  };

  es.onerror = () => {
    es.close();
    if (activeSource === es) {
      activeSource = null;
    }
  };
}

const EventStream = {
  // Keeps a single shared SSE connection open for the active layout session.
  connectDockerEvents: () => {
    ensureEventSource();
    return () => {
      if (listeners.size === 0) {
        closeEventSource();
      }
    };
  },

  // Reconnects the shared SSE stream when active Docker host changes.
  reconnectDockerEvents: (hostId?: string) => {
    currentHostId = hostId;
    closeEventSource();
    ensureEventSource();
  },

  // Registers a listener on the shared SSE stream without opening a new connection.
  subscribeDockerEvents: (listener: DockerEventListener) => {
    listeners.add(listener);
    ensureEventSource();
    return () => {
      listeners.delete(listener);
    };
  },
};

export default EventStream;
