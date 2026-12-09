use crate::{
    global::{dto::ResponseBody, utils::host_selector::HostSelector},
    modules::containers::{
        constant::ContainerRoutesName,
        controller::ContainerController,
        dto::{Container, Process},
    },
};
use axum::{
    Json, Router,
    extract::{Path, Query, State},
    response::{Sse, sse::Event},
    routing::{delete, get, post},
};
use serde_json::Value;
use std::{convert::Infallible, sync::Arc};

pub fn routes(controller: Arc<ContainerController>) -> Router {
    Router::new()
        .route(
            ContainerRoutesName::GET_ALL_CONTAINERS,
            get(get_all_containers),
        )
        .route(
            ContainerRoutesName::INSPECT_CONTAINER_BY_ID,
            get(inspect_container),
        )
        .route(
            ContainerRoutesName::GET_ALL_PROCESS_RUNNING_IN_CONTAINER,
            get(get_all_process_running_in_container_by_id),
        )
        .route(
            ContainerRoutesName::GET_CONTAINER_LOGS,
            get(stream_container_logs_event),
        )
        .route(
            ContainerRoutesName::GET_CHANGES_ON_CONTAINER_FILE_SYSTEM_BY_ID,
            get(get_changes_on_container_file_system_by_id),
        )
        .route(
            ContainerRoutesName::EXPORT_CONTAINER_BY_ID,
            get(export_container_by_id),
        )
        .route(
            ContainerRoutesName::GET_CONTAINER_RESOURCE_USAGE_STATS_BY_ID,
            get(stream_container_resource_usage_events),
        )
        .route(
            ContainerRoutesName::ARCHIVE_FILE_SYSTEM_OF_A_CONTAINER,
            get(stream_archive_of_a_file_system_event),
        )
        .route(
            ContainerRoutesName::START_A_CONTAINER,
            post(start_container),
        )
        .route(ContainerRoutesName::STOP_A_CONTAINER, post(stop_container))
        .route(
            ContainerRoutesName::RESTART_A_CONTAINER,
            post(restart_container),
        )
        .route(
            ContainerRoutesName::DELETE_A_CONTAINER,
            delete(delete_container),
        )
        .with_state(controller)
}

async fn get_all_containers(
    HostSelector(host_id): HostSelector,
    State(controller): State<Arc<ContainerController>>,
) -> Json<ResponseBody<Vec<Container>>> {
    controller.get_all_containers(host_id.as_deref()).await
}

async fn inspect_container(
    HostSelector(host_id): HostSelector,
    State(controller): State<Arc<ContainerController>>,
    Path(id): Path<String>,
) -> Json<ResponseBody<Container>> {
    controller.inspect_container(host_id.as_deref(), &id).await
}

async fn get_all_process_running_in_container_by_id(
    HostSelector(host_id): HostSelector,
    State(controller): State<Arc<ContainerController>>,
    Path(id): Path<String>,
) -> Json<ResponseBody<Vec<Process>>> {
    controller
        .get_all_process_running_in_container(host_id.as_deref(), &id)
        .await
}

async fn get_changes_on_container_file_system_by_id(
    HostSelector(host_id): HostSelector,
    State(controller): State<Arc<ContainerController>>,
    Path(id): Path<String>,
) -> Json<Value> {
    controller
        .get_changes_on_container_file_system_by_id(host_id.as_deref(), &id)
        .await
}

async fn export_container_by_id(
    HostSelector(host_id): HostSelector,
    State(controller): State<Arc<ContainerController>>,
    Path(id): Path<String>,
) -> Json<Value> {
    controller
        .export_container_by_id(host_id.as_deref(), &id)
        .await
}

async fn stream_container_logs_event(
    HostSelector(host_id): HostSelector,
    Path(id): Path<String>,
    State(controller): State<Arc<ContainerController>>,
) -> Sse<impl futures_util::Stream<Item = Result<Event, Infallible>>> {
    controller
        .stream_container_logs_by_id(host_id.as_deref(), &id)
        .await
}

async fn stream_container_resource_usage_events(
    HostSelector(host_id): HostSelector,
    Path(id): Path<String>,
    State(controller): State<Arc<ContainerController>>,
) -> Sse<impl futures_util::Stream<Item = Result<Event, Infallible>>> {
    controller
        .stream_container_resource_usage(host_id.as_deref(), &id)
        .await
}

async fn stream_archive_of_a_file_system_event(
    HostSelector(host_id): HostSelector,
    Path(id): Path<String>,
    Query(params): Query<std::collections::HashMap<String, String>>,
    State(controller): State<Arc<ContainerController>>,
) -> Sse<impl futures_util::Stream<Item = Result<Event, Infallible>>> {
    let path = params.get("path").cloned();
    controller
        .stream_archive_of_a_file_system(host_id.as_deref(), &id, path)
        .await
}

async fn start_container(
    HostSelector(host_id): HostSelector,
    State(controller): State<Arc<ContainerController>>,
    Path(id): Path<String>,
) -> Json<ResponseBody<Value>> {
    controller.start_container(host_id.as_deref(), &id).await
}

async fn stop_container(
    HostSelector(host_id): HostSelector,
    State(controller): State<Arc<ContainerController>>,
    Path(id): Path<String>,
) -> Json<ResponseBody<Value>> {
    controller.stop_container(host_id.as_deref(), &id).await
}

async fn restart_container(
    HostSelector(host_id): HostSelector,
    State(controller): State<Arc<ContainerController>>,
    Path(id): Path<String>,
) -> Json<ResponseBody<Value>> {
    controller.restart_container(host_id.as_deref(), &id).await
}

async fn delete_container(
    HostSelector(host_id): HostSelector,
    State(controller): State<Arc<ContainerController>>,
    Path(id): Path<String>,
) -> Json<ResponseBody<Value>> {
    controller.delete_container(host_id.as_deref(), &id).await
}
