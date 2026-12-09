import { createForm } from "@formisch/solid/v2";
import * as v from "valibot";
import type { HostConnectionConfig, HostItem } from "./types";

export const ConnectionTypeSchema = v.picklist(["unix", "ssh", "tcp"]);
export const SshAuthTypeSchema = v.picklist(["password", "key"]);
export const SshKeyModeSchema = v.picklist(["path", "pem"]);
export const TlsInputModeSchema = v.picklist(["path", "pem"]);

const HostBaseSchema = v.object({
  isEditing: v.boolean(),

  // Common fields
  hostName: v.pipe(
    v.string(),
    v.trim(),
    v.nonEmpty("Host Name / Label is required.")
  ),
  connectionType: ConnectionTypeSchema,
  apiVersion: v.pipe(v.string(), v.trim()),
  autoDetectApiVersion: v.boolean(),

  // Option A: Unix Socket
  socketPath: v.pipe(v.string(), v.trim()),

  // Option B: SSH (Remote Socket)
  sshHost: v.pipe(v.string(), v.trim()),
  sshPort: v.pipe(v.string(), v.trim()),
  sshUsername: v.pipe(v.string(), v.trim()),
  sshAuthType: SshAuthTypeSchema,
  sshKeyMode: SshKeyModeSchema,
  sshKeyPath: v.pipe(v.string(), v.trim()),
  sshKeyPem: v.pipe(v.string(), v.trim()),
  sshPassword: v.string(),
  remoteSocketPath: v.pipe(v.string(), v.trim()),

  // Option C: TCP / TLS
  dockerUrl: v.pipe(v.string(), v.trim()),
  tlsEnabled: v.boolean(),
  tlsInputMode: TlsInputModeSchema,
  caCert: v.pipe(v.string(), v.trim()),
  clientCert: v.pipe(v.string(), v.trim()),
  clientKey: v.pipe(v.string(), v.trim()),
});

