use crate::{
    global::types,
    modules::{
        containers::mapper::{get_container_labels, map_container_status},
        images::dto::Image,
    },
};
use chrono::{DateTime, TimeZone, Utc};
use serde::Serialize;
use serde_json::{Value, json};
use std::collections::HashMap;

#[derive(Debug, Serialize)]
pub struct Process {
    pub user_type: String,
    pub pid: String,
    pub ppid: String,
    pub cpu_utilization: String,
    pub start_time: String,
    pub teletypewriter: String,
    pub cummulative_cpu_time: String,
    pub cmd: String,
}

impl Process {
    pub fn from_json(json: &Value) -> Process {
        return Process {
            user_type: json["uid"].as_str().unwrap_or("").to_string(),
            pid: json["pid"].as_str().unwrap_or("").to_string(),
            ppid: json["ppid"].as_str().unwrap_or("").to_string(),
            cpu_utilization: json["cpu"].as_str().unwrap_or("").to_string(),
            start_time: json["start_time"].as_str().unwrap_or("").to_string(),
            teletypewriter: json["tty"].as_str().unwrap_or("").to_string(),
            cummulative_cpu_time: json["time"].as_str().unwrap_or("").to_string(),
            cmd: json["command"].as_str().unwrap_or("").to_string(),
        };
    }

    pub fn to_json(&self) -> Value {
        return json!({
            "user_type": self.user_type,
            "pid": self.pid,
            "ppid": self.ppid,
            "cpu_utilization": self.cpu_utilization,
            "start_time": self.start_time,
            "teletypewriter": self.teletypewriter,
            "cummulative_cpu_time": self.cummulative_cpu_time,
            "cmd": self.cmd
            }
        );
    }
}

#[derive(Debug, Serialize, Clone)]
pub struct PortMapping {
    pub host_ip: Option<String>,
    pub host_port: Option<String>,
    pub container_port: String,
    pub protocol: String,
}

impl PortMapping {
    pub fn from_json(val: &Value) -> Option<Self> {
        let container_port = val
            .get("container_port")
            .and_then(Value::as_str)?
            .to_string();
        let protocol = val
            .get("protocol")
            .and_then(Value::as_str)
            .unwrap_or("tcp")
            .to_string();
        let host_ip = val.get("host_ip").and_then(Value::as_str).map(String::from);
        let host_port = val
            .get("host_port")
            .and_then(Value::as_str)
            .map(String::from);
        Some(PortMapping {
            host_ip,
            host_port,
            container_port,
            protocol,
        })
    }
}

#[derive(Debug, Serialize, Clone)]
pub struct ContainerMountInfo {
    pub name: Option<String>,
    pub source: String,
    pub destination: String,
    pub r#type: String,
    pub mode: String,
    pub rw: bool,
}

impl ContainerMountInfo {
    pub fn from_json(val: &Value) -> Option<Self> {
        let name = val
            .get("name")
            .or_else(|| val.get("Name"))
            .and_then(Value::as_str)
            .map(String::from);
        let source = val
            .get("source")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        let destination = val
            .get("destination")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        let r#type = val
            .get("type")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        let mode = val
            .get("mode")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        let rw = val.get("rw").and_then(Value::as_bool).unwrap_or(true);
        Some(ContainerMountInfo {
            name,
            source,
            destination,
            r#type,
            mode,
            rw,
        })
    }
}

#[derive(Debug, Serialize, Clone)]
pub struct ContainerHealthLog {
    pub start: String,
    pub end: String,
    pub exit_code: i64,
    pub output: String,
}

#[derive(Debug, Serialize, Clone)]
pub struct ContainerHealth {
    pub status: String,
    pub failing_streak: i64,
    pub logs: Vec<ContainerHealthLog>,
}

