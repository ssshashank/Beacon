import { query } from "@solidjs/router";
import ContainerAPI from "./api";
import { formatContainerData } from "./mapper";
import { ApiResponse, ComposeDTO, ContainerDetailDTO, ProcessDTO } from "./types";

export const listContainersQuery = query(async (): Promise<ComposeDTO[]> => {
  const response = await ContainerAPI.listContainers();
  const body = (response?.responseBody as ApiResponse<ContainerDetailDTO[]>)?.body;
  return formatContainerData(body ?? []);
}, "listContainers");

export const inspectContainerByIDQuery = query(async (id: string): Promise<ContainerDetailDTO | null> => {
  if (!id) return null;
  try {
    const response = await ContainerAPI.inspectContainerByID(id);
    const body = (response?.responseBody as ApiResponse<ContainerDetailDTO>)?.body;
    return body && body.id ? body : null;
  } catch {
    return null;
  }
}, 'inspectContainer');

export const getAllProcessRunningInContainerQuery = query(async (id: string): Promise<ProcessDTO[]> => {
  const response = await ContainerAPI.getAllProcessRunningInContainer(id);
  return (response?.responseBody as ApiResponse<ProcessDTO[]>)?.body ?? [];
}, 'allProcessRunning');

export const getChangesOnFileSystemQuery = query(async (id: string): Promise<any> => {
  const response = await ContainerAPI.getChangesOnFileSystem(id);
  return response.responseBody;
}, 'fileSystemChanges');

export const exportAContainerQuery = query(async (id: string): Promise<any> => {
  const response = await ContainerAPI.exportAContainer(id);
  return response.responseBody;
}, 'exportAContainer');

export const getContainerResourceUsageStatsQuery = query(async (id: string): Promise<any> => {
  const response = await ContainerAPI.getContainersResoureceUsageStats(id);
  return response.responseBody;
}, 'containerResourceUsageStats')

export const startContainer= async (id: string): Promise<any> => {
  const response = await ContainerAPI.startContainer(id);
  return response.responseBody;
};

export const stopContainer = async (id: string): Promise<any> => {
  const response = await ContainerAPI.stopContainer(id);
  return response.responseBody;
};

export const restartContainer = async (id: string): Promise<any> => {
  const response = await ContainerAPI.restartContainer(id);
  return response.responseBody;
};

export const deleteContainer = async (id: string): Promise<any> => {
  const response = await ContainerAPI.deleteContainer(id);
  return response.responseBody;
};
