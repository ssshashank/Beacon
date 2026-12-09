use crate::{
    config::app::AppConfig,
    global::docker::DockerEndpoints,
    modules::images::{dto::Image, mapper::image_mapper},
};
use serde_json::Value;
use std::error::Error;

pub struct ImageService {
    app_config: AppConfig,
}

impl ImageService {
    pub fn new(app_config: AppConfig) -> Self {
        Self { app_config }
    }

    pub async fn get_all_images(&self, host_id: Option<&str>) -> Result<Vec<Image>, Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let url = host.url(DockerEndpoints::LIST_IMAGES);
        let res = host.client.get(url).send().await?;
        let json: Value = res.json().await?;

        let json_as_array = json
            .as_array()
            .ok_or_else(|| "Expected Docker response to be an array")?;

        let images: Vec<Image> = json_as_array
            .iter()
            .map(|item| {
                let map_response = image_mapper(&item);
                Image::from_json(&map_response)
            })
            .collect();

        Ok(images)
    }

    pub async fn inspect_image(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Result<Value, Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let endpoint = DockerEndpoints::INSPECT_AN_IMAGE.replace("{id}", id);
        let url = host.url(&endpoint);
        let res = host.client.get(url).send().await?;
        let json: Value = res.json().await?;
        Ok(json)
    }

    pub async fn get_image_attestation(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Result<Value, Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let endpoint = DockerEndpoints::GET_ATTESTATION_STATEMENT_OF_AN_IMAGE.replace("{id}", id);
        let url = host.url(&endpoint);
        let res = host.client.get(url).send().await?;
        let json: Value = res.json().await?;
        Ok(json)
    }

    pub async fn get_image_history(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Result<Value, Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let endpoint = DockerEndpoints::GET_HISTORY_OF_AN_IMAGE.replace("{id}", id);
        let url = host.url(&endpoint);
        let res = host.client.get(url).send().await?;
        let json: Value = res.json().await?;
        Ok(json)
    }

    pub async fn delete_image(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Result<(), Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let endpoint = DockerEndpoints::DELETE_AN_IMAGE.replace("{id}", id);
        let url = host.url(&endpoint);
        let res = host.client.delete(url).send().await?;
        if !res.status().is_success() {
            let err_text = res.text().await.unwrap_or_default();
            return Err(format!("Docker delete image failed: {err_text}").into());
        }
        Ok(())
    }

    pub async fn export_image(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Result<Value, Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let endpoint = DockerEndpoints::EXPORT_AN_IMAGE.replace("{id}", id);
        let url = host.url(&endpoint);
        let res = host.client.get(url).send().await?;
        if !res.status().is_success() {
            let err_text = res.text().await.unwrap_or_default();
            return Err(format!("Docker export image failed: {err_text}").into());
        }
        Ok(serde_json::json!({ "id": id, "status": "exported" }))
    }
}