impl ContainerHealth {
    pub fn from_json(val: &Value) -> Option<Self> {
        let status = val
            .get("status")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("none"))?
            .to_lowercase();
        let failing_streak = val
            .get("failing_streak")
            .and_then(Value::as_i64)
            .unwrap_or(0);
        let logs = val
            .get("logs")
            .and_then(Value::as_array)
            .map(|arr| {
                arr.iter()
                    .map(|entry| ContainerHealthLog {
                        start: entry
                            .get("start")
                            .and_then(Value::as_str)
                            .unwrap_or("")
                            .to_string(),
                        end: entry
                            .get("end")
                            .and_then(Value::as_str)
                            .unwrap_or("")
                            .to_string(),
                        exit_code: entry.get("exit_code").and_then(Value::as_i64).unwrap_or(0),
                        output: entry
                            .get("output")
                            .and_then(Value::as_str)
                            .unwrap_or("")
                            .to_string(),
                    })
                    .collect()
            })
            .unwrap_or_default();

        Some(ContainerHealth {
            status,
            failing_streak,
            logs,
        })
    }
}

#[derive(Debug, Serialize)]
pub struct Container {
    pub id: String,
    pub host_id: Option<String>,
    pub group_id: Option<String>,
    pub image_id: String,
    pub image: Image,
    pub name: String,
    pub tty: bool,
    pub up_status: String,
    pub status: types::ContainerStatus,
    pub health: Option<ContainerHealth>,
    pub volume: Option<String>,
    pub label: HashMap<String, String>,
    pub command: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: Option<DateTime<Utc>>,
    pub deleted_at: Option<DateTime<Utc>>,
    pub ports: Vec<PortMapping>,
    pub mounts: Vec<ContainerMountInfo>,
    pub networks: Vec<String>,
}

impl Container {
    // serialize from json to container
    pub fn from_json(json: &Value) -> Container {
        let ports = if let Some(arr) = json.get("ports").and_then(Value::as_array) {
            arr.iter().filter_map(PortMapping::from_json).collect()
        } else {
            Vec::new()
        };

        let mounts = if let Some(arr) = json.get("mounts").and_then(Value::as_array) {
            arr.iter()
                .filter_map(ContainerMountInfo::from_json)
                .collect()
        } else {
            Vec::new()
        };

        let networks = if let Some(arr) = json.get("networks").and_then(Value::as_array) {
            arr.iter()
                .filter_map(Value::as_str)
                .map(String::from)
                .collect()
        } else {
            Vec::new()
        };

        let health = json.get("health").and_then(ContainerHealth::from_json);

        return Container {
            id: json["id"].as_str().unwrap_or("").to_string(),
            host_id: json["host_id"].as_str().map(String::from),
            group_id: json["group_id"].as_str().map(String::from),
            image_id: json["image_id"].as_str().unwrap_or("").to_string(),
            image: Image::from_json(&json["image"]),
            command: json["command"].as_str().unwrap_or("").to_string(),
            name: json["names"].as_str().unwrap_or("").to_string(),
            tty: json["tty"].as_bool().unwrap_or(true),
            up_status: json["up_status"].as_str().unwrap_or("").to_string(),
            status: map_container_status(&json["status"]),
            health,
            volume: json["volume"].as_str().map(String::from),
            label: get_container_labels(&json["labels"]),
            created_at: Utc
                .timestamp_opt(json["created_at"].as_i64().unwrap_or(0), 0)
                .unwrap(),
            updated_at: json["updated_at"]
                .as_str()
                .and_then(|s| s.parse::<DateTime<Utc>>().ok()),
            deleted_at: json["deleted_at"]
                .as_str()
                .and_then(|s| s.parse::<DateTime<Utc>>().ok()),
            ports,
            mounts,
            networks,
        };
    }

    // deserialize from Container struct to json
    pub fn to_json(&self) -> Value {
        return json!({
            "id": self.id,
            "host_id": self.host_id,
            "group_id": self.group_id,
            "image_id": self.image_id,
            "name": self.name,
            "image": self.image.to_json(),
            "tty": self.tty,
            "up_status": self.up_status,
            "status": self.status,
            "health": self.health,
            "volume": self.volume,
            "label": self.label,
            "commad": self.command,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
            "deleted_at": self.deleted_at,
            "ports": self.ports,
            "mounts": self.mounts,
            "networks": self.networks,
            }
        );
    }
}
