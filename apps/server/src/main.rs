use beacon::bootstrap::{app, server};
use beacon::global::config;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::time::Duration;

fn run_cli_healthcheck() -> ! {
    let port: u16 = config::PORT.parse().unwrap_or(8000);
    let addr: SocketAddr = ([127, 0, 0, 1], port).into();
    let timeout = Duration::from_secs(3);

    let ok = match TcpStream::connect_timeout(&addr, timeout) {
        Ok(mut stream) => {
            let _ = stream.set_read_timeout(Some(timeout));
            let _ = stream.set_write_timeout(Some(timeout));
            let req = format!("GET /health HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n");
            if stream.write_all(req.as_bytes()).is_ok() {
                let mut buf = [0u8; 64];
                if let Ok(n) = stream.read(&mut buf) {
                    let head = String::from_utf8_lossy(&buf[..n]);
                    head.starts_with("HTTP/1.1 200") || head.starts_with("HTTP/1.0 200")
                } else {
                    false
                }
            } else {
                false
            }
        }
        Err(_) => false,
    };

    std::process::exit(if ok { 0 } else { 1 });
}

#[tokio::main]
async fn main() {
    if std::env::args().any(|arg| arg == "--healthcheck") {
        run_cli_healthcheck();
    }

    let (app, shutdown) = app::build_app().await;
    server::run(app, shutdown).await;
}
