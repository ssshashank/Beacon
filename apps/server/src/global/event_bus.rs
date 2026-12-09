use futures_util::StreamExt;
use papaya::HashMap;
use reqwest::Client;
use serde_json::json;
use std::collections::VecDeque;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::sync::broadcast;
use tokio_util::sync::CancellationToken;

const CHANNEL_CAPACITY: usize = 1000;
const BUFFER_CAPACITY: usize = 100;

#[derive(Clone)]
pub struct TopicChannel {
    pub tx: broadcast::Sender<String>,
    pub buffer: Arc<Mutex<VecDeque<String>>>,
}

impl TopicChannel {
    pub fn new() -> Self {
        let (tx, _) = broadcast::channel(CHANNEL_CAPACITY);
        Self {
            tx,
            buffer: Arc::new(Mutex::new(VecDeque::with_capacity(BUFFER_CAPACITY))),
        }
    }
}

impl Default for TopicChannel {
    fn default() -> Self {
        Self::new()
    }
}

// Event bus of broadcast channels with replay buffer support

#[derive(Clone)]
pub struct EventBus {
    channels: Arc<HashMap<String, TopicChannel>>,
}

impl EventBus {
    pub fn new() -> Self {
        Self {
            channels: Arc::new(HashMap::new()),
        }
    }

    // Subscribes to the channel for `topic`, returning (live_receiver, past_messages)
    pub fn subscribe_or_spawn(
        &self,
        topic: &str,
        client: Client,
        shutdown: CancellationToken,
        url: String,
    ) -> (broadcast::Receiver<String>, Vec<String>) {
        let pinned = self.channels.pin();

        if let Some(channel) = pinned.get(topic) {
            let past_messages = {
                let buf = channel.buffer.lock().unwrap();
                buf.iter().cloned().collect::<Vec<_>>()
            };
            return (channel.tx.subscribe(), past_messages);
        }

        let channel = TopicChannel::new();
        match pinned.try_insert(topic.to_string(), channel) {
            Ok(channel_ref) => {
                let channels = self.channels.clone();
                let topic_str = topic.to_string();
                spawn_listener(
                    client,
                    channel_ref.tx.clone(),
                    channel_ref.buffer.clone(),
                    shutdown,
                    url,
                    None,
                    Some(Box::new(move || {
                        channels.pin().remove(&topic_str);
                    })),
                );
                (channel_ref.tx.subscribe(), Vec::new())
            }
            Err(err) => {
                let past_messages = {
                    let buf = err.current.buffer.lock().unwrap();
                    buf.iter().cloned().collect::<Vec<_>>()
                };
                (err.current.tx.subscribe(), past_messages)
            }
        }
    }

    // Subscribes or spawns a POST stream (e.g. for Docker exec start)
    pub fn subscribe_or_spawn_post(
        &self,
        topic: &str,
        client: Client,
        shutdown: CancellationToken,
        url: String,
        payload: serde_json::Value,
    ) -> (broadcast::Receiver<String>, Vec<String>) {
        let pinned = self.channels.pin();

        if let Some(channel) = pinned.get(topic) {
            let past_messages = {
                let buf = channel.buffer.lock().unwrap();
                buf.iter().cloned().collect::<Vec<_>>()
            };
            return (channel.tx.subscribe(), past_messages);
        }

        let channel = TopicChannel::new();
        match pinned.try_insert(topic.to_string(), channel) {
            Ok(channel_ref) => {
                let channels = self.channels.clone();
                let topic_str = topic.to_string();
                spawn_listener(
                    client,
                    channel_ref.tx.clone(),
                    channel_ref.buffer.clone(),
                    shutdown,
                    url,
                    Some(payload),
                    Some(Box::new(move || {
                        channels.pin().remove(&topic_str);
                    })),
                );
                (channel_ref.tx.subscribe(), Vec::new())
            }
            Err(err) => {
                let past_messages = {
                    let buf = err.current.buffer.lock().unwrap();
                    buf.iter().cloned().collect::<Vec<_>>()
                };
                (err.current.tx.subscribe(), past_messages)
            }
        }
    }
}

