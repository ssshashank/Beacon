use crate::{
    config::{
        app::AppConfig,
        host_registry::{HostRegistryConfig, Kind},
    },
    global::utils::{
        host_entry::{build_entry, discover_local_sockets, ping_host},
        id_gen::gen_id,
    },
    modules::hosts::dto::{HostInputRequest, HostSummary, HostTestResponse},
};

pub struct HostService {
    app_config: AppConfig,
}

impl HostService {
    pub fn new(app_config: AppConfig) -> Self {
        Self { app_config }
    }

    fn resolve_config(req: &HostInputRequest) -> Result<HostRegistryConfig, String> {
        let kind = match (&req.kind, &req.uri) {
            (Some(kind), _) => kind.clone(),
            (None, Some(uri)) => Kind::from_uri(uri)?,
            (None, None) => return Err("Either 'uri' or 'kind' must be provided".to_string()),
        };

        let name = req
            .name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .unwrap_or_else(|| kind.derive_name());

        let host_type = req.host_type.unwrap_or_else(|| kind.default_host_type());
        let id = req
            .id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .unwrap_or_else(|| format!("host-{}", gen_id()));

        let api_version = req
            .api_version
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string);

        Ok(HostRegistryConfig {
            id,
            host_type,
            name,
            kind,
            api_version,
            auto_detect_api_version: req.auto_detect_api_version,
        })
    }

    fn merge_existing_secrets(&self, mut config: HostRegistryConfig) -> HostRegistryConfig {
        let Some(existing) = self.app_config.host_registry.get(&config.id) else {
            return config;
        };

        match (&mut config.kind, &existing.config.kind) {
            (
                Kind::SshTunnel {
                    identity_file,
                    private_key_pem,
                    password,
                    ..
                },
                Kind::SshTunnel {
                    identity_file: prev_identity,
                    private_key_pem: prev_pem,
                    password: prev_password,
                    ..
                },
            ) => {
                let no_new_auth = identity_file.as_deref().map(str::trim).unwrap_or("").is_empty()
                    && private_key_pem.as_deref().map(str::trim).unwrap_or("").is_empty()
                    && password.as_deref().unwrap_or("").is_empty();
                if no_new_auth {
                    *identity_file = prev_identity.clone();
                    *private_key_pem = prev_pem.clone();
                    *password = prev_password.clone();
                }
            }
            (
                Kind::Tcp {
                    tls_enabled: true,
                    ca_cert,
                    client_cert,
                    client_key,
                    ..
                },
                Kind::Tcp {
                    ca_cert: prev_ca,
                    client_cert: prev_cert,
                    client_key: prev_key,
                    ..
                },
            ) => {
                if ca_cert.as_deref().map(str::trim).unwrap_or("").is_empty() {
                    *ca_cert = prev_ca.clone();
                }
                if client_cert.as_deref().map(str::trim).unwrap_or("").is_empty() {
                    *client_cert = prev_cert.clone();
                }
                if client_key.as_deref().map(str::trim).unwrap_or("").is_empty() {
                    *client_key = prev_key.clone();
                }
            }
            _ => {}
        }

        config
    }

    pub async fn list_hosts(&self) -> Vec<HostSummary> {
        let active_id = self.app_config.host_registry.active_host_id();
        let configs = self.app_config.host_registry.list();

        let mut tasks = Vec::with_capacity(configs.len());
        for config in configs {
            let registry = self.app_config.host_registry.clone();
            let active_id = active_id.clone();

            tasks.push(tokio::spawn(async move {
                let is_active = config.id == active_id;
                let is_saved = registry.is_saved(&config.id);
                let ping = registry.check_host_health(&config.id, true).await;

                HostSummary::from_config(
                    config,
                    is_active,
                    is_saved,
                    ping.available,
                    ping.docker_version,
                    ping.api_version,
                    ping.operating_system,
                    ping.error,
                )
            }));
        }

        let mut summaries = Vec::with_capacity(tasks.len());
        for task in tasks {
            if let Ok(summary) = task.await {
                summaries.push(summary);
            }
        }

        summaries.sort_by(|a, b| {
            let a_local = a.id == "local";
            let b_local = b.id == "local";
            b_local
                .cmp(&a_local)
                .then_with(|| b.active.cmp(&a.active))
                .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });

        summaries
    }

    pub fn discover_sockets(&self) -> Vec<String> {
        discover_local_sockets()
    }

    pub async fn test_host(&self, req: &HostInputRequest) -> Result<HostTestResponse, String> {
        let config = self.merge_existing_secrets(Self::resolve_config(req)?);
        let entry = build_entry(config.clone()).await?;
        let ping = ping_host(&entry).await;

        Ok(HostTestResponse {
            name: config.name,
            uri: config.kind.to_uri(),
            host_type: config.host_type,
            kind: config.kind.redacted(),
            available: ping.available,
            docker_version: ping.docker_version,
            detected_api_version: ping.api_version,
            operating_system: ping.operating_system,
            error: ping.error,
        })
    }

    pub async fn save_host(&self, req: &HostInputRequest) -> Result<HostSummary, String> {
        let config = self.merge_existing_secrets(Self::resolve_config(req)?);
        let id = config.id.clone();
        let entry = self
            .app_config
            .host_registry
            .save_and_register(config.clone())
            .await?;

        if req.activate {
            self.app_config.host_registry.set_active(&id)?;
        }

        let ping = ping_host(&entry).await;
        self.app_config.host_registry.cache_ping(&id, &ping);
        let active = self.app_config.host_registry.active_host_id() == id;
        Ok(HostSummary::from_config(
            config,
            active,
            true,
            ping.available,
            ping.docker_version,
            ping.api_version,
            ping.operating_system,
            ping.error,
        ))
    }

    pub async fn connect_host(&self, req: &HostInputRequest) -> Result<HostSummary, String> {
        let entry = if req.uri.is_none() && req.kind.is_none() {
            let id = req
                .id
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .ok_or_else(|| "Provide 'id', 'uri', or 'kind' to connect".to_string())?;
            self.app_config.host_registry.set_active(id)?
        } else {
            let config = self.merge_existing_secrets(Self::resolve_config(req)?);
            let id = config.id.clone();
            let entry = if req.save {
                self.app_config
                    .host_registry
                    .save_and_register(config)
                    .await?
            } else {
                self.app_config.host_registry.register(config).await?
            };
            self.app_config.host_registry.set_active(&id)?;
            entry
        };

        let ping = ping_host(&entry).await;
        self.app_config
            .host_registry
            .cache_ping(&entry.config.id, &ping);
        let saved = self.app_config.host_registry.is_saved(&entry.config.id);
        Ok(HostSummary::from_config(
            entry.config,
            true,
            saved,
            ping.available,
            ping.docker_version,
            ping.api_version,
            ping.operating_system,
            ping.error,
        ))
    }

    pub async fn activate_host(&self, id: &str) -> Result<HostSummary, String> {
        let entry = self.app_config.host_registry.set_active(id)?;
        let ping = self
            .app_config
            .host_registry
            .check_host_health(id, false)
            .await;
        let saved = self.app_config.host_registry.is_saved(id);
        let current = self.app_config.host_registry.get(id).unwrap_or(entry);
        Ok(HostSummary::from_config(
            current.config,
            true,
            saved,
            ping.available,
            ping.docker_version,
            ping.api_version,
            ping.operating_system,
            ping.error,
        ))
    }

    pub fn delete_host(&self, id: &str) -> Result<bool, String> {
        self.app_config.host_registry.remove(id)
    }
}
