use std::fs::{self, OpenOptions};
use std::io::Write;
use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};

use base64::{Engine as _, engine::general_purpose::STANDARD as BASE64};
use ring::aead::{self, Aad, LessSafeKey, Nonce, UnboundKey};
use ring::digest;
use ring::rand::{SecureRandom, SystemRandom};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

use crate::global::config::{HOSTS_KEY_ENV, HOSTS_KEY_FILE_PATH};
use crate::global::utils::id_gen::gen_id;

const STORE_AAD: &[u8] = b"beacon-hosts-store-v1";
const KEY_DERIVE_DOMAIN: &[u8] = b"beacon-hosts-key-v1:";
const ENVELOPE_VERSION: u8 = 1;
const ENVELOPE_ALG: &str = "AES-256-GCM";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EncryptedHostEnvelope {
    pub version: u8,
    pub alg: String,
    pub nonce: String,
    pub data: String,
}

fn ensure_secure_dir(path: &Path) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create directory {}: {e}", parent.display()))?;
            let _ = fs::set_permissions(parent, fs::Permissions::from_mode(0o700));
        }
    }
    Ok(())
}

fn write_atomic_0600(path: &Path, bytes: &[u8]) -> Result<(), String> {
    ensure_secure_dir(path)?;

    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("hosts");
    let tmp_path = path.with_file_name(format!(".{file_name}.tmp.{}", gen_id()));

    let write_res = (|| -> Result<(), String> {
        let mut file = OpenOptions::new()
            .create_new(true)
            .write(true)
            .mode(0o600)
            .open(&tmp_path)
            .map_err(|e| format!("Failed to create temp file {}: {e}", tmp_path.display()))?;
        file.write_all(bytes)
            .map_err(|e| format!("Failed to write {}: {e}", tmp_path.display()))?;
        file.sync_all()
            .map_err(|e| format!("Failed to sync {}: {e}", tmp_path.display()))?;
        Ok(())
    })();

    if let Err(err) = write_res {
        let _ = fs::remove_file(&tmp_path);
        return Err(err);
    }

    if let Err(e) = fs::rename(&tmp_path, path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("Failed to persist {}: {e}", path.display()));
    }

    let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    Ok(())
}

fn derive_key_from_secret(secret: &[u8]) -> [u8; 32] {
    let mut ctx = digest::Context::new(&digest::SHA256);
    ctx.update(KEY_DERIVE_DOMAIN);
    ctx.update(secret);
    let out = ctx.finish();
    let mut key = [0u8; 32];
    key.copy_from_slice(out.as_ref());
    key
}

fn default_key_file_for_store(store_path: &Path) -> PathBuf {
    let env_key_path = HOSTS_KEY_FILE_PATH.trim();
    if !env_key_path.is_empty() {
        return PathBuf::from(env_key_path);
    }

    let stem = store_path
        .file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("hosts");
    store_path.with_file_name(format!(".{stem}.key"))
}

fn resolve_master_key(
    store_path: &Path,
    explicit_secret: Option<&str>,
) -> Result<[u8; 32], String> {
    if let Some(secret) = explicit_secret.map(str::trim).filter(|s| !s.is_empty()) {
        return Ok(derive_key_from_secret(secret.as_bytes()));
    }

    let env_secret = HOSTS_KEY_ENV.trim();
    if !env_secret.is_empty() {
        return Ok(derive_key_from_secret(env_secret.as_bytes()));
    }

    let key_path = default_key_file_for_store(store_path);
    if key_path.exists() {
        let raw = fs::read_to_string(&key_path)
            .map_err(|e| format!("Failed to read hosts key file {}: {e}", key_path.display()))?;
        let _ = fs::set_permissions(&key_path, fs::Permissions::from_mode(0o600));
        let decoded = BASE64
            .decode(raw.trim())
            .map_err(|e| format!("Invalid base64 in hosts key file: {e}"))?;
        if decoded.len() != 32 {
            return Err("Hosts key file has invalid length (expected 32 bytes)".to_string());
        }
        let mut key = [0u8; 32];
        key.copy_from_slice(&decoded);
        return Ok(key);
    }

    let rng = SystemRandom::new();
    let mut key = [0u8; 32];
    rng.fill(&mut key)
        .map_err(|_| "Failed to generate random master key".to_string())?;

    let encoded = BASE64.encode(key);
    write_atomic_0600(&key_path, encoded.as_bytes())?;
    Ok(key)
}

