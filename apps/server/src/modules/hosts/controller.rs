use crate::{
    global::dto::ResponseBody,
    modules::hosts::{
        dto::{HostInputRequest, HostSummary, HostTestResponse},
        services::HostService,
    },
};
use axum::Json;
use reqwest::StatusCode;
use serde_json::Value;

pub struct HostController {
    service: HostService,
}

impl HostController {
    pub fn new(service: HostService) -> Self {
        Self { service }
    }

    pub async fn list_hosts(&self) -> Json<ResponseBody<Vec<HostSummary>>> {
        let hosts = self.service.list_hosts().await;
        Json(ResponseBody::success(StatusCode::OK, hosts))
    }

    pub async fn discover_sockets(&self) -> Json<ResponseBody<Vec<String>>> {
        let sockets = self.service.discover_sockets();
        Json(ResponseBody::success(StatusCode::OK, sockets))
    }

    pub async fn test_host(&self, req: &HostInputRequest) -> Json<ResponseBody<HostTestResponse>> {
        match self.service.test_host(req).await {
            Ok(result) => Json(ResponseBody::success(StatusCode::OK, result)),
            Err(e) => Json(ResponseBody::error(
                StatusCode::BAD_REQUEST,
                "HOST_TEST_FAILED",
                e,
            )),
        }
    }

    pub async fn save_host(&self, req: &HostInputRequest) -> Json<ResponseBody<HostSummary>> {
        match self.service.save_host(req).await {
            Ok(summary) => Json(ResponseBody::success(StatusCode::CREATED, summary)),
            Err(e) => Json(ResponseBody::error(
                StatusCode::BAD_REQUEST,
                "HOST_SAVE_FAILED",
                e,
            )),
        }
    }

    pub async fn connect_host(&self, req: &HostInputRequest) -> Json<ResponseBody<HostSummary>> {
        match self.service.connect_host(req).await {
            Ok(summary) => Json(ResponseBody::success(StatusCode::OK, summary)),
            Err(e) => Json(ResponseBody::error(
                StatusCode::BAD_REQUEST,
                "HOST_CONNECT_FAILED",
                e,
            )),
        }
    }

    pub async fn activate_host(&self, id: &str) -> Json<ResponseBody<HostSummary>> {
        match self.service.activate_host(id).await {
            Ok(summary) => Json(ResponseBody::success(StatusCode::OK, summary)),
            Err(e) => Json(ResponseBody::error(
                StatusCode::NOT_FOUND,
                "HOST_NOT_FOUND",
                e,
            )),
        }
    }

    pub async fn delete_host(&self, id: &str) -> Json<ResponseBody<Value>> {
        match self.service.delete_host(id) {
            Ok(true) => Json(ResponseBody::success(
                StatusCode::OK,
                serde_json::json!({ "id": id, "status": "deleted" }),
            )),
            Ok(false) => Json(ResponseBody::error(
                StatusCode::NOT_FOUND,
                "HOST_NOT_FOUND",
                format!("Host '{id}' not found"),
            )),
            Err(e) => Json(ResponseBody::error(
                StatusCode::BAD_REQUEST,
                "HOST_DELETE_FAILED",
                e,
            )),
        }
    }
}
