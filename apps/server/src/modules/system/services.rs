use crate::{config::app::AppConfig, global::docker::DockerEndpoints};
use serde_json::Value;
use std::error::Error;

pub struct SystemService {
    app_config: AppConfig,
}

impl SystemService {
    pub fn new(app_config: AppConfig) -> Self {
        Self { app_config }
    }

    pub async fn get_system_df(&self, host_id: Option<&str>) -> Result<Value, Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let url = host.url(DockerEndpoints::GET_SYSTEM_DF);
        let res = host.client.get(url).send().await?;
        let json: Value = res.json().await?;
        Ok(json)
    }

    pub async fn get_system_info(&self, host_id: Option<&str>) -> Result<Value, Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let url = host.url(DockerEndpoints::GET_SYSTEM_INFO);
        let res = host.client.get(url).send().await?;
        let json: Value = res.json().await?;
        Ok(json)
    }

    pub async fn get_system_version(&self, host_id: Option<&str>) -> Result<Value, Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let url = host.url(DockerEndpoints::GET_SYSTEM_VERSION);
        let res = host.client.get(url).send().await?;
        let json: Value = res.json().await?;
        Ok(json)
    }

    pub async fn ping(&self, host_id: Option<&str>) -> Result<String, Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let url = host.url(DockerEndpoints::PING_SYSTEM);
        let res = host.client.get(url).send().await?;
        let text = res.text().await?;
        Ok(text)
    }
}
