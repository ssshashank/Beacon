use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, RwLock};
use std::time::{Duration, Instant};

use futures_util::future::join_all;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use tokio_util::sync::CancellationToken;

use crate::global::{
    config::{HOSTS_FILE_PATH, UNIX_SOCKET_PATH},
    types::HostType,
    utils::{
        host_crypto::{load_encrypted_store, save_encrypted_store},
        host_entry::{HostPingResult, build_entry, ping_host},
        id_gen::gen_id,
    },
};

pub const DEFAULT_LOCAL_HOST_ID: &str = "local";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Kind {
    UnixSocket {
        path: String,
    },
    Tcp {
        endpoint: String,
        #[serde(default)]
        tls_enabled: bool,
        #[serde(default)]
        ca_cert: Option<String>,
        #[serde(default)]
        client_cert: Option<String>,
        #[serde(default)]
        client_key: Option<String>,
    },
    SshTunnel {
        host: String,
        #[serde(default = "default_ssh_port")]
        port: u16,
        #[serde(default)]
        user: Option<String>,
        #[serde(default = "default_remote_socket")]
        remote_socket_path: String,
        #[serde(default)]
        identity_file: Option<String>,
        #[serde(default)]
        private_key_pem: Option<String>,
        #[serde(default)]
        password: Option<String>,
    },
}

fn default_ssh_port() -> u16 {
    22
}

fn default_remote_socket() -> String {
    "/var/run/docker.sock".to_string()
}

pub fn expand_tilde(path: &str) -> String {
    if let Some(rest) = path.strip_prefix("~/") {
        if let Ok(home) = std::env::var("HOME") {
            return format!("{home}/{rest}");
        }
    }
    path.to_string()
}

impl Kind {
    pub fn from_uri(raw_uri: &str) -> Result<Self, String> {
        let uri = raw_uri.trim();
        if uri.is_empty() {
            return Err("Host URI cannot be empty".to_string());
        }

        if let Some(path) = uri.strip_prefix("unix://") {
            let expanded = expand_tilde(path.trim());
            if expanded.is_empty() {
                return Err("Unix socket path cannot be empty".to_string());
            }
            return Ok(Kind::UnixSocket { path: expanded });
        }

        if uri.starts_with('/') || uri.starts_with("~/") {
            return Ok(Kind::UnixSocket {
                path: expand_tilde(uri),
            });
        }

        if uri.starts_with("tcp://") || uri.starts_with("http://") || uri.starts_with("https://") {
            let after_scheme = uri.split("://").nth(1).unwrap_or("").trim();
            if after_scheme.is_empty() {
                return Err("TCP/HTTP host endpoint cannot be empty".to_string());
            }
            let tls_enabled = uri.starts_with("https://");
            return Ok(Kind::Tcp {
                endpoint: uri.trim_end_matches('/').to_string(),
                tls_enabled,
                ca_cert: None,
                client_cert: None,
                client_key: None,
            });
        }

        if let Some(rest) = uri.strip_prefix("ssh://") {
            let (authority, raw_path) = match rest.split_once('/') {
                Some((auth, path_part)) => (auth.trim(), path_part.trim()),
                None => (rest.trim(), ""),
            };

            if authority.is_empty() {
                return Err("SSH host cannot be empty".to_string());
            }

            let (user, host_port) = match authority.split_once('@') {
                Some((u, hp)) => {
                    let u = u.trim();
                    let user = if u.is_empty() {
                        None
                    } else {
                        Some(u.to_string())
                    };
                    (user, hp.trim())
                }
                None => (None, authority),
            };

            let (host, port) = parse_host_port(host_port)?;
            let remote_socket_path = if raw_path.is_empty() {
                default_remote_socket()
            } else {
                format!("/{raw_path}")
            };

            return Ok(Kind::SshTunnel {
                host,
                port,
                user,
                remote_socket_path,
                identity_file: None,
                private_key_pem: None,
                password: None,
            });
        }

        Err(format!(
            "Unsupported host URI '{uri}'. Expected unix://, tcp://, http://, https://, or ssh://"
        ))
    }

