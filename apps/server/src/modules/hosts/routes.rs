use crate::{
    global::dto::ResponseBody,
    modules::hosts::{
        constant::HostRoutesName,
        controller::HostController,
        dto::{HostInputRequest, HostSummary, HostTestResponse},
    },
};
use axum::{
    Json, Router,
    extract::{Path, State},
    routing::{delete, get, post},
};
use serde_json::Value;
use std::sync::Arc;

pub fn routes(controller: Arc<HostController>) -> Router {
    Router::new()
        .route(
            HostRoutesName::LIST_HOSTS,
            get(list_hosts).post(save_host),
        )
        .route(HostRoutesName::DISCOVER_SOCKETS, get(discover_sockets))
        .route(HostRoutesName::TEST_HOST, post(test_host))
        .route(HostRoutesName::CONNECT_HOST, post(connect_host))
        .route(HostRoutesName::ACTIVATE_HOST, post(activate_host))
        .route(HostRoutesName::DELETE_HOST, delete(delete_host))
        .with_state(controller)
}

async fn list_hosts(
    State(controller): State<Arc<HostController>>,
) -> Json<ResponseBody<Vec<HostSummary>>> {
    controller.list_hosts().await
}

async fn discover_sockets(
    State(controller): State<Arc<HostController>>,
) -> Json<ResponseBody<Vec<String>>> {
    controller.discover_sockets().await
}

async fn test_host(
    State(controller): State<Arc<HostController>>,
    Json(req): Json<HostInputRequest>,
) -> Json<ResponseBody<HostTestResponse>> {
    controller.test_host(&req).await
}

async fn save_host(
    State(controller): State<Arc<HostController>>,
    Json(req): Json<HostInputRequest>,
) -> Json<ResponseBody<HostSummary>> {
    controller.save_host(&req).await
}

async fn connect_host(
    State(controller): State<Arc<HostController>>,
    Json(req): Json<HostInputRequest>,
) -> Json<ResponseBody<HostSummary>> {
    controller.connect_host(&req).await
}

async fn activate_host(
    State(controller): State<Arc<HostController>>,
    Path(id): Path<String>,
) -> Json<ResponseBody<HostSummary>> {
    controller.activate_host(&id).await
}

async fn delete_host(
    State(controller): State<Arc<HostController>>,
    Path(id): Path<String>,
) -> Json<ResponseBody<Value>> {
    controller.delete_host(&id).await
}
