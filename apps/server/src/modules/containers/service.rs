use crate::{
    config::app::AppConfig,
    global::docker::DockerEndpoints,
    modules::containers::{
        dto::{Container, Process},
        mapper::{container_process_mapper, inspect_container_mapper, list_container_mapper},
    },
};
use axum::response::sse::Event;
use futures_util::{StreamExt, stream::BoxStream};
use reqwest::StatusCode;
use serde_json::Value;
use std::convert::Infallible;
use std::error::Error;
use tokio_stream::wrappers::BroadcastStream;

type FutureImpl = BoxStream<'static, Result<Event, Infallible>>;

fn transform_archive_event(raw: &str) -> Option<Event> {
    if let Ok(val) = serde_json::from_str::<Value>(raw) {
        if val["event"].as_str() == Some("end") || val["status"].as_str() == Some("completed") {
            return Some(
                Event::default()
                    .event("end")
                    .data(r#"{"status":"completed"}"#),
            );
        }
    }
    Some(Event::default().data(raw.to_string()))
}

fn error_sse_stream(err: String) -> FutureImpl {
    futures_util::stream::once(async move {
        Ok(Event::default()
            .event("error")
            .data(serde_json::json!({ "error": err }).to_string()))
    })
    .boxed()
}

pub struct ContainerService {
    app_config: AppConfig,
}

impl ContainerService {
    pub fn new(app_config: AppConfig) -> Self {
        Self { app_config }
    }

    pub async fn get_all_containers(
        &self,
        host_id: Option<&str>,
    ) -> Result<Vec<Container>, Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let url = host.url(DockerEndpoints::LIST_CONTAINERS);

        let res = host.client.get(url).send().await?;
        let json: Value = res.json().await?;

        let json_as_array = json
            .as_array()
            .ok_or_else(|| "Expected Docker response to be an array")?;

        let containers: Vec<Container> = json_as_array
            .iter()
            .map(|item| {
                let map_response = list_container_mapper(&item);
                Container::from_json(&map_response)
            })
            .collect();

        Ok(containers)
    }

    pub async fn inspect_container(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Result<Container, Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let endpoint = DockerEndpoints::INSPECT_A_CONTAINER.replace("{id}", id);
        let url = host.url(&endpoint);

        let res = host.client.get(url).send().await?;
        let json: Value = res.json().await?;
        let _ = json
            .as_object()
            .ok_or_else(|| "Expected docker response must be in an object")?;

        let mapped_response = inspect_container_mapper(&json);
        let container: Container = Container::from_json(&mapped_response);
        Ok(container)
    }

    pub async fn list_containers_process(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Result<Vec<Process>, Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let endpoint = DockerEndpoints::LIST_PROCESS_RUNNING_IN_A_CONTAINER.replace("{id}", id);
        let url = host.url(&endpoint);

        let res = host.client.get(url).send().await?;
        let json: Value = res.json().await?;
        let json_as_array = json["Processes"]
            .as_array()
            .ok_or_else(|| "Expected docker response must be an array")?;

        let titles: Vec<String> = json["Titles"]
            .as_array()
            .map(|arr| {
                arr.iter()
                    .filter_map(Value::as_str)
                    .map(|s| s.to_string())
                    .collect()
            })
            .unwrap_or_default();

        let process_list: Vec<Process> = json_as_array
            .iter()
            .map(|item| {
                let mapped_value = container_process_mapper(&titles, &item);
                Process::from_json(&mapped_value)
            })
            .collect();

        Ok(process_list)
    }

    pub async fn stream_container_logs(&self, host_id: Option<&str>, id: &str) -> FutureImpl {
        let host = match self.app_config.host_registry.resolve(host_id) {
            Ok(h) => h,
            Err(err) => return error_sse_stream(err),
        };

        let endpoint = DockerEndpoints::GET_CONTAINER_LOGS.replace("{id}", id);
        let url = host.url(&endpoint);
        let topic = format!("containers:{}:logs:{id}", host.config.id);

        let (rx, past_logs) = self.app_config.event_bus.subscribe_or_spawn(
            &topic,
            host.stream_client.clone(),
            self.app_config.shutdown.clone(),
            url,
        );

        let past_stream = futures_util::stream::iter(
            past_logs
                .into_iter()
                .map(|msg| Ok(Event::default().data(msg))),
        );

        let live_stream = BroadcastStream::new(rx)
            .filter_map(|msg| async move { msg.ok().map(|s| Ok(Event::default().data(s))) });

        past_stream.chain(live_stream).boxed()
    }

    pub async fn stream_archive_of_a_file_system(
        &self,
        host_id: Option<&str>,
        id: &str,
        path: Option<&str>,
    ) -> FutureImpl {
        let host = match self.app_config.host_registry.resolve(host_id) {
            Ok(h) => h,
            Err(err) => return error_sse_stream(err),
        };

        let req_path = path.unwrap_or("/").trim();
        let safe_path = if req_path.is_empty() {
            "/".to_string()
        } else if req_path.ends_with('/') {
            req_path.to_string()
        } else {
            format!("{req_path}/")
        };
        let endpoint = format!("/containers/{id}/archive?path={safe_path}");
        let url = host.url(&endpoint);
        let topic = format!("containers:{}:archive:{id}:{safe_path}", host.config.id);

        let (rx, past_logs) = self.app_config.event_bus.subscribe_or_spawn(
            &topic,
            host.stream_client.clone(),
            self.app_config.shutdown.clone(),
            url,
        );

        let past_stream = futures_util::stream::iter(
            past_logs
                .into_iter()
                .filter_map(|raw| transform_archive_event(&raw).map(Ok)),
        );

        let live_stream = BroadcastStream::new(rx).filter_map(|msg_res| async move {
            let raw = msg_res.ok()?;
            transform_archive_event(&raw).map(Ok)
        });

        past_stream.chain(live_stream).boxed()
    }

    pub async fn get_changes_on_container_file_system(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Result<Value, Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let endpoint = DockerEndpoints::GET_CHANGES_ON_CONTAINER_FILE_SYSYTEM.replace("{id}", id);
        let url = host.url(&endpoint);

        let res = host.client.get(url).send().await?;
        let json: Value = res.json().await?;
        let _ = json["Processes"]
            .as_array()
            .ok_or_else(|| "Expected docker response must be an array")?;

        Ok(json)
    }

    pub async fn export_a_container(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Result<Value, Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let endpoint = DockerEndpoints::EXPORT_A_CONTAINER.replace("{id}", id);
        let url = host.url(&endpoint);

        let res = host.client.get(url).send().await?;
        let json: Value = res.json().await?;
        let _ = json["Processes"]
            .as_array()
            .ok_or_else(|| "Expected docker response must be an array")?;

        Ok(json)
    }

    pub async fn stream_container_resource_usage(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> FutureImpl {
        let host = match self.app_config.host_registry.resolve(host_id) {
            Ok(h) => h,
            Err(err) => return error_sse_stream(err),
        };

        let endpoint = DockerEndpoints::GET_CONTAINERS_RESOURSE_USAGE_STATS.replace("{id}", id);
        let url = host.url(&endpoint);
        let topic = format!("containers:{}:stats:{id}", host.config.id);
        let (rx, _) = self.app_config.event_bus.subscribe_or_spawn(
            &topic,
            host.stream_client.clone(),
            self.app_config.shutdown.clone(),
            url,
        );

        BroadcastStream::new(rx)
            .filter_map(|msg| async move { msg.ok().map(|s| Ok(Event::default().data(s))) })
            .boxed()
    }

    pub async fn start_container(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Result<(), Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let endpoint = DockerEndpoints::START_A_CONTAINER.replace("{id}", id);
        let url = host.url(&endpoint);
        let res = host.client.post(url).send().await?;
        if !res.status().is_success() && res.status() != StatusCode::NOT_MODIFIED {
            let err_text = res.text().await.unwrap_or_default();
            return Err(format!("Docker start failed: {err_text}").into());
        }
        Ok(())
    }

    pub async fn stop_container(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Result<(), Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let endpoint = DockerEndpoints::STOP_A_CONTAINER.replace("{id}", id);
        let url = host.url(&endpoint);
        let res = host.client.post(url).send().await?;
        if !res.status().is_success() && res.status() != StatusCode::NOT_MODIFIED {
            let err_text = res.text().await.unwrap_or_default();
            return Err(format!("Docker stop failed: {err_text}").into());
        }
        Ok(())
    }

    pub async fn restart_container(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Result<(), Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let endpoint = DockerEndpoints::RESTART_A_CONTAINER.replace("{id}", id);
        let url = host.url(&endpoint);
        let res = host.client.post(url).send().await?;
        if !res.status().is_success() {
            let err_text = res.text().await.unwrap_or_default();
            return Err(format!("Docker restart failed: {err_text}").into());
        }
        Ok(())
    }

    pub async fn delete_container(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Result<(), Box<dyn Error>> {
        let host = self.app_config.host_registry.resolve(host_id)?;
        let endpoint = DockerEndpoints::DELETE_A_CONTAINER.replace("{id}", id);
        let url = host.url(&endpoint);
        let res = host.client.delete(url).send().await?;
        if !res.status().is_success() {
            let err_text = res.text().await.unwrap_or_default();
            return Err(format!("Docker delete failed: {err_text}").into());
        }
        Ok(())
    }
}