impl Default for EventBus {
    fn default() -> Self {
        Self::new()
    }
}

fn decode_percent(s: &str) -> String {
    let mut result = String::with_capacity(s.len());
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '%' {
            let h1 = chars.next();
            let h2 = chars.next();
            if let (Some(c1), Some(c2)) = (h1, h2) {
                if let Ok(byte) = u8::from_str_radix(&format!("{}{}", c1, c2), 16) {
                    result.push(byte as char);
                    continue;
                }
            }
        }
        result.push(c);
    }
    result
}

// Single long-lived task that owns one Docker connection and fans every event
async fn wait_until_idle(tx: &broadcast::Sender<String>) {
    let mut interval = tokio::time::interval(Duration::from_secs(15));
    interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    // Skip immediate first tick so a newly spawned subscriber has time to attach.
    interval.tick().await;
    let mut consecutive_idle = 0u8;

    loop {
        interval.tick().await;
        if tx.receiver_count() == 0 {
            consecutive_idle = consecutive_idle.saturating_add(1);
            if consecutive_idle >= 2 {
                return;
            }
        } else {
            consecutive_idle = 0;
        }
    }
}

pub fn spawn_listener(
    client: Client,
    tx: broadcast::Sender<String>,
    buffer: Arc<Mutex<VecDeque<String>>>,
    shutdown: CancellationToken,
    url: String,
    payload: Option<serde_json::Value>,
    on_exit: Option<Box<dyn FnOnce() + Send + 'static>>,
) {
    tokio::spawn(async move {
        let is_logs = url.contains("/logs");
        let is_exec = url.contains("/exec/") && url.contains("/start");
        let is_archive = url.contains("/archive");
        let is_oneshot = is_logs || is_exec || is_archive;
        let mut backoff = Duration::from_millis(250);

        loop {
            tokio::select! {
                _ = shutdown.cancelled() => break,
                _ = async {
                    if is_oneshot {
                        std::future::pending::<()>().await;
                    } else {
                        wait_until_idle(&tx).await;
                    }
                } => break,
                received = poll_once(&client, &tx, &buffer, &url, payload.as_ref()) => {
                    // For container logs, exec, and archive: once stream terminates,
                    // break out instead of repeatedly re-fetching in an infinite loop!
                    if is_oneshot {
                        break;
                    }
                    backoff = if received {
                        Duration::from_millis(250)
                    } else {
                        (backoff * 2).min(Duration::from_secs(5))
                    };
                    tokio::select! {
                        _ = shutdown.cancelled() => break,
                        _ = tokio::time::sleep(backoff) => {}
                    }
                }
            }
        }
        if is_exec || is_archive {
            let _ = tx.send(json!({"event": "end", "status": "completed"}).to_string());
        }
        if let Some(cleanup) = on_exit {
            cleanup();
        }
    });
}

