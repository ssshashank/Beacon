use axum::{
    extract::{FromRequestParts, Query},
    http::{HeaderName, request::Parts},
};
use serde::Deserialize;
use std::convert::Infallible;

pub static HOST_HEADER: HeaderName = HeaderName::from_static("x-beacon-host");

#[derive(Debug, Default, Deserialize)]
struct HostQuery {
    host: Option<String>,
}

/// Extracts target Docker host ID from `X-Beacon-Host` header or `?host=` query param.
/// Falls back to `None` (which resolves to the active host in `HostRegistry`).
#[derive(Debug, Clone, Default)]
pub struct HostSelector(pub Option<String>);

impl HostSelector {
    pub fn as_deref(&self) -> Option<&str> {
        self.0.as_deref()
    }
}

impl<S> FromRequestParts<S> for HostSelector
where
    S: Send + Sync,
{
    type Rejection = Infallible;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        if let Some(val) = parts
            .headers
            .get(&HOST_HEADER)
            .and_then(|v| v.to_str().ok())
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            return Ok(Self(Some(val.to_string())));
        }

        if let Ok(Query(q)) = Query::<HostQuery>::from_request_parts(parts, state).await {
            if let Some(h) = q
                .host
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
            {
                return Ok(Self(Some(h)));
            }
        }

        Ok(Self(None))
    }
}
