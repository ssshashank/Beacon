import { query } from "@solidjs/router";
import VolumesAPI from "./api";
import { ApiResponse } from "../containers/types";
import type { VolumeDTO, VolumeInspectDTO } from "./types";

export const listVolumesQuery = query(async (): Promise<VolumeDTO[]> => {
  const response = await VolumesAPI.listVolumes();
  const body = (response?.responseBody as ApiResponse<VolumeDTO[]>)?.body;
  return Array.isArray(body) ? body : [];
}, "listVolumes");

export const inspectVolumeByNameQuery = query(async (name: string): Promise<VolumeInspectDTO | null> => {
  if (!name) return null;
  try {
    const response = await VolumesAPI.inspectVolumeByName(name);
    const rb: any = response?.responseBody;
    const data = rb?.body ?? rb;
    if (!data || Array.isArray(data) || !data.Name) return null;
    return data;
  } catch {
    return null;
  }
}, "inspectVolumeByName");
