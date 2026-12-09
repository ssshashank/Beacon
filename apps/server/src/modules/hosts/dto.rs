use crate::{
    config::host_registry::{HostRegistryConfig, Kind},
    global::types::HostType,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct HostInputRequest {
    pub id: Option<String>,
    pub name: Option<String>,
    pub uri: Option<String>,
    pub kind: Option<Kind>,
    pub host_type: Option<HostType>,
    #[serde(alias = "apiVersion")]
    pub api_version: Option<String>,
    #[serde(default, alias = "autoDetectApiVersion")]
    pub auto_detect_api_version: bool,
    #[serde(default)]
    pub activate: bool,
    #[serde(default)]
    pub save: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct HostSummary {
    pub id: String,
    pub name: String,
    pub uri: String,
    pub host_type: HostType,
    pub kind: Kind,
    pub api_version: Option<String>,
    pub auto_detect_api_version: bool,
    pub active: bool,
    pub saved: bool,
    pub available: bool,
    pub docker_version: Option<String>,
    pub detected_api_version: Option<String>,
    pub operating_system: Option<String>,
    pub error: Option<String>,
}

impl HostSummary {
    #[allow(clippy::too_many_arguments)]
    pub fn from_config(
        config: HostRegistryConfig,
        active: bool,
        saved: bool,
        available: bool,
        docker_version: Option<String>,
        detected_api_version: Option<String>,
        operating_system: Option<String>,
        error: Option<String>,
    ) -> Self {
        let uri = config.kind.to_uri();
        Self {
            id: config.id,
            name: config.name,
            uri,
            host_type: config.host_type,
            kind: config.kind.redacted(),
            api_version: config.api_version,
            auto_detect_api_version: config.auto_detect_api_version,
            active,
            saved,
            available,
            docker_version,
            detected_api_version,
            operating_system,
            error,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct HostTestResponse {
    pub name: String,
    pub uri: String,
    pub host_type: HostType,
    pub kind: Kind,
    pub available: bool,
    pub docker_version: Option<String>,
    pub detected_api_version: Option<String>,
    pub operating_system: Option<String>,
    pub error: Option<String>,
}
