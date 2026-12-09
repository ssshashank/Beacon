pub struct HostRoutesName;

impl HostRoutesName {
    pub const LIST_HOSTS: &'static str = r"/";
    pub const DISCOVER_SOCKETS: &'static str = r"/discover";
    pub const TEST_HOST: &'static str = r"/test";
    pub const SAVE_HOST: &'static str = r"/";
    pub const CONNECT_HOST: &'static str = r"/connect";
    pub const ACTIVATE_HOST: &'static str = r"/{id}/activate";
    pub const DELETE_HOST: &'static str = r"/{id}";
}