async fn poll_once(
    client: &Client,
    tx: &broadcast::Sender<String>,
    buffer: &Arc<Mutex<VecDeque<String>>>,
    url: &str,
    payload: Option<&serde_json::Value>,
) -> bool {
    let mut received = false;
    let req = if let Some(body) = payload {
        client.post(url).json(body)
    } else {
        client.get(url)
    };

    if let Ok(response) = req.send().await {
        let mut stream = response.bytes_stream();
        let is_archive = url.contains("/archive");
        let is_multiplexed =
            url.contains("/logs") || (url.contains("/exec/") && url.contains("/start"));

        let mut tar_buffer = Vec::new();
        let mut multiplex_buffer = Vec::new();
        let mut line_buffer = Vec::new();
        let mut tar_seen = std::collections::HashSet::new();
        let mut tar_root: Option<String> = None;
        let target_dir = if is_archive {
            let raw_path = url
                .split("path=")
                .nth(1)
                .unwrap_or("")
                .split('&')
                .next()
                .unwrap_or("");
            let decoded = decode_percent(raw_path);
            decoded.trim_matches('/').to_string()
        } else {
            String::new()
        };

        while let Some(chunk) = stream.next().await {
            let Ok(bytes) = chunk else { break };
            if bytes.is_empty() {
                continue;
            }
            received = true;

            if is_archive {
                tar_buffer.extend_from_slice(&bytes);
                while tar_buffer.len() >= 512 {
                    if tar_buffer[..512].iter().all(|&b| b == 0) {
                        tar_buffer.drain(..512);
                        continue;
                    }

                    let (raw_name, kind, size, mtime, is_metadata) =
                        parse_tar_header_block(&tar_buffer[..512]);
                    let content_bytes = ((size + 511) / 512) * 512;
                    let total_entry_bytes = 512 + content_bytes as usize;

                    if tar_buffer.len() < total_entry_bytes {
                        break;
                    }

                    if !is_metadata {
                        let clean_name = raw_name
                            .trim_matches('/')
                            .trim_start_matches("./")
                            .to_string();

                        if let Some(rel_path) = resolve_tar_relative_path(
                            &clean_name,
                            &kind,
                            &target_dir,
                            &mut tar_root,
                        ) {
                            let mut segments = rel_path.split('/');
                            if let Some(first_seg) = segments.next() {
                                if !first_seg.is_empty()
                                    && first_seg != "."
                                    && first_seg != ".."
                                    && !tar_seen.contains(first_seg)
                                {
                                    tar_seen.insert(first_seg.to_string());
                                    let is_folder = kind == "Folder" || segments.next().is_some();
                                    let modified_date = if mtime > 0 {
                                        chrono::DateTime::from_timestamp(mtime, 0)
                                            .map(|dt| dt.format("%d %b %H:%M").to_string())
                                            .unwrap_or_default()
                                    } else {
                                        String::new()
                                    };

                                    let exec = crate::modules::exec::dto::Exec {
                                        name: first_seg.to_string(),
                                        modified_date,
                                        user_type: "root".to_string(),
                                        size: format_tar_size(size, is_folder),
                                        kind: if is_folder {
                                            "Folder".to_string()
                                        } else {
                                            "File".to_string()
                                        },
                                    };

                                    let data = exec.to_json().to_string();
                                    if let Ok(mut buf) = buffer.lock() {
                                        if buf.len() >= BUFFER_CAPACITY {
                                            buf.pop_front();
                                        }
                                        buf.push_back(data.clone());
                                    }
                                    let _ = tx.send(data);
                                }
                            }
                        }
                    }

                    tar_buffer.drain(..total_entry_bytes);
                }
            } else if is_multiplexed {
                let frames = drain_docker_log_frames(&mut multiplex_buffer, &bytes);
                emit_multiplexed_frames(&buffer, tx, frames);
            } else {
                for line in drain_complete_lines(&mut line_buffer, &bytes) {
                    let _ = tx.send(line);
                }
            }
        }

        if is_multiplexed {
            let frames = flush_docker_log_frames(&mut multiplex_buffer);
            emit_multiplexed_frames(&buffer, tx, frames);
        }

        if let Some(trailing) = flush_trailing_json_line(&mut line_buffer) {
            let _ = tx.send(trailing);
        }
    }

    received
}

