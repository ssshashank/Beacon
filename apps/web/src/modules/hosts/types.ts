export type HostConnectionType = "unix" | "ssh" | "tcp";

export type SshAuthType = "key" | "password";

export type SshKeyMode = "path" | "pem";

export type TlsInputMode = "path" | "pem";

export interface UnixHostConfig {
  socketPath: string;
}

export interface SshHostConfig {
  host: string;
  port: number;
  username: string;
  authType: SshAuthType;
  keyMode?: SshKeyMode;
  privateKeyPath?: string;
  privateKeyPem?: string;
  password?: string;
  remoteSocketPath: string;
}

export interface TcpHostConfig {
  dockerUrl: string;
  tlsEnabled: boolean;
  tlsInputMode?: TlsInputMode;
  caCert?: string;
  clientCert?: string;
  clientKey?: string;
}

export type HostConnectionConfig =
  | { type: "unix"; unix: UnixHostConfig }
  | { type: "ssh"; ssh: SshHostConfig }
  | { type: "tcp"; tcp: TcpHostConfig };

export interface HostItem {
  id: string;
  name: string;
  endpoint: string;
  connectionType?: HostConnectionType;
  apiVersion?: string;
  autoDetectApiVersion?: boolean;
  config?: HostConnectionConfig;
  active?: boolean;
  saved?: boolean;
  available?: boolean;
  dockerVersion?: string | null;
  error?: string | null;
}

export type BackendHostKind =
  | { type: "unix_socket"; path: string }
  | {
      type: "tcp";
      endpoint: string;
      tls_enabled?: boolean;
      ca_cert?: string;
      client_cert?: string;
      client_key?: string;
    }
  | {
      type: "ssh_tunnel";
      host: string;
      port: number;
      user?: string;
      remote_socket_path: string;
      identity_file?: string;
      private_key_pem?: string;
      password?: string;
    };

export interface ServerHealthDTO {
  status: string;
  service: string;
  version: string;
  active_host_id: string;
  active_host_available: boolean;
  hosts_total: number;
  hosts_available: number;
}

export interface HostSummaryDTO {
  id: string;
  name: string;
  uri: string;
  host_type: string;
  kind: BackendHostKind;
  api_version: string | null;
  auto_detect_api_version: boolean;
  active: boolean;
  saved: boolean;
  available: boolean;
  docker_version: string | null;
  detected_api_version: string | null;
  operating_system: string | null;
  error: string | null;
}
