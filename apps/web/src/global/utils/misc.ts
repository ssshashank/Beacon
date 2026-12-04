import { PortMappingDTO } from "../../modules/containers/types";

export const handleOpenPort = (e: MouseEvent, ports?: PortMappingDTO[]) => {
  e.stopPropagation();
  if (!ports || ports.length === 0) return;
  const mapped = ports.find((p) => p.host_port);
  if (mapped?.host_port) {
    const host = mapped.host_ip && mapped.host_ip !== "0.0.0.0" ? mapped.host_ip : "localhost";
    window.open(`http://${host}:${mapped.host_port}`, "_blank");
  }
};
