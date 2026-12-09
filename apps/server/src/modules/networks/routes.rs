use crate::{
    global::{dto::ResponseBody, utils::host_selector::HostSelector},
    modules::networks::{constant::NetworkRoutesName, controller::NetworkController, dto::Network},
};
use axum::{
    Json, Router,
    extract::{Path, State},
    routing::{delete, get},
};
use serde_json::Value;
use std::sync::Arc;

pub fn routes(controller: Arc<NetworkController>) -> Router {
    Router::new()
        .route(NetworkRoutesName::GET_ALL_NETWORKS, get(get_all_networks))
        .route(
            NetworkRoutesName::INSPECT_NETWORK_BY_ID,
            get(inspect_network),
        )
        .route(
            NetworkRoutesName::DELETE_NETWORK_BY_ID,
            delete(delete_network),
        )
        .with_state(controller)
}

async fn get_all_networks(
    HostSelector(host_id): HostSelector,
    State(controller): State<Arc<NetworkController>>,
) -> Json<ResponseBody<Vec<Network>>> {
    controller.get_all_networks(host_id.as_deref()).await
}

async fn inspect_network(
    HostSelector(host_id): HostSelector,
    State(controller): State<Arc<NetworkController>>,
    Path(id): Path<String>,
) -> Json<Value> {
    controller.inspect_network(host_id.as_deref(), &id).await
}

async fn delete_network(
    HostSelector(host_id): HostSelector,
    State(controller): State<Arc<NetworkController>>,
    Path(id): Path<String>,
) -> Json<ResponseBody<Value>> {
    controller.delete_network(host_id.as_deref(), &id).await
}