export const AddHostSchema = v.pipe(
  HostBaseSchema,
  // Common optional API version format check
  v.forward(
    v.check(
      (input) =>
        input.autoDetectApiVersion ||
        input.apiVersion === "" ||
        /^v?\d+\.\d+$/.test(input.apiVersion),
      "Use format like v1.51."
    ),
    ["apiVersion"]
  ),
  // Option A: Unix Socket
  v.forward(
    v.check(
      (input) =>
        input.connectionType !== "unix" ||
        input.socketPath.replace(/^unix:\/\//, "").trim().length > 0,
      "Unix socket path is required."
    ),
    ["socketPath"]
  ),
  // Option B: SSH (Remote Socket)
  v.forward(
    v.check(
      (input) => input.connectionType !== "ssh" || input.sshHost.length > 0,
      "SSH Host / IP is required."
    ),
    ["sshHost"]
  ),
  v.forward(
    v.check((input) => {
      if (input.connectionType !== "ssh") return true;
      if (!/^\d+$/.test(input.sshPort)) return false;
      const port = Number(input.sshPort);
      return port >= 1 && port <= 65535;
    }, "SSH Port must be between 1 and 65535."),
    ["sshPort"]
  ),
  v.forward(
    v.check(
      (input) => input.connectionType !== "ssh" || input.sshUsername.length > 0,
      "SSH Username is required."
    ),
    ["sshUsername"]
  ),
  v.forward(
    v.check(
      (input) =>
        input.connectionType !== "ssh" ||
        input.sshAuthType !== "key" ||
        input.sshKeyMode !== "path" ||
        input.isEditing ||
        input.sshKeyPath.length > 0,
      "SSH Private Key path is required."
    ),
    ["sshKeyPath"]
  ),
  v.forward(
    v.check(
      (input) =>
        input.connectionType !== "ssh" ||
        input.sshAuthType !== "key" ||
        input.sshKeyMode !== "pem" ||
        input.isEditing ||
        input.sshKeyPem.length > 0,
      "Paste your SSH Private Key (PEM)."
    ),
    ["sshKeyPem"]
  ),
  v.forward(
    v.check(
      (input) =>
        input.connectionType !== "ssh" ||
        input.sshAuthType !== "password" ||
        input.isEditing ||
        input.sshPassword.length > 0,
      "SSH Password is required."
    ),
    ["sshPassword"]
  ),
  v.forward(
    v.check(
      (input) =>
        input.connectionType !== "ssh" || input.remoteSocketPath.length > 0,
      "Remote socket path is required."
    ),
    ["remoteSocketPath"]
  ),
  // Option C: TCP / TLS
  v.forward(
    v.check(
      (input) => input.connectionType !== "tcp" || input.dockerUrl.length > 0,
      "Docker URL is required."
    ),
    ["dockerUrl"]
  ),
  v.forward(
    v.check(
      (input) =>
        input.connectionType !== "tcp" ||
        !input.tlsEnabled ||
        input.isEditing ||
        input.caCert.length > 0,
      "CA Cert is required when TLS is enabled."
    ),
    ["caCert"]
  ),
  v.forward(
    v.check(
      (input) =>
        input.connectionType !== "tcp" ||
        !input.tlsEnabled ||
        input.isEditing ||
        input.clientCert.length > 0,
      "Client Cert is required when TLS is enabled."
    ),
    ["clientCert"]
  ),
  v.forward(
    v.check(
      (input) =>
        input.connectionType !== "tcp" ||
        !input.tlsEnabled ||
        input.isEditing ||
        input.clientKey.length > 0,
      "Client Key is required when TLS is enabled."
    ),
    ["clientKey"]
  )
);

export type AddHostFormInput = v.InferInput<typeof AddHostSchema>;
export type AddHostFormOutput = v.InferOutput<typeof AddHostSchema>;

export const ADD_HOST_INITIAL_INPUT: AddHostFormInput = {
  isEditing: false,
  hostName: "",
  connectionType: "unix",
  apiVersion: "v1.51",
  autoDetectApiVersion: false,
  socketPath: "/var/run/docker.sock",
  sshHost: "",
  sshPort: "22",
  sshUsername: "root",
  sshAuthType: "password",
  sshKeyMode: "path",
  sshKeyPath: "~/.ssh/id_ed25519",
  sshKeyPem: "",
  sshPassword: "",
  remoteSocketPath: "/var/run/docker.sock",
  dockerUrl: "",
  tlsEnabled: false,
  tlsInputMode: "path",
  caCert: "",
  clientCert: "",
  clientKey: "",
};

export function hostItemToFormInput(host: HostItem): AddHostFormInput {
  const base: AddHostFormInput = {
    ...ADD_HOST_INITIAL_INPUT,
    isEditing: true,
    hostName: host.name,
    connectionType: host.connectionType ?? "unix",
    apiVersion: host.apiVersion ?? "v1.51",
    autoDetectApiVersion: Boolean(host.autoDetectApiVersion),
  };

  if (host.config?.type === "unix") {
    base.connectionType = "unix";
    base.socketPath = host.config.unix.socketPath;
  } else if (host.config?.type === "ssh") {
    base.connectionType = "ssh";
    base.sshHost = host.config.ssh.host;
    base.sshPort = String(host.config.ssh.port || 22);
    base.sshUsername = host.config.ssh.username || "root";
    base.sshAuthType = host.config.ssh.authType || "password";
    base.sshKeyMode = host.config.ssh.keyMode ?? "path";
    base.sshKeyPath = host.config.ssh.privateKeyPath ?? "";
    base.sshKeyPem = "";
    base.sshPassword = "";
    base.remoteSocketPath = host.config.ssh.remoteSocketPath || "/var/run/docker.sock";
  } else if (host.config?.type === "tcp") {
    base.connectionType = "tcp";
    base.dockerUrl = host.config.tcp.dockerUrl;
    base.tlsEnabled = Boolean(host.config.tcp.tlsEnabled);
  } else if (host.endpoint.startsWith("unix://")) {
    base.connectionType = "unix";
    base.socketPath = host.endpoint.replace(/^unix:\/\//, "");
  } else if (host.endpoint.startsWith("tcp://") || host.endpoint.startsWith("http")) {
    base.connectionType = "tcp";
    base.dockerUrl = host.endpoint;
    base.tlsEnabled = host.endpoint.startsWith("https://");
  }

  return base;
}

export function createAddHostForm() {
  return createForm({
    schema: AddHostSchema,
    initialInput: ADD_HOST_INITIAL_INPUT,
    validate: "submit",
    revalidate: "input",
  });
}

export function buildHostEndpoint(values: Partial<AddHostFormInput>): string {
  const kind = values.connectionType ?? "unix";

  if (kind === "unix") {
    const raw = (values.socketPath ?? "").trim();
    if (!raw) return "unix:///var/run/docker.sock";
    return raw.startsWith("unix://") ? raw : `unix://${raw}`;
  }

  if (kind === "ssh") {
    const host = (values.sshHost ?? "").trim() || "remote-host";
    const user = (values.sshUsername ?? "").trim();
    const port = Number.parseInt((values.sshPort ?? "").trim(), 10) || 22;
    const remoteSock = (values.remoteSocketPath ?? "").trim() || "/var/run/docker.sock";
    const auth = user ? `${user}@${host}` : host;
    const portSuffix = port === 22 ? "" : `:${port}`;
    const sockSuffix = remoteSock === "/var/run/docker.sock" ? "" : remoteSock;
    return `ssh://${auth}${portSuffix}${sockSuffix}`;
  }

  const raw = (values.dockerUrl ?? "").trim();
  const tls = Boolean(values.tlsEnabled);
  if (!raw) {
    return tls ? "https://192.168.1.50:2376" : "tcp://192.168.1.50:2375";
  }
  if (raw.startsWith("tcp://") || raw.startsWith("http://") || raw.startsWith("https://")) {
    return raw.replace(/\/+$/, "");
  }
  return `${tls ? "https" : "tcp"}://${raw.replace(/\/+$/, "")}`;
}

export function toHostItemPayload(values: AddHostFormOutput): Omit<HostItem, "id"> {
  const endpoint = buildHostEndpoint(values);
  let config: HostConnectionConfig;

  if (values.connectionType === "unix") {
    config = {
      type: "unix",
      unix: {
        socketPath: values.socketPath.replace(/^unix:\/\//, "").trim(),
      },
    };
  } else if (values.connectionType === "ssh") {
    const port = Number.parseInt(values.sshPort, 10) || 22;
    config = {
      type: "ssh",
      ssh: {
        host: values.sshHost,
        port,
        username: values.sshUsername,
        authType: values.sshAuthType,
        keyMode: values.sshAuthType === "key" ? values.sshKeyMode : undefined,
        privateKeyPath:
          values.sshAuthType === "key" &&
          values.sshKeyMode === "path" &&
          values.sshKeyPath.length > 0
            ? values.sshKeyPath
            : undefined,
        privateKeyPem:
          values.sshAuthType === "key" &&
          values.sshKeyMode === "pem" &&
          values.sshKeyPem.length > 0
            ? values.sshKeyPem
            : undefined,
        password:
          values.sshAuthType === "password" && values.sshPassword.length > 0
            ? values.sshPassword
            : undefined,
        remoteSocketPath: values.remoteSocketPath,
      },
    };
  } else {
    config = {
      type: "tcp",
      tcp: {
        dockerUrl: endpoint,
        tlsEnabled: values.tlsEnabled,
        tlsInputMode: values.tlsEnabled ? values.tlsInputMode : undefined,
        caCert: values.tlsEnabled && values.caCert.length > 0 ? values.caCert : undefined,
        clientCert:
          values.tlsEnabled && values.clientCert.length > 0 ? values.clientCert : undefined,
        clientKey:
          values.tlsEnabled && values.clientKey.length > 0 ? values.clientKey : undefined,
      },
    };
  }

  const resolvedApiVersion = values.autoDetectApiVersion
    ? undefined
    : values.apiVersion || "v1.51";

  return {
    name: values.hostName,
    endpoint,
    connectionType: values.connectionType,
    apiVersion: resolvedApiVersion,
    autoDetectApiVersion: values.autoDetectApiVersion,
    config,
  };
}