    pub fn to_uri(&self) -> String {
        match self {
            Kind::UnixSocket { path } => format!("unix://{path}"),
            Kind::Tcp { endpoint, .. } => endpoint.clone(),
            Kind::SshTunnel {
                host,
                port,
                user,
                remote_socket_path,
                ..
            } => {
                let auth = match user {
                    Some(u) => format!("{u}@{host}"),
                    None => host.clone(),
                };
                let port_part = if *port == 22 {
                    String::new()
                } else {
                    format!(":{port}")
                };
                let sock_part = if remote_socket_path == "/var/run/docker.sock" {
                    String::new()
                } else {
                    remote_socket_path.clone()
                };
                format!("ssh://{auth}{port_part}{sock_part}")
            }
        }
    }

    /// Returns a copy safe to expose over HTTP responses (strips private keys, certs, and passwords).
    pub fn redacted(&self) -> Self {
        match self {
            Kind::UnixSocket { path } => Kind::UnixSocket { path: path.clone() },
            Kind::Tcp {
                endpoint,
                tls_enabled,
                ..
            } => Kind::Tcp {
                endpoint: endpoint.clone(),
                tls_enabled: *tls_enabled,
                ca_cert: None,
                client_cert: None,
                client_key: None,
            },
            Kind::SshTunnel {
                host,
                port,
                user,
                remote_socket_path,
                identity_file,
                ..
            } => Kind::SshTunnel {
                host: host.clone(),
                port: *port,
                user: user.clone(),
                remote_socket_path: remote_socket_path.clone(),
                identity_file: identity_file.clone(),
                private_key_pem: None,
                password: None,
            },
        }
    }

    pub fn default_host_type(&self) -> HostType {
        match self {
            Kind::UnixSocket { .. } => HostType::Local,
            Kind::Tcp { .. } | Kind::SshTunnel { .. } => HostType::Remote,
        }
    }

    pub fn derive_name(&self) -> String {
        match self {
            Kind::UnixSocket { path } => {
                if path == UNIX_SOCKET_PATH.as_str() {
                    "Local Docker".to_string()
                } else if path.contains(".orbstack") {
                    "OrbStack".to_string()
                } else if path.contains(".colima") {
                    "Colima".to_string()
                } else if path.contains(".rd") {
                    "Rancher Desktop".to_string()
                } else {
                    Path::new(path)
                        .file_name()
                        .and_then(|n| n.to_str())
                        .filter(|s| !s.is_empty())
                        .unwrap_or("Unix Socket")
                        .to_string()
                }
            }
            Kind::Tcp { endpoint, .. } => endpoint
                .split("://")
                .nth(1)
                .unwrap_or(endpoint)
                .to_string(),
            Kind::SshTunnel { host, .. } => host.clone(),
        }
    }
}

