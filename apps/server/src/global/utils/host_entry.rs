use std::collections::BTreeSet;
use std::os::unix::fs::{FileTypeExt, PermissionsExt};
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use reqwest::{Certificate, Client, ClientBuilder, Identity};
use serde::Serialize;
use serde_json::Value;
use tokio::io::AsyncReadExt;

use crate::{
    config::host_registry::{HostEntry, HostRegistryConfig, Kind, TunnelGuard, expand_tilde},
    global::{
        config::{DOCKER_API_VERSION, UNIX_SOCKET_PATH},
        docker::DockerEndpoints,
        utils::id_gen::gen_id,
    },
};

#[derive(Debug, Clone, Serialize)]
pub struct HostPingResult {
    pub available: bool,
    pub docker_version: Option<String>,
    pub api_version: Option<String>,
    pub operating_system: Option<String>,
    pub error: Option<String>,
}

fn normalize_api_version(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return DOCKER_API_VERSION.clone();
    }
    if trimmed.starts_with('v') {
        trimmed.to_string()
    } else {
        format!("v{trimmed}")
    }
}

fn read_pem_bytes(input: &str, label: &str) -> Result<Vec<u8>, String> {
    let trimmed = input.trim();
    if trimmed.contains("-----BEGIN ") {
        return Ok(trimmed.as_bytes().to_vec());
    }
    let expanded = expand_tilde(trimmed);
    std::fs::read(&expanded).map_err(|e| format!("Failed to read {label} at '{expanded}': {e}"))
}

async fn detect_api_version(client: &Client, host_origin: &str) -> Option<String> {
    let url = format!("{host_origin}{}", DockerEndpoints::GET_SYSTEM_VERSION);
    let res = client
        .get(&url)
        .timeout(Duration::from_secs(3))
        .send()
        .await
        .ok()?;
    if !res.status().is_success() {
        return None;
    }
    let json = res.json::<Value>().await.ok()?;
    json.get("ApiVersion")
        .and_then(Value::as_str)
        .map(normalize_api_version)
}

fn build_client_pair(
    mut make_builder: impl FnMut() -> Result<ClientBuilder, String>,
) -> Result<(Client, Client), String> {
    let rest_client = make_builder()?
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(30))
        .pool_idle_timeout(Duration::from_secs(90))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))?;

    let stream_client = make_builder()?
        .connect_timeout(Duration::from_secs(10))
        .pool_idle_timeout(Duration::from_secs(90))
        .build()
        .map_err(|e| format!("Failed to build streaming HTTP client: {e}"))?;

    Ok((rest_client, stream_client))
}