/// Resolves a tar entry path relative to the requested `target_dir`.
/// Docker `/archive?path=/a/b` roots tar entries at the basename (`b/...`) or resolved
/// symlink target basename rather than the full `a/b` path.
fn resolve_tar_relative_path<'a>(
    clean_name: &'a str,
    kind: &str,
    target_dir: &str,
    tar_root: &mut Option<String>,
) -> Option<&'a str> {
    if clean_name.is_empty() || clean_name == "." || clean_name == ".." {
        return None;
    }

    if target_dir.is_empty() {
        return Some(clean_name);
    }

    let target_basename = target_dir.rsplit('/').next().unwrap_or("");
    if clean_name == target_dir
        || (!target_basename.is_empty() && clean_name == target_basename && kind == "Folder")
        || (tar_root.is_none() && !clean_name.contains('/') && kind == "Folder")
    {
        if tar_root.is_none() {
            *tar_root = Some(clean_name.to_string());
        }
        return None;
    }

    if let Some(rest) = clean_name.strip_prefix(target_dir).and_then(|r| r.strip_prefix('/')) {
        return (!rest.is_empty()).then_some(rest);
    }

    if let Some(root) = tar_root.as_deref() {
        if let Some(rest) = clean_name.strip_prefix(root).and_then(|r| r.strip_prefix('/')) {
            return (!rest.is_empty()).then_some(rest);
        }
    }

    if !target_basename.is_empty() {
        if let Some(rest) = clean_name
            .strip_prefix(target_basename)
            .and_then(|r| r.strip_prefix('/'))
        {
            if tar_root.is_none() {
                *tar_root = Some(target_basename.to_string());
            }
            return (!rest.is_empty()).then_some(rest);
        }
    }

    if tar_root.is_none() {
        if let Some((first, rest)) = clean_name.split_once('/') {
            *tar_root = Some(first.to_string());
            return (!rest.is_empty()).then_some(rest);
        }
    }

    None
}

fn parse_tar_header_block(header: &[u8]) -> (String, String, u64, i64, bool) {
    let name_end = header[0..100].iter().position(|&b| b == 0).unwrap_or(100);
    let name_part = String::from_utf8_lossy(&header[0..name_end])
        .trim_matches('\0')
        .trim()
        .to_string();

    let raw_name = if header.len() >= 500 && header[345] != 0 {
        let prefix_end = header[345..500].iter().position(|&b| b == 0).unwrap_or(155);
        let prefix = String::from_utf8_lossy(&header[345..345 + prefix_end])
            .trim_matches('\0')
            .trim()
            .to_string();
        if !prefix.is_empty() {
            format!("{}/{}", prefix, name_part)
        } else {
            name_part
        }
    } else {
        name_part
    };

    let typeflag = header[156];
    let is_metadata = matches!(typeflag, b'x' | b'g' | b'L' | b'K');
    let kind = match typeflag {
        b'5' => "Folder".to_string(),
        b'2' => "Folder".to_string(),
        _ => {
            if raw_name.ends_with('/') {
                "Folder".to_string()
            } else {
                "File".to_string()
            }
        }
    };

    let size_slice = &header[124..136];
    let size_end = size_slice
        .iter()
        .position(|&b| b == 0 || b == b' ')
        .unwrap_or(12);
    let size_str = std::str::from_utf8(&size_slice[..size_end])
        .unwrap_or("0")
        .trim();
    let size = u64::from_str_radix(size_str, 8).unwrap_or(0);

    let mtime_slice = &header[136..148];
    let mtime_end = mtime_slice
        .iter()
        .position(|&b| b == 0 || b == b' ')
        .unwrap_or(12);
    let mtime_str = std::str::from_utf8(&mtime_slice[..mtime_end])
        .unwrap_or("0")
        .trim();
    let mtime = i64::from_str_radix(mtime_str, 8).unwrap_or(0);

    (raw_name, kind, size, mtime, is_metadata)
}

fn format_tar_size(size: u64, is_dir: bool) -> String {
    if is_dir {
        "-".to_string()
    } else if size == 0 {
        "Zero kB".to_string()
    } else if size < 1024 {
        format!("{} B", size)
    } else if size < 1024 * 1024 {
        format!("{} kB", size / 1024)
    } else {
        format!("{:.1} MB", size as f64 / (1024.0 * 1024.0))
    }
}

fn emit_multiplexed_frames(
    buffer: &Arc<Mutex<VecDeque<String>>>,
    tx: &broadcast::Sender<String>,
    frames: Vec<(String, String)>,
) {
    for (stream_type, message) in frames {
        let data = json!({
            "stream": stream_type,
            "message": message
        })
        .to_string();

        // Buffer the log line into recent history for new/revisiting subscribers
        if let Ok(mut buf) = buffer.lock() {
            if buf.len() >= BUFFER_CAPACITY {
                buf.pop_front();
            }
            buf.push_back(data.clone());
        }

        let _ = tx.send(data);
    }
}

