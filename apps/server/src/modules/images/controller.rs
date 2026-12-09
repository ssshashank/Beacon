use crate::{
    global::dto::ResponseBody,
    modules::images::{dto::Image, services::ImageService},
};
use axum::Json;
use reqwest::StatusCode;
use serde_json::Value;

pub struct ImageController {
    service: ImageService,
}

impl ImageController {
    pub fn new(image_service: ImageService) -> Self {
        Self {
            service: image_service,
        }
    }

    pub async fn get_all_images(&self, host_id: Option<&str>) -> Json<ResponseBody<Vec<Image>>> {
        match self.service.get_all_images(host_id).await {
            Ok(json) => Json(ResponseBody::success(StatusCode::OK, json)),
            Err(_) => Json(ResponseBody::error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "IMAGES_NOT_FOUND",
                "list of images not found",
            )),
        }
    }

    pub async fn inspect_image(&self, host_id: Option<&str>, id: &str) -> Json<Value> {
        match self.service.inspect_image(host_id, id).await {
            Ok(json) => Json(json),
            Err(e) => {
                eprintln!("Error talking to Docker socket: {e}");
                Json(Value::Array(vec![]))
            }
        }
    }

    pub async fn get_image_attestation(&self, host_id: Option<&str>, id: &str) -> Json<Value> {
        match self.service.get_image_attestation(host_id, id).await {
            Ok(json) => Json(json),
            Err(e) => {
                eprintln!("Error talking to Docker socket: {e}");
                Json(Value::Array(vec![]))
            }
        }
    }

    pub async fn get_image_history(&self, host_id: Option<&str>, id: &str) -> Json<Value> {
        match self.service.get_image_history(host_id, id).await {
            Ok(json) => Json(json),
            Err(e) => {
                eprintln!("Error talking to Docker socket: {e}");
                Json(Value::Array(vec![]))
            }
        }
    }

    pub async fn delete_image(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Json<ResponseBody<Value>> {
        match self.service.delete_image(host_id, id).await {
            Ok(_) => Json(ResponseBody::success(
                StatusCode::OK,
                serde_json::json!({ "id": id, "status": "deleted" }),
            )),
            Err(e) => {
                eprintln!("Error deleting image {id}: {e}");
                Json(ResponseBody::error(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "DELETE_IMAGE_FAILED",
                    e.to_string(),
                ))
            }
        }
    }

    pub async fn export_image(
        &self,
        host_id: Option<&str>,
        id: &str,
    ) -> Json<ResponseBody<Value>> {
        match self.service.export_image(host_id, id).await {
            Ok(val) => Json(ResponseBody::success(StatusCode::OK, val)),
            Err(e) => {
                eprintln!("Error exporting image {id}: {e}");
                Json(ResponseBody::error(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "EXPORT_IMAGE_FAILED",
                    e.to_string(),
                ))
            }
        }
    }
}
