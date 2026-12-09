use crate::global::dto::ResponseBody;
use crate::modules::containers::dto::{Container, Process};
use crate::modules::containers::service::ContainerService;
use axum::Json;
use axum::response::{Sse, sse::Event};
use reqwest::StatusCode;
use serde_json::Value;
use std::convert::Infallible;

pub struct ContainerController {
    service: ContainerService,
}

impl ContainerController {
    pub fn new(container_service: ContainerService) -> Self {
        Self {
            service: container_service,
        }
    }

    pub async fn get_all_containers(
        &self,
        host_id: Option<&str>,
    ) -> Json<ResponseBody<Vec<Container>>> {
        match self.service.get_all_containers(host_id).await {
            Ok(container) => Json(ResponseBody::success(StatusCode::OK, container)),
            Err(_) => Json(ResponseBody::error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "CONTAINER_NOT_FOUND",
                "list of containers not found",
            )),
        }
    }

    pub async fn inspect_container(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Json<ResponseBody<Container>> {
        match self.service.inspect_container(host_id, id).await {
            Ok(container) => Json(ResponseBody::success(StatusCode::OK, container)),
            Err(e) => {
                eprintln!("Error talking to Docker socket: {e}");
                Json(ResponseBody::error(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "CONTAINER_NOT_FOUND",
                    "Container with this id not found.",
                ))
            }
        }
    }

    pub async fn get_all_process_running_in_container(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Json<ResponseBody<Vec<Process>>> {
        match self.service.list_containers_process(host_id, id).await {
            Ok(json) => Json(ResponseBody::success(StatusCode::OK, json)),
            Err(e) => {
                eprintln!("Error talking to Docker socket: {e}");
                Json(ResponseBody::error(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "CONTAINER_NOT_FOUND",
                    "Container with this id not found.",
                ))
            }
        }
    }

    pub async fn stream_container_logs_by_id(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Sse<impl futures_util::Stream<Item = Result<Event, Infallible>> + use<>> {
        Sse::new(self.service.stream_container_logs(host_id, id).await)
    }

    pub async fn stream_archive_of_a_file_system(
        &self,
        host_id: Option<&str>,
        id: &str,
        path: Option<String>,
    ) -> Sse<impl futures_util::Stream<Item = Result<Event, Infallible>> + use<>> {
        Sse::new(
            self.service
                .stream_archive_of_a_file_system(host_id, id, path.as_deref())
                .await,
        )
    }

    pub async fn get_changes_on_container_file_system_by_id(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Json<Value> {
        match self
            .service
            .get_changes_on_container_file_system(host_id, id)
            .await
        {
            Ok(json) => Json(json),
            Err(e) => {
                eprintln!("Error talking to Docker socket: {e}");
                Json(Value::Array(vec![]))
            }
        }
    }

    pub async fn export_container_by_id(&self, host_id: Option<&str>, id: &str) -> Json<Value> {
        match self.service.export_a_container(host_id, id).await {
            Ok(json) => Json(json),
            Err(e) => {
                eprintln!("Error talking to Docker socket: {e}");
                Json(Value::Array(vec![]))
            }
        }
    }

    pub async fn stream_container_resource_usage(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Sse<impl futures_util::Stream<Item = Result<Event, Infallible>> + use<>> {
        Sse::new(
            self.service
                .stream_container_resource_usage(host_id, id)
                .await,
        )
    }

    pub async fn start_container(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Json<ResponseBody<Value>> {
        match self.service.start_container(host_id, id).await {
            Ok(_) => Json(ResponseBody::success(
                StatusCode::OK,
                serde_json::json!({ "id": id, "status": "started" }),
            )),
            Err(e) => {
                eprintln!("Error starting container {id}: {e}");
                Json(ResponseBody::error(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "START_CONTAINER_FAILED",
                    e.to_string(),
                ))
            }
        }
    }

    pub async fn stop_container(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Json<ResponseBody<Value>> {
        match self.service.stop_container(host_id, id).await {
            Ok(_) => Json(ResponseBody::success(
                StatusCode::OK,
                serde_json::json!({ "id": id, "status": "stopped" }),
            )),
            Err(e) => {
                eprintln!("Error stopping container {id}: {e}");
                Json(ResponseBody::error(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "STOP_CONTAINER_FAILED",
                    e.to_string(),
                ))
            }
        }
    }

    pub async fn restart_container(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Json<ResponseBody<Value>> {
        match self.service.restart_container(host_id, id).await {
            Ok(_) => Json(ResponseBody::success(
                StatusCode::OK,
                serde_json::json!({ "id": id, "status": "restarted" }),
            )),
            Err(e) => {
                eprintln!("Error restarting container {id}: {e}");
                Json(ResponseBody::error(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "RESTART_CONTAINER_FAILED",
                    e.to_string(),
                ))
            }
        }
    }

    pub async fn delete_container(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Json<ResponseBody<Value>> {
        match self.service.delete_container(host_id, id).await {
            Ok(_) => Json(ResponseBody::success(
                StatusCode::OK,
                serde_json::json!({ "id": id, "status": "deleted" }),
            )),
            Err(e) => {
                eprintln!("Error deleting container {id}: {e}");
                Json(ResponseBody::error(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "DELETE_CONTAINER_FAILED",
                    e.to_string(),
                ))
            }
        }
    }
}