fn push_lines(frames: &mut Vec<(String, String)>, stream_type: &str, payload: &[u8]) {
    let message = String::from_utf8_lossy(payload);
    for line in message.lines() {
        let trimmed = line.trim_end_matches('\r');
        if !trimmed.is_empty() {
            frames.push((stream_type.to_string(), trimmed.to_string()));
        }
    }
}

fn is_multiplex_header_prefix(bytes: &[u8]) -> bool {
    if bytes.is_empty() {
        return true;
    }
    if bytes[0] > 2 {
        return false;
    }
    bytes.iter().skip(1).take(3).all(|&b| b == 0)
}

fn stream_name_from_byte(stream_byte: u8) -> &'static str {
    match stream_byte {
        1 => "stdout",
        2 => "stderr",
        _ => "stdin",
    }
}

// Incrementally parses Docker multiplexed 8-byte frames across arbitrary HTTP chunk boundaries:
// Byte 0: 1 = stdout, 2 = stderr, 0 = stdin
// Bytes 1..4: unused/zeros
// Bytes 4..8: big-endian frame size
// Bytes 8..: log message payload
// Falls back to newline-delimited raw stdout lines for non-multiplexed (TTY) streams.
pub fn drain_docker_log_frames(buffer: &mut Vec<u8>, chunk: &[u8]) -> Vec<(String, String)> {
    buffer.extend_from_slice(chunk);
    let mut frames = Vec::new();

    loop {
        if buffer.len() < 8 {
            if !is_multiplex_header_prefix(buffer) {
                for line in drain_complete_lines(buffer, &[]) {
                    frames.push(("stdout".to_string(), line));
                }
            }
            break;
        }

        if buffer[0] <= 2 && buffer[1] == 0 && buffer[2] == 0 && buffer[3] == 0 {
            let stream_type = stream_name_from_byte(buffer[0]);
            let payload_size =
                u32::from_be_bytes([buffer[4], buffer[5], buffer[6], buffer[7]]) as usize;
            let total_len = 8usize.saturating_add(payload_size);

            if buffer.len() < total_len {
                // Wait for remaining payload bytes in subsequent HTTP chunks.
                break;
            }

            push_lines(&mut frames, stream_type, &buffer[8..total_len]);
            buffer.drain(..total_len);
        } else {
            for line in drain_complete_lines(buffer, &[]) {
                frames.push(("stdout".to_string(), line));
            }
            break;
        }
    }

    frames
}

pub fn flush_docker_log_frames(buffer: &mut Vec<u8>) -> Vec<(String, String)> {
    let mut frames = drain_docker_log_frames(buffer, &[]);
    if buffer.is_empty() {
        return frames;
    }

    if buffer.len() >= 8 && buffer[0] <= 2 && buffer[1] == 0 && buffer[2] == 0 && buffer[3] == 0 {
        let stream_type = stream_name_from_byte(buffer[0]);
        push_lines(&mut frames, stream_type, &buffer[8..]);
    } else {
        push_lines(&mut frames, "stdout", buffer);
    }
    buffer.clear();
    frames
}

/// Appends incoming stream bytes to `line_buffer` and returns all complete `\n`-delimited lines.
fn drain_complete_lines(line_buffer: &mut Vec<u8>, chunk: &[u8]) -> Vec<String> {
    line_buffer.extend_from_slice(chunk);
    let mut lines = Vec::new();

    while let Some(pos) = line_buffer.iter().position(|&b| b == b'\n') {
        let raw_line: Vec<u8> = line_buffer.drain(..=pos).collect();
        let line = String::from_utf8_lossy(&raw_line);
        let trimmed = line.trim();
        if !trimmed.is_empty() {
            lines.push(trimmed.to_string());
        }
    }

    lines
}

