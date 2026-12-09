use crate::config::app::AppConfig;
use crate::global::docker::DockerEndpoints;
use axum::response::sse::Event;
use futures_util::{StreamExt, stream::BoxStream};
use std::convert::Infallible;
use tokio_stream::wrappers::BroadcastStream;

pub struct EventService {
    app_config: AppConfig,
}

type FutureImpl = BoxStream<'static, Result<Event, Infallible>>;

impl EventService {
    pub fn new(app_config: AppConfig) -> Self {
        Self { app_config }
    }

    pub async fn stream_events(&self, host_id: Option<&str>) -> FutureImpl {
        let host = match self.app_config.host_registry.resolve(host_id) {
            Ok(h) => h,
            Err(err) => {
                return futures_util::stream::once(async move {
                    Ok(Event::default()
                        .event("error")
                        .data(serde_json::json!({ "error": err }).to_string()))
                })
                .boxed();
            }
        };

        let url = host.url(DockerEndpoints::STREAM_EVENTS);
        let topic = format!("events:{}", host.config.id);

        let (rx, past_events) = self.app_config.event_bus.subscribe_or_spawn(
            &topic,
            host.stream_client.clone(),
            self.app_config.shutdown.clone(),
            url,
        );

        let past_stream = futures_util::stream::iter(
            past_events
                .into_iter()
                .map(|msg| Ok(Event::default().data(msg))),
        );

        let live_stream = BroadcastStream::new(rx)
            .filter_map(|msg| async move { msg.ok().map(|s| Ok(Event::default().data(s))) });

        past_stream.chain(live_stream).boxed()
    }
}
