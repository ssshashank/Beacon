import type { HttpResponse } from "../../global/constants/network";
import { ApiFactory } from "../../global/services/http";
import type {
  BackendHostKind,
  HostConnectionConfig,
  HostItem,
  HostSummaryDTO,
  ServerHealthDTO,
} from "./types";

interface BackendResponseBody<T> {
  status: number;
  success: boolean;
  body: T | null;
  error?: {
    code: string;
    message: string;
  } | null;
}

export interface SaveHostPayload {
  id?: string;
  name?: string;
  uri?: string;
  kind?: BackendHostKind;
  apiVersion?: string;
  autoDetectApiVersion?: boolean;
  activate?: boolean;
  save?: boolean;
}

function unwrapResponse<T>(res: HttpResponse, fallbackMessage: string): T {
  const body = res?.responseBody as BackendResponseBody<T> | undefined;
  if (!body || body.success === false || body.body === null || body.body === undefined) {
    throw new Error(body?.error?.message || fallbackMessage);
  }
  return body.body;
}

export function mapSummaryToHostItem(summary: HostSummaryDTO): HostItem {
  let connectionType: HostItem["connectionType"] = "unix";
  let config: HostConnectionConfig;

  if (summary.kind.type === "ssh_tunnel") {
    connectionType = "ssh";
    const hasIdentityFile = Boolean(summary.kind.identity_file?.trim());
    config = {
      type: "ssh",
      ssh: {
        host: summary.kind.host,
        port: summary.kind.port,
        username: summary.kind.user ?? "root",
        authType: hasIdentityFile ? "key" : "password",
        keyMode: "path",
        privateKeyPath: summary.kind.identity_file ?? undefined,
        remoteSocketPath: summary.kind.remote_socket_path || "/var/run/docker.sock",
      },
    };
  } else if (summary.kind.type === "tcp") {
    connectionType = "tcp";
    config = {
      type: "tcp",
      tcp: {
        dockerUrl: summary.kind.endpoint,
        tlsEnabled: Boolean(summary.kind.tls_enabled),
      },
    };
  } else {
    config = {
      type: "unix",
      unix: {
        socketPath: summary.kind.path,
      },
    };
  }

  return {
    id: summary.id,
    name: summary.name,
    endpoint: summary.uri,
    connectionType,
    apiVersion: summary.api_version ?? summary.detected_api_version ?? undefined,
    autoDetectApiVersion: summary.auto_detect_api_version,
    config,
    active: summary.active,
    saved: summary.saved,
    available: summary.available,
    dockerVersion: summary.docker_version,
    error: summary.error,
  };
}

export function toBackendHostPayload(
  host: Omit<HostItem, "id">,
  options?: { id?: string; activate?: boolean; save?: boolean }
): SaveHostPayload {
  let kind: BackendHostKind | undefined;

  if (host.config?.type === "unix") {
    kind = {
      type: "unix_socket",
      path: host.config.unix.socketPath,
    };
  } else if (host.config?.type === "ssh") {
    kind = {
      type: "ssh_tunnel",
      host: host.config.ssh.host,
      port: host.config.ssh.port,
      user: host.config.ssh.username,
      remote_socket_path: host.config.ssh.remoteSocketPath,
      identity_file: host.config.ssh.privateKeyPath,
      private_key_pem: host.config.ssh.privateKeyPem,
      password: host.config.ssh.password,
    };
  } else if (host.config?.type === "tcp") {
    kind = {
      type: "tcp",
      endpoint: host.config.tcp.dockerUrl,
      tls_enabled: host.config.tcp.tlsEnabled,
      ca_cert: host.config.tcp.caCert,
      client_cert: host.config.tcp.clientCert,
      client_key: host.config.tcp.clientKey,
    };
  }

  return {
    ...(options?.id ? { id: options.id } : {}),
    name: host.name,
    uri: host.endpoint,
    kind,
    apiVersion: host.apiVersion,
    autoDetectApiVersion: Boolean(host.autoDetectApiVersion),
    activate: options?.activate ?? true,
    save: options?.save ?? true,
  };
}

const HostAPI = {
  listHosts: async (): Promise<HostSummaryDTO[]> => {
    const res = await ApiFactory.get<HttpResponse>("/hosts");
    return unwrapResponse<HostSummaryDTO[]>(res, "Failed to fetch hosts");
  },

  saveHost: async (payload: SaveHostPayload): Promise<HostSummaryDTO> => {
    const res = await ApiFactory.post<HttpResponse>("/hosts", payload);
    return unwrapResponse<HostSummaryDTO>(res, "Failed to save host");
  },

  connectHost: async (payload: SaveHostPayload): Promise<HostSummaryDTO> => {
    const res = await ApiFactory.post<HttpResponse>("/hosts/connect", payload);
    return unwrapResponse<HostSummaryDTO>(res, "Failed to connect to host");
  },

  activateHost: async (id: string): Promise<HostSummaryDTO> => {
    const res = await ApiFactory.post<HttpResponse>(`/hosts/${encodeURIComponent(id)}/activate`);
    return unwrapResponse<HostSummaryDTO>(res, "Failed to switch active host");
  },

  deleteHost: async (id: string): Promise<void> => {
    const res = await ApiFactory.delete<HttpResponse>(`/hosts/${encodeURIComponent(id)}`);
    unwrapResponse(res, "Failed to delete host");
  },

  getHealth: async (): Promise<ServerHealthDTO> => {
    const res = await ApiFactory.get<HttpResponse>("/health");
    return (res?.responseBody ?? res) as ServerHealthDTO;
  },
};

export default HostAPI;