/// Emits a trailing unterminated buffer at EOF only if it forms a complete JSON payload.
fn flush_trailing_json_line(line_buffer: &mut Vec<u8>) -> Option<String> {
    if line_buffer.is_empty() {
        return None;
    }

    let raw = std::mem::take(line_buffer);
    let line = String::from_utf8_lossy(&raw);
    let trimmed = line.trim();
    if trimmed.is_empty() {
        return None;
    }

    serde_json::from_str::<serde_json::Value>(trimmed)
        .ok()
        .map(|_| trimmed.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_docker_frame(stream_type: u8, payload: &[u8]) -> Vec<u8> {
        let mut frame = Vec::with_capacity(8 + payload.len());
        frame.push(stream_type);
        frame.extend_from_slice(&[0, 0, 0]);
        frame.extend_from_slice(&(payload.len() as u32).to_be_bytes());
        frame.extend_from_slice(payload);
        frame
    }

    #[test]
    fn reassembles_frame_split_across_http_chunks_without_corrupting_next_header() {
        let line1 = b"2026-12-09T13:53:54.513222Z 2026-12-09 13:53:54.513222+00:00 [notice] alarm_handler: {set,{system_memory_high_watermark,[]}}\n";
        // Payload length >= 128 so its size byte in the 8-byte header is >= 0x80
        let line2 = b"2026-12-09T17:20:15.885349341Z 2026-12-09 17:20:15.881605+00:00 [notice] <0.86.0> alarm_handler: {clear,system_memory_high_watermark}\n";
        assert!(line2.len() >= 128);

        let mut combined = make_docker_frame(1, line1);
        combined.extend_from_slice(&make_docker_frame(1, line2));

        // Split right inside line1's payload ("watermar" | "k,[]}}")
        let split_at = 8 + line1.len() - 7;
        let chunk1 = &combined[..split_at];
        let chunk2 = &combined[split_at..];

        let mut buf = Vec::new();
        let first = drain_docker_log_frames(&mut buf, chunk1);
        assert!(first.is_empty());

        let second = drain_docker_log_frames(&mut buf, chunk2);
        assert_eq!(
            second,
            vec![
                (
                    "stdout".to_string(),
                    "2026-12-09T13:53:54.513222Z 2026-12-09 13:53:54.513222+00:00 [notice] alarm_handler: {set,{system_memory_high_watermark,[]}}".to_string()
                ),
                (
                    "stdout".to_string(),
                    "2026-12-09T17:20:15.885349341Z 2026-12-09 17:20:15.881605+00:00 [notice] <0.86.0> alarm_handler: {clear,system_memory_high_watermark}".to_string()
                ),
            ]
        );
        assert!(buf.is_empty());
    }

    #[test]
    fn reassembles_split_8_byte_header_and_mixed_streams() {
        let mut combined = make_docker_frame(1, b"out line\n");
        combined.extend_from_slice(&make_docker_frame(2, b"err line\n"));

        let mut buf = Vec::new();
        // Split inside the first 8-byte header (only 3 bytes)
        assert!(drain_docker_log_frames(&mut buf, &combined[..3]).is_empty());
        let out = drain_docker_log_frames(&mut buf, &combined[3..]);
        assert_eq!(
            out,
            vec![
                ("stdout".to_string(), "out line".to_string()),
                ("stderr".to_string(), "err line".to_string()),
            ]
        );
        assert!(buf.is_empty());
    }

    #[test]
    fn handles_non_multiplexed_tty_lines_and_eof_flush() {
        let mut buf = Vec::new();
        assert!(drain_docker_log_frames(&mut buf, b"hel").is_empty());
        assert_eq!(
            drain_docker_log_frames(&mut buf, b"lo\ntrail"),
            vec![("stdout".to_string(), "hello".to_string())]
        );
        assert_eq!(
            flush_docker_log_frames(&mut buf),
            vec![("stdout".to_string(), "trail".to_string())]
        );
        assert!(buf.is_empty());
    }
}
