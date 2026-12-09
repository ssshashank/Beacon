use std::time::{SystemTime, UNIX_EPOCH};

pub fn gen_id() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("system clock is before Unix epoch")
        .as_nanos();

    // Simple xorshift-style pseudo-random value, seeded by the timestamp.
    let mut random = nanos as u64;
    random ^= random << 13;
    random ^= random >> 7;
    random ^= random << 17;

    let id = format!("ID-{nanos}-{random}");
    id
}
