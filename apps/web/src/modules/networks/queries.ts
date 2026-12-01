import { query } from "@solidjs/router";
import NetworksAPI from "./api";
import { ApiResponse } from "../containers/types";
import type { NetworkDTO, NetworkInspectDTO } from "./types";

export const listNetworksQuery = query(async (): Promise<NetworkDTO[]> => {
  const response = await NetworksAPI.listNetworks();
  const body = (response?.responseBody as ApiResponse<NetworkDTO[]>)?.body;
  return Array.isArray(body) ? body : [];
}, "listNetworks");

export const inspectNetworkByIDQuery = query(async (id: string): Promise<NetworkInspectDTO | null> => {
  if (!id) return null;
  try {
    const response = await NetworksAPI.inspectNetworkByID(id);
    const rb: any = response?.responseBody;
    const data = rb?.body ?? rb;
    if (!data || Array.isArray(data) || (!data.Id && !data.Name)) return null;
    return data;
  } catch {
    return null;
  }
}, "inspectNetworkById");
