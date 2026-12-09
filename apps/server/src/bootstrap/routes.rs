use crate::bootstrap::modules::Modules;
use crate::config::host_registry::HostRegistry;
use crate::global::config::WEB_DIR;
use crate::modules::{containers, events, exec, hosts, images, networks, system, volumes};
use axum::extract::{Request, State};
use axum::http::{HeaderValue, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::Response;
use axum::routing::get;
use axum::{Json, Router};
use serde_json::{Value, json};
use std::path::Path;
use std::time::Duration;
use tower_http::services::{ServeDir, ServeFile};

const API_V1: &str = "/api/v1";

async fn health_check(State(host_registry): State<HostRegistry>) -> (StatusCode, Json<Value>) {
    let active_host_id = host_registry.active_host_id();
    let configs = host_registry.list();
    let hosts_total = configs.len();
    let mut hosts_available = 0usize;
    let mut active_host_available = false;

    for cfg in &configs {
        let available = host_registry
            .cached_ping(&cfg.id, Duration::from_secs(60))
            .map(|res| res.available)
            .unwrap_or(false);
        if available {
            hosts_available += 1;
        }
        if cfg.id == active_host_id {
            active_host_available = available;
        }
    }

    let status = if active_host_available {
        "ok"
    } else {
        "degraded"
    };

    (
        StatusCode::OK,
        Json(json!({
            "status": status,
            "service": "beacon",
            "version": env!("CARGO_PKG_VERSION"),
            "active_host_id": active_host_id,
            "active_host_available": active_host_available,
            "hosts_total": hosts_total,
            "hosts_available": hosts_available,
        })),
    )
}

async fn cache_static_assets(req: Request, next: Next) -> Response {
    let is_hashed_asset = req.uri().path().starts_with("/assets/");
    let mut res = next.run(req).await;

    if is_hashed_asset && res.status().is_success() {
        res.headers_mut().insert(
            header::CACHE_CONTROL,
            HeaderValue::from_static("public, max-age=31536000, immutable"),
        );
    }

    res
}

// Merges every module's router into the app's final router, grouped under /api/v1
// and serves static frontend assets with SPA fallback when WEB_DIR exists
pub fn build_routes(modules: &Modules, host_registry: HostRegistry) -> Router {
    let v1 = Router::new()
        .route("/health", get(health_check).with_state(host_registry.clone()))
        .nest(
            "/containers",
            containers::routes::routes(modules.containers.clone()),
        )
        .nest("/events", events::routes::routes(modules.events.clone()))
        .nest("/exec", exec::routes::routes(modules.exec.clone()))
        .nest("/hosts", hosts::routes::routes(modules.hosts.clone()))
        .nest("/images", images::routes::routes(modules.images.clone()))
        .nest("/volumes", volumes::routes::routes(modules.volumes.clone()))
        .nest("/system", system::routes::routes(modules.system.clone()))
        .nest(
            "/networks",
            networks::routes::routes(modules.networks.clone()),
        );

    let router = Router::new()
        .route("/health", get(health_check).with_state(host_registry))
        .nest(API_V1, v1);

    let web_path = Path::new(WEB_DIR.as_str());
    if web_path.exists() {
        let index_file = web_path.join("index.html");
        let serve_dir = ServeDir::new(web_path).not_found_service(ServeFile::new(index_file));
        let static_router = Router::new()
            .fallback_service(serve_dir)
            .layer(middleware::from_fn(cache_static_assets));
        router.fallback_service(static_router)
    } else {
        router
    }
}
