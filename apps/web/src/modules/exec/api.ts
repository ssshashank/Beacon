"use server";
import { ApiFactory } from "../../global/services/http";
import { type HttpResponse } from "../../global/constants/network";

const ExecAPI = {
  inspectAnExecByID: async (id: string) => ApiFactory.get<HttpResponse>(`/exec/inspectExec/${id}`),
  createAnExecByContainerID: async (
    id: string,
    path: string = "/",
    cmd?: string[]
  ) => {
    const dirPath = path.endsWith("/") ? path : `${path}/`;
    const execCmd = cmd ?? ["ls", "-la", dirPath];
    return ApiFactory.post<HttpResponse>(`/exec/create/containers/${id}`, {
      AttachStdout: true,
      AttachStderr: true,
      Tty: false,
      Cmd: execCmd,
    });
  },
  readFileByContainerID: async (id: string, path: string, maxBytes: number = 262144) =>
    ExecAPI.createAnExecByContainerID(id, path, [
      "sh",
      "-c",
      `if command -v awk >/dev/null 2>&1; then head -c ${maxBytes} "$1" 2>/dev/null | awk '{print NR "\\t" $0}'; elif cat -n </dev/null >/dev/null 2>&1; then head -c ${maxBytes} "$1" | cat -n; else head -c ${maxBytes} "$1" 2>/dev/null || cat "$1"; fi`,
      "_",
      path,
    ]),
};

export default ExecAPI;