pub async fn build_entry(config: HostRegistryConfig) -> Result<HostEntry, String> {
    let (client, stream_client, host_origin, tunnel) = match &config.kind {
        Kind::UnixSocket { path } => {
            let expanded = expand_tilde(path);
            let (client, stream_client) =
                build_client_pair(|| Ok(Client::builder().unix_socket(Path::new(&expanded))))?;

            (client, stream_client, "http://localhost".to_string(), None)
        }
        Kind::Tcp {
            endpoint,
            tls_enabled,
            ca_cert,
            client_cert,
            client_key,
        } => {
            let trimmed = endpoint.trim().trim_end_matches('/');
            let normalized = if *tls_enabled {
                if trimmed.starts_with("https://") {
                    trimmed.to_string()
                } else if trimmed.starts_with("tcp://") {
                    trimmed.replacen("tcp://", "https://", 1)
                } else if trimmed.starts_with("http://") {
                    trimmed.replacen("http://", "https://", 1)
                } else {
                    format!("https://{trimmed}")
                }
            } else if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
                trimmed.to_string()
            } else if trimmed.starts_with("tcp://") {
                trimmed.replacen("tcp://", "http://", 1)
            } else {
                format!("http://{trimmed}")
            };

            let ca_pem = if *tls_enabled {
                ca_cert
                    .as_deref()
                    .filter(|s| !s.trim().is_empty())
                    .map(|ca| read_pem_bytes(ca, "CA cert"))
                    .transpose()?
            } else {
                None
            };

            let identity_pem = if *tls_enabled {
                match (
                    client_cert.as_deref().filter(|s| !s.trim().is_empty()),
                    client_key.as_deref().filter(|s| !s.trim().is_empty()),
                ) {
                    (Some(cert_in), Some(key_in)) => {
                        let mut combined = read_pem_bytes(cert_in, "client cert")?;
                        if !combined.ends_with(b"\n") {
                            combined.push(b'\n');
                        }
                        combined.extend_from_slice(&read_pem_bytes(key_in, "client key")?);
                        Some(combined)
                    }
                    (Some(_), None) | (None, Some(_)) => {
                        return Err(
                            "Both Client Cert and Client Key are required for mTLS".to_string()
                        );
                    }
                    (None, None) => None,
                }
            } else {
                None
            };

            let (client, stream_client) = build_client_pair(|| {
                let mut builder = Client::builder();
                if let Some(ref bytes) = ca_pem {
                    let cert = Certificate::from_pem(bytes)
                        .map_err(|e| format!("Invalid CA cert PEM: {e}"))?;
                    builder = builder.add_root_certificate(cert);
                }
                if let Some(ref bytes) = identity_pem {
                    let identity = Identity::from_pem(bytes)
                        .map_err(|e| format!("Invalid client cert/key PEM: {e}"))?;
                    builder = builder.identity(identity);
                }
                Ok(builder)
            })?;

            (client, stream_client, normalized, None)
        }
        Kind::SshTunnel {
            host,
            port,
            user,
            remote_socket_path,
            identity_file,
            private_key_pem,
            password,
        } => {
            let safe_id: String = config
                .id
                .chars()
                .map(|c| {
                    if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                        c
                    } else {
                        '_'
                    }
                })
                .collect();
            let uniq = gen_id();
            let local_sock = format!("/tmp/beacon-{safe_id}-{uniq}.sock");
            let _ = std::fs::remove_file(&local_sock);

            let mut temp_key_path: Option<String> = None;
            let mut cmd = if let Some(pass) = password.as_deref().filter(|s| !s.is_empty()) {
                let mut c = tokio::process::Command::new("sshpass");
                c.args(["-p", pass, "ssh"]);
                c
            } else {
                tokio::process::Command::new("ssh")
            };

            cmd.args([
                "-N",
                "-o",
                "ExitOnForwardFailure=yes",
                "-o",
                "ConnectTimeout=10",
                "-o",
                "ServerAliveInterval=15",
                "-o",
                "ServerAliveCountMax=3",
                "-o",
                "TCPKeepAlive=yes",
                "-o",
                "StrictHostKeyChecking=accept-new",
                "-o",
                "UserKnownHostsFile=/tmp/beacon-known-hosts",
            ]);

            if password.as_deref().filter(|s| !s.is_empty()).is_none() {
                cmd.args(["-o", "BatchMode=yes"]);
            }

            cmd.args([
                "-p",
                &port.to_string(),
                "-L",
                &format!("{local_sock}:{remote_socket_path}"),
            ]);

            if let Some(pem) = private_key_pem.as_deref().filter(|s| !s.trim().is_empty()) {
                let key_path = format!("/tmp/beacon-key-{safe_id}-{uniq}.pem");
                let mut content = pem.trim().to_string();
                content.push('\n');
                std::fs::write(&key_path, content)
                    .map_err(|e| format!("Failed to write temporary SSH key: {e}"))?;
                std::fs::set_permissions(&key_path, std::fs::Permissions::from_mode(0o600))
                    .map_err(|e| format!("Failed to chmod temporary SSH key: {e}"))?;
                cmd.args(["-i", &key_path]);
                temp_key_path = Some(key_path);
            } else if let Some(key) = identity_file.as_deref().filter(|s| !s.trim().is_empty()) {
                let expanded_key = expand_tilde(key);
                cmd.args(["-i", &expanded_key]);
            }

            let target = match user.as_deref().filter(|s| !s.trim().is_empty()) {
                Some(u) => format!("{u}@{host}"),
                None => host.clone(),
            };
            cmd.arg(target);
            cmd.kill_on_drop(true);
            cmd.stdout(std::process::Stdio::null());
            cmd.stderr(std::process::Stdio::piped());

            let mut child = match cmd.spawn() {
                Ok(c) => c,
                Err(e) => {
                    if let Some(ref key_path) = temp_key_path {
                        let _ = std::fs::remove_file(key_path);
                    }
                    if password.as_deref().filter(|s| !s.is_empty()).is_some()
                        && e.kind() == std::io::ErrorKind::NotFound
                    {
                        return Err(
                            "SSH password auth requires `sshpass` installed on the server, or use SSH Private Key auth"
                                .to_string(),
                        );
                    }
                    return Err(format!("Failed to spawn ssh process: {e}"));
                }
            };

            let mut stderr = child.stderr.take();
            let mut ready = false;
            for _ in 0..100 {
                if Path::new(&local_sock).exists() {
                    ready = true;
                    break;
                }
                if let Some(status) = child
                    .try_wait()
                    .map_err(|e| format!("Failed checking ssh status: {e}"))?
                {
                    let _ = std::fs::remove_file(&local_sock);
                    if let Some(ref key_path) = temp_key_path {
                        let _ = std::fs::remove_file(key_path);
                    }
                    let mut err_buf = String::new();
                    if let Some(mut s) = stderr.take() {
                        let _ = s.read_to_string(&mut err_buf).await;
                    }
                    let detail = err_buf.trim();
                    return Err(if detail.is_empty() {
                        format!("SSH tunnel exited early with status {status}")
                    } else {
                        format!("SSH tunnel failed ({status}): {detail}")
                    });
                }
                tokio::time::sleep(Duration::from_millis(100)).await;
            }

            if !ready {
                let _ = child.kill().await;
                let _ = std::fs::remove_file(&local_sock);
                if let Some(ref key_path) = temp_key_path {
                    let _ = std::fs::remove_file(key_path);
                }
                let mut err_buf = String::new();
                if let Some(mut s) = stderr.take() {
                    let _ = tokio::time::timeout(
                        Duration::from_millis(300),
                        s.read_to_string(&mut err_buf),
                    )
                    .await;
                }
                let detail = err_buf.trim();
                return Err(if detail.is_empty() {
                    "Timed out waiting for SSH forwarded docker socket".to_string()
                } else {
                    format!("Timed out waiting for SSH forwarded docker socket: {detail}")
                });
            }

            if let Some(mut s) = stderr.take() {
                tokio::spawn(async move {
                    let _ = tokio::io::copy(&mut s, &mut tokio::io::sink()).await;
                });
            }

            let (client, stream_client) =
                build_client_pair(|| Ok(Client::builder().unix_socket(Path::new(&local_sock))))?;

            let guard = Arc::new(TunnelGuard::new(child, local_sock, temp_key_path));
            (client, stream_client, "http://localhost".to_string(), Some(guard))
        }
    };

    let resolved_api_version = if config.auto_detect_api_version {
        detect_api_version(&client, &host_origin)
            .await
            .unwrap_or_else(|| DOCKER_API_VERSION.clone())
    } else if let Some(ref explicit) = config.api_version {
        normalize_api_version(explicit)
    } else {
        DOCKER_API_VERSION.clone()
    };

    let base_url = format!("{host_origin}/{resolved_api_version}");

    Ok(HostEntry {
        config,
        client,
        stream_client,
        base_url,
        tunnel,
    })
}