fn parse_host_port(host_port: &str) -> Result<(String, u16), String> {
    if host_port.is_empty() {
        return Err("SSH host cannot be empty".to_string());
    }

    if let Some(after_open) = host_port.strip_prefix('[') {
        let (host, after_close) = after_open
            .split_once(']')
            .ok_or_else(|| "Invalid IPv6 address in SSH URI".to_string())?;
        if host.is_empty() {
            return Err("SSH host cannot be empty".to_string());
        }
        let port = if let Some(port_str) = after_close.strip_prefix(':') {
            port_str
                .parse::<u16>()
                .map_err(|_| format!("Invalid SSH port '{port_str}'"))?
        } else if after_close.is_empty() {
            22
        } else {
            return Err(format!("Invalid SSH authority '{host_port}'"));
        };
        return Ok((format!("[{host}]"), port));
    }

    if let Some((h, p)) = host_port.rsplit_once(':') {
        if h.is_empty() {
            return Err("SSH host cannot be empty".to_string());
        }
        let port = p
            .parse::<u16>()
            .map_err(|_| format!("Invalid SSH port '{p}'"))?;
        return Ok((h.to_string(), port));
    }

    Ok((host_port.to_string(), 22))
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct HostRegistryConfig {
    pub id: String,
    pub host_type: HostType,
    pub name: String,
    pub kind: Kind,
    #[serde(default)]
    pub api_version: Option<String>,
    #[serde(default)]
    pub auto_detect_api_version: bool,
}

impl HostRegistryConfig {
    pub fn from_uri(id: Option<String>, name: Option<String>, uri: &str) -> Result<Self, String> {
        let kind = Kind::from_uri(uri)?;
        let clean_name = name
            .map(|n| n.trim().to_string())
            .filter(|n| !n.is_empty())
            .unwrap_or_else(|| kind.derive_name());
        let host_type = kind.default_host_type();
        let clean_id = id
            .map(|i| i.trim().to_string())
            .filter(|i| !i.is_empty())
            .unwrap_or_else(|| format!("host-{}", gen_id()));

        Ok(Self {
            id: clean_id,
            host_type,
            name: clean_name,
            kind,
            api_version: None,
            auto_detect_api_version: false,
        })
    }
}

pub struct TunnelGuard {
    child: Mutex<tokio::process::Child>,
    socket_path: String,
    temp_key_path: Option<String>,
}

impl TunnelGuard {
    pub fn new(
        child: tokio::process::Child,
        socket_path: String,
        temp_key_path: Option<String>,
    ) -> Self {
        Self {
            child: Mutex::new(child),
            socket_path,
            temp_key_path,
        }
    }

    pub fn is_alive(&self) -> bool {
        let Ok(mut child) = self.child.lock() else {
            return false;
        };
        matches!(child.try_wait(), Ok(None)) && Path::new(&self.socket_path).exists()
    }
}

impl Drop for TunnelGuard {
    fn drop(&mut self) {
        if let Ok(mut child) = self.child.lock() {
            let _ = child.start_kill();
        }
        let _ = std::fs::remove_file(&self.socket_path);
        if let Some(ref key_path) = self.temp_key_path {
            let _ = std::fs::remove_file(key_path);
        }
    }
}

#[derive(Clone)]
pub struct HostEntry {
    pub config: HostRegistryConfig,
    pub client: Client,
    pub stream_client: Client,
    pub base_url: String,
    pub tunnel: Option<Arc<TunnelGuard>>,
}

impl HostEntry {
    pub fn url(&self, endpoint: &str) -> String {
        format!("{}{}", self.base_url, endpoint)
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct PersistedHostStore {
    #[serde(default)]
    active_host_id: Option<String>,
    #[serde(default)]
    hosts: Vec<HostRegistryConfig>,
}

#[derive(Clone)]
pub struct HostRegistry {
    hosts: Arc<papaya::HashMap<String, HostEntry>>,
    saved_ids: Arc<RwLock<std::collections::HashSet<String>>>,
    active_host_id: Arc<RwLock<String>>,
    store_path: PathBuf,
    ping_cache: Arc<papaya::HashMap<String, (Instant, HostPingResult)>>,
    reconnect_locks: Arc<papaya::HashMap<String, Arc<tokio::sync::Mutex<()>>>>,
}

const HOST_PING_CACHE_TTL: Duration = Duration::from_secs(5);
const HOST_HEALTH_POLL_INTERVAL: Duration = Duration::from_secs(20);

impl HostRegistry {
    pub async fn init() -> Self {
        Self::init_with_path(HOSTS_FILE_PATH.as_str()).await
    }

    pub async fn init_with_path(store_path: impl AsRef<Path>) -> Self {
        let store_path = store_path.as_ref().to_path_buf();
        let registry = Self {
            hosts: Arc::new(papaya::HashMap::new()),
            saved_ids: Arc::new(RwLock::new(std::collections::HashSet::new())),
            active_host_id: Arc::new(RwLock::new(DEFAULT_LOCAL_HOST_ID.to_string())),
            store_path,
            ping_cache: Arc::new(papaya::HashMap::new()),
            reconnect_locks: Arc::new(papaya::HashMap::new()),
        };

        let store = Self::load_store(&registry.store_path);

        let restore_results = join_all(store.hosts.into_iter().map(|config| {
            let registry = registry.clone();
            async move {
                let id = config.id.clone();
                let res = registry.register(config).await;
                (id, res)
            }
        }))
        .await;

        for (id, res) in restore_results {
            match res {
                Ok(_) => {
                    if let Ok(mut saved) = registry.saved_ids.write() {
                        saved.insert(id);
                    }
                }
                Err(err) => {
                    eprintln!("[beacon::hosts] Failed to restore saved host '{id}': {err}");
                }
            }
        }

        // Register fallback "local" only if user did not save a custom "local" host
        if registry.get(DEFAULT_LOCAL_HOST_ID).is_none() {
            let local_config = HostRegistryConfig {
                id: DEFAULT_LOCAL_HOST_ID.to_string(),
                host_type: HostType::Local,
                name: "Local Docker".to_string(),
                kind: Kind::UnixSocket {
                    path: UNIX_SOCKET_PATH.clone(),
                },
                api_version: None,
                auto_detect_api_version: false,
            };

            registry
                .register(local_config)
                .await
                .expect("Failed to register default local Docker host");
        }

        if let Some(saved_active) = store.active_host_id {
            if registry.get(&saved_active).is_some() {
                if let Ok(mut active) = registry.active_host_id.write() {
                    *active = saved_active;
                }
            }
        }

        registry
    }

    pub async fn register(&self, config: HostRegistryConfig) -> Result<HostEntry, String> {
        let id = config.id.clone();
        let entry = build_entry(config).await?;
        self.hosts.pin().insert(id, entry.clone());
        Ok(entry)
    }

    pub async fn save_and_register(&self, config: HostRegistryConfig) -> Result<HostEntry, String> {
        let id = config.id.clone();
        let entry = self.register(config).await?;
        if let Ok(mut saved) = self.saved_ids.write() {
            saved.insert(id);
        }
        self.persist_store()?;
        Ok(entry)
    }

    pub fn get(&self, id: &str) -> Option<HostEntry> {
        self.hosts.pin().get(id).cloned()
    }

    pub fn active_host_id(&self) -> String {
        self.active_host_id
            .read()
            .map(|id| id.clone())
            .unwrap_or_else(|_| DEFAULT_LOCAL_HOST_ID.to_string())
    }

    pub fn set_active(&self, id: &str) -> Result<HostEntry, String> {
        let entry = self
            .get(id)
            .ok_or_else(|| format!("Host '{id}' is not registered"))?;
        if let Ok(mut active) = self.active_host_id.write() {
            *active = id.to_string();
        }
        let _ = self.persist_store();
        Ok(entry)
    }

    pub fn resolve(&self, host_id: Option<&str>) -> Result<HostEntry, String> {
        let requested = host_id
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .unwrap_or_else(|| self.active_host_id());

        self.get(&requested)
            .ok_or_else(|| format!("Docker host '{requested}' not found"))
    }

    pub fn get_or_local(&self, id: Option<&str>) -> Option<HostEntry> {
        self.resolve(id).ok()
    }

    pub fn list(&self) -> Vec<HostRegistryConfig> {
        self.hosts
            .pin()
            .values()
            .map(|entry| entry.config.clone())
            .collect()
    }

    pub fn is_saved(&self, id: &str) -> bool {
        self.saved_ids
            .read()
            .map(|set| set.contains(id))
            .unwrap_or(false)
    }

    pub fn remove(&self, id: &str) -> Result<bool, String> {
        if id == DEFAULT_LOCAL_HOST_ID {
            return Err("Cannot delete the default local host".to_string());
        }

        let removed = self.hosts.pin().remove(id).is_some();
        self.ping_cache.pin().remove(id);
        self.reconnect_locks.pin().remove(id);
        if let Ok(mut saved) = self.saved_ids.write() {
            saved.remove(id);
        }

        if self.active_host_id() == id {
            if let Ok(mut active) = self.active_host_id.write() {
                *active = DEFAULT_LOCAL_HOST_ID.to_string();
            }
        }

        if removed {
            self.persist_store()?;
        }

        Ok(removed)
    }

    fn load_store(path: &Path) -> PersistedHostStore {
        match load_encrypted_store::<PersistedHostStore>(path, None) {
            Ok(Some(store)) => store,
            Ok(None) => PersistedHostStore::default(),
            Err(e) => {
                eprintln!("[beacon::hosts] Failed to load {}: {e}", path.display());
                PersistedHostStore::default()
            }
        }
    }

    fn persist_store(&self) -> Result<(), String> {
        let saved_hosts = {
            let saved = self
                .saved_ids
                .read()
                .map_err(|_| "Host registry lock poisoned".to_string())?;
            let pinned = self.hosts.pin();
            saved
                .iter()
                .filter_map(|id| pinned.get(id).map(|entry| entry.config.clone()))
                .collect::<Vec<_>>()
        };

        let store = PersistedHostStore {
            active_host_id: Some(self.active_host_id()),
            hosts: saved_hosts,
        };

        save_encrypted_store(&self.store_path, &store, None)
    }

    pub fn cache_ping(&self, id: &str, result: &HostPingResult) {
        self.ping_cache
            .pin()
            .insert(id.to_string(), (Instant::now(), result.clone()));
    }

    pub fn cached_ping(&self, id: &str, max_age: Duration) -> Option<HostPingResult> {
        self.ping_cache
            .pin()
            .get(id)
            .filter(|(ts, _)| ts.elapsed() < max_age)
            .map(|(_, res)| res.clone())
    }

    pub fn invalidate_ping(&self, id: &str) {
        self.ping_cache.pin().remove(id);
    }

    fn reconnect_lock_for(&self, id: &str) -> Arc<tokio::sync::Mutex<()>> {
        let pinned = self.reconnect_locks.pin();
        if let Some(lock) = pinned.get(id) {
            return lock.clone();
        }
        let fresh = Arc::new(tokio::sync::Mutex::new(()));
        pinned.get_or_insert(id.to_string(), fresh).clone()
    }

    /// Rebuilds a host's SSH tunnel automatically when its forwarded process or socket dies.
    pub async fn ensure_tunnel_healthy(&self, entry: &HostEntry) -> HostEntry {
        let Some(ref tunnel) = entry.tunnel else {
            return entry.clone();
        };
        if tunnel.is_alive() {
            return entry.clone();
        }

        let id = entry.config.id.clone();
        let lock = self.reconnect_lock_for(&id);
        let _guard = lock.lock().await;

        let current = self.get(&id).unwrap_or_else(|| entry.clone());
        if current.tunnel.as_ref().is_some_and(|t| t.is_alive()) {
            return current;
        }

        match self.register(current.config.clone()).await {
            Ok(rebuilt) => {
                let now = chrono::Utc::now().to_rfc3339();
                println!("{now} [INFO ] [beacon::hosts] Reconnected SSH tunnel for host '{id}'");
                rebuilt
            }
            Err(err) => {
                let now = chrono::Utc::now().to_rfc3339();
                eprintln!(
                    "{now} [WARN ] [beacon::hosts] SSH auto-reconnect failed for '{id}': {err}"
                );
                current
            }
        }
    }

    /// Pings a registered host (using short TTL cache when requested) and repairs dead SSH tunnels.
    pub async fn check_host_health(&self, id: &str, use_cache: bool) -> HostPingResult {
        if use_cache {
            if let Some(cached) = self.cached_ping(id, HOST_PING_CACHE_TTL) {
                return cached;
            }
        }

        let Some(entry) = self.get(id) else {
            return HostPingResult {
                available: false,
                docker_version: None,
                api_version: None,
                operating_system: None,
                error: Some("Host entry missing".to_string()),
            };
        };

        let healthy_entry = self.ensure_tunnel_healthy(&entry).await;
        let result = ping_host(&healthy_entry).await;
        self.cache_ping(id, &result);
        result
    }

    pub fn spawn_health_monitor(&self, shutdown: CancellationToken) {
        let registry = self.clone();
        tokio::spawn(async move {
            let mut interval = tokio::time::interval(HOST_HEALTH_POLL_INTERVAL);
            interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
            interval.tick().await;

            loop {
                tokio::select! {
                    _ = shutdown.cancelled() => break,
                    _ = interval.tick() => {
                        let ids: Vec<String> = registry
                            .list()
                            .into_iter()
                            .map(|cfg| cfg.id)
                            .collect();
                        join_all(ids.into_iter().map(|id| {
                            let registry = registry.clone();
                            async move {
                                let _ = registry.check_host_health(&id, false).await;
                            }
                        }))
                        .await;
                    }
                }
            }
        });
    }
}