pub fn encrypt_json_bytes(key: &[u8; 32], plaintext: &[u8]) -> Result<EncryptedHostEnvelope, String> {
    let unbound = UnboundKey::new(&aead::AES_256_GCM, key)
        .map_err(|_| "Failed to initialize AES-256-GCM key".to_string())?;
    let less_safe = LessSafeKey::new(unbound);

    let rng = SystemRandom::new();
    let mut nonce_bytes = [0u8; 12];
    rng.fill(&mut nonce_bytes)
        .map_err(|_| "Failed to generate random nonce".to_string())?;

    let nonce = Nonce::assume_unique_for_key(nonce_bytes);
    let mut buffer = plaintext.to_vec();
    less_safe
        .seal_in_place_append_tag(nonce, Aad::from(STORE_AAD), &mut buffer)
        .map_err(|_| "Failed to encrypt hosts store".to_string())?;

    Ok(EncryptedHostEnvelope {
        version: ENVELOPE_VERSION,
        alg: ENVELOPE_ALG.to_string(),
        nonce: BASE64.encode(nonce_bytes),
        data: BASE64.encode(buffer),
    })
}

pub fn decrypt_json_bytes(
    key: &[u8; 32],
    envelope: &EncryptedHostEnvelope,
) -> Result<Vec<u8>, String> {
    if envelope.version != ENVELOPE_VERSION || envelope.alg != ENVELOPE_ALG {
        return Err(format!(
            "Unsupported encrypted hosts format (v{}, {})",
            envelope.version, envelope.alg
        ));
    }

    let nonce_vec = BASE64
        .decode(envelope.nonce.trim())
        .map_err(|e| format!("Invalid nonce encoding: {e}"))?;
    let nonce_bytes: [u8; 12] = nonce_vec
        .try_into()
        .map_err(|_| "Invalid AES-GCM nonce length".to_string())?;

    let mut ciphertext = BASE64
        .decode(envelope.data.trim())
        .map_err(|e| format!("Invalid ciphertext encoding: {e}"))?;

    let unbound = UnboundKey::new(&aead::AES_256_GCM, key)
        .map_err(|_| "Failed to initialize AES-256-GCM key".to_string())?;
    let less_safe = LessSafeKey::new(unbound);
    let nonce = Nonce::assume_unique_for_key(nonce_bytes);

    let plaintext = less_safe
        .open_in_place(nonce, Aad::from(STORE_AAD), &mut ciphertext)
        .map_err(|_| "Failed to decrypt hosts store (wrong key or tampered data)".to_string())?;

    Ok(plaintext.to_vec())
}

pub fn save_encrypted_store<T: Serialize>(
    store_path: &Path,
    value: &T,
    explicit_secret: Option<&str>,
) -> Result<(), String> {
    let key = resolve_master_key(store_path, explicit_secret)?;
    let plaintext = serde_json::to_vec(value)
        .map_err(|e| format!("Failed to serialize hosts store: {e}"))?;
    let envelope = encrypt_json_bytes(&key, &plaintext)?;
    let payload = serde_json::to_string_pretty(&envelope)
        .map_err(|e| format!("Failed to serialize encrypted envelope: {e}"))?;
    write_atomic_0600(store_path, payload.as_bytes())
}

pub fn load_encrypted_store<T: DeserializeOwned>(
    store_path: &Path,
    explicit_secret: Option<&str>,
) -> Result<Option<T>, String> {
    if !store_path.exists() {
        return Ok(None);
    }

    let raw = fs::read_to_string(store_path)
        .map_err(|e| format!("Failed to read {}: {e}", store_path.display()))?;
    if raw.trim().is_empty() {
        return Ok(None);
    }

    if let Ok(envelope) = serde_json::from_str::<EncryptedHostEnvelope>(&raw) {
        let key = resolve_master_key(store_path, explicit_secret)?;
        let plaintext = decrypt_json_bytes(&key, &envelope)?;
        let parsed = serde_json::from_slice::<T>(&plaintext)
            .map_err(|e| format!("Failed to parse decrypted hosts JSON: {e}"))?;
        return Ok(Some(parsed));
    }

    // Legacy plaintext fallback (migrates to encrypted envelope on next write)
    let legacy = serde_json::from_str::<T>(&raw)
        .map_err(|e| format!("Failed to parse {}: {e}", store_path.display()))?;
    Ok(Some(legacy))
}
