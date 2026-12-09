use crate::config::host_registry::HostRegistry;
use crate::global::event_bus::EventBus;
use tokio::sync::broadcast;
use tokio_util::sync::CancellationToken;

#[derive(Clone)]
pub struct AppConfig {
    pub host_registry: HostRegistry,
    pub event_tx: broadcast::Sender<String>,
    pub shutdown: CancellationToken,
    pub event_bus: EventBus,
}