pub async fn ping_host(entry: &HostEntry) -> HostPingResult {
    let version_url = entry.url(DockerEndpoints::GET_SYSTEM_VERSION);
    let version_res = entry
        .client
        .get(&version_url)
        .timeout(Duration::from_secs(3))
        .send()
        .await;

    match version_res {
        Ok(v_res) if v_res.status().is_success() => {
            let (docker_version, api_version, operating_system) = match v_res.json::<Value>().await
            {
                Ok(json) => (
                    json.get("Version")
                        .and_then(Value::as_str)
                        .map(str::to_string),
                    json.get("ApiVersion")
                        .and_then(Value::as_str)
                        .map(normalize_api_version),
                    json.get("Os").and_then(Value::as_str).map(str::to_string),
                ),
                Err(_) => (None, None, None),
            };

            HostPingResult {
                available: true,
                docker_version,
                api_version,
                operating_system,
                error: None,
            }
        }
        Ok(res) => {
            let ping_url = entry.url(DockerEndpoints::PING_SYSTEM);
            if let Ok(p_res) = entry
                .client
                .get(&ping_url)
                .timeout(Duration::from_secs(3))
                .send()
                .await
            {
                if p_res.status().is_success() {
                    return HostPingResult {
                        available: true,
                        docker_version: None,
                        api_version: None,
                        operating_system: None,
                        error: None,
                    };
                }
            }

            HostPingResult {
                available: false,
                docker_version: None,
                api_version: None,
                operating_system: None,
                error: Some(format!("Docker daemon returned HTTP {}", res.status())),
            }
        }
        Err(e) => HostPingResult {
            available: false,
            docker_version: None,
            api_version: None,
            operating_system: None,
            error: Some(e.to_string()),
        },
    }
}

pub fn discover_local_sockets() -> Vec<String> {
    let mut candidates = BTreeSet::new();
    candidates.insert(UNIX_SOCKET_PATH.clone());
    candidates.insert("/var/run/docker.sock".to_string());

    if let Ok(home) = std::env::var("HOME") {
        candidates.insert(format!("{home}/.orbstack/run/docker.sock"));
        candidates.insert(format!("{home}/.rd/docker.sock"));
        candidates.insert(format!("{home}/.colima/default/docker.sock"));
        candidates.insert(format!("{home}/.docker/run/docker.sock"));
    }

    if let Ok(entries) = std::fs::read_dir("/tmp") {
        for entry in entries.flatten() {
            let path = entry.path();
            if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                if name.ends_with(".sock") && name.contains("docker") {
                    if let Some(p) = path.to_str() {
                        candidates.insert(p.to_string());
                    }
                }
            }
        }
    }

    candidates
        .into_iter()
        .filter(|path| {
            std::fs::metadata(path)
                .map(|meta| meta.file_type().is_socket())
                .unwrap_or(false)
        })
        .map(|path| format!("unix://{path}"))
        .collect()
}
