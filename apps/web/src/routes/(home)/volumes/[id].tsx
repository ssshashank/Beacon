import { createMemo, createSignal, lazy, Loading, Show } from "solid-js";
import { revalidate, useLocation, useNavigate, useParams } from "@solidjs/router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../global/components/_common/tabs";
import { StatusDot } from "../../../global/components/_common/statusDot";
import { Button } from "../../../global/components/_common/button";
import { Copyable } from "../../../global/components/_common/copyable";
import { NotFoundState } from "../../../global/components/_common/emptyState";
import { BeaconLoader } from "../../../global/components/_common/loader";
import { VolumeIcon } from "../../../global/components/_icons/volume";
import { TrashIcon } from "../../../global/components/_icons/trash";
import { inspectVolumeByNameQuery, listVolumesQuery } from "../../../modules/volumes/queries";
import { createBGColorGenerator } from "../../../global/reactivity/createBgColor";
import { ContainerStatus } from "../../../modules/containers/constant";
import { listContainersQuery } from "../../../modules/containers/queries";
import VolumesAPI from "../../../modules/volumes/api";

const LazyVolumeInfo = lazy(() => import("../../../modules/volumes/components/volumeInfo"));

export default function VolumeByNameScreen() {
  const params = useParams();
  const location: any = useLocation();
  const navigate = useNavigate();
  const [deleting, setDeleting] = createSignal(false);

  const decodedName = createMemo(() => decodeURIComponent(params?.id ?? ""));
  const inspectVolume = createMemo(() => inspectVolumeByNameQuery(decodedName()));

  const fallback = () => (location?.state?.volume ?? {}) as any;
  const data = createMemo<any>(() => inspectVolume() ?? {});

  const volumeName = createMemo(() => {
    return data()?.Name || fallback()?.name || decodedName();
  });

  const driver = createMemo(() => {
    return data()?.Driver || fallback()?.driver || "local";
  });

  const mountpoint = createMemo(() => {
    return data()?.Mountpoint || fallback()?.mountpoint || "";
  });

  const [autoColor] = createBGColorGenerator(() => volumeName());
  const titleColor = () => location?.state?.color || autoColor();

  const containers = createMemo(() => listContainersQuery() ?? []);

  const isInUse = createMemo(() => {
    const volName = volumeName();
    if (!volName) return false;
    const refCount = data()?.UsageData?.RefCount ?? fallback()?.ref_count;
    if (refCount !== undefined && refCount !== null && refCount >= 0) {
      return refCount > 0;
    }
    for (const group of containers()) {
      for (const c of group.containers ?? []) {
        const mounts = c.mounts ?? (c as any).Mounts ?? [];
        for (const m of mounts) {
          const mName = m.name || (m as any).Name || "";
          const mSrc = m.source || (m as any).Source || "";
          if (mName === volName || mSrc === volName || mSrc.endsWith(`/${volName}`)) {
            return true;
          }
        }
      }
    }
    return false;
  });

  const handleDelete = async () => {
    const name = volumeName();
    if (!name) return;
    const confirmed = confirm(`Are you sure you want to delete volume "${name}"?`);
    if (!confirmed) return;

    setDeleting(true);
    try {
      await VolumesAPI.deleteVolumeByName(name);
      revalidate(listVolumesQuery.key);
      revalidate(inspectVolumeByNameQuery.keyFor(decodedName()));
      navigate("/volumes", { replace: true });
    } catch (err) {
      console.error("Failed to delete volume:", err);
      alert(`Failed to delete volume "${name}". Make sure it is not in use by any container.`);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Loading fallback={<BeaconLoader fullHeight label="Loading volume..." />}>
      <Show
        when={inspectVolume()}
        fallback={
          <NotFoundState
            icon={<VolumeIcon size={44} color="#525252" />}
            title="Volume Not Found"
            message="The requested volume does not exist or may have been deleted."
            actionLabel="Back to Volumes"
            actionTo="/volumes"
          />
        }>
        <main class="w-full h-full p-2 flex flex-col min-w-0">
      {/* Header exactly like container/[id].tsx and images/[id].tsx */}
      <div class="border-b-[0.03px] border-neutral-700 pb-2 shrink-0 min-w-0">
        <div>
          <div class="flex items-center justify-between gap-3 min-w-0">
            <div class="flex items-center justify-start gap-3 min-w-0 flex-1">
              <StatusDot status={isInUse() ? ContainerStatus.RUNNING : ContainerStatus.EXITED} size={10} />
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2 min-w-0">
                  <span style={{ color: titleColor() }} class="text-md font-medium truncate">
                    {volumeName()}
                  </span>
                  <span class="text-gray-500 font-mono text-sm shrink-0">
                    / {driver()}
                  </span>
                </div>
                <Show when={mountpoint()}>
                  <Copyable
                    value={mountpoint() || volumeName()}
                    display={mountpoint()}
                    iconPosition="end"
                    iconSize={14}
                    showOnHover={false}
                    copyOnRowClick={true}
                    class="gap-3 mt-0.5"
                    textClass="text-xs text-gray-500 font-mono truncate max-w-[400px]"
                  />
                </Show>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <Button
                variant="danger"
                size="sm"
                loading={deleting()}
                onClick={handleDelete}>
                <Show when={!deleting()}>
                  <TrashIcon size={13} />
                </Show>
                <span>{deleting() ? "Deleting..." : "Delete"}</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Tabs Area */}
      <div class="flex-1 min-h-0 min-w-0">
        <div class="h-full flex flex-col min-w-0">
          <Tabs defaultValue="info">
            <div class="w-fit max-w-full overflow-x-auto">
              <TabsList style="mt-1 bg-[#0A0A0B] p-1 rounded-md gap-1 w-fit" indicatorStyle="bg-[#3B3B3B80]">
                <TabsTrigger value="info" style="flex flex-row items-center justify-center gap-3 text-center">
                  <span>Info</span>
                </TabsTrigger>
                <TabsTrigger value="files" style="flex flex-row items-center justify-center gap-3 text-center">
                  <span>Files</span>
                </TabsTrigger>
              </TabsList>
            </div>

            <div class="mt-2 w-full rounded-md flex-1 min-h-0 min-w-0">
              <TabsContent value="info" class="h-full overflow-y-auto overflow-x-hidden min-w-0">
                <Loading fallback={<BeaconLoader fullHeight label="Loading volume info..." />}>
                  <LazyVolumeInfo
                    inspect={inspectVolume}
                    initialVolume={fallback()}
                    paramsName={decodedName()}
                  />
                </Loading>
              </TabsContent>
              <TabsContent value="files" class="h-full overflow-y-auto">
                <div class="h-full flex items-center justify-center text-neutral-500 text-sm">
                  Files stored in this volume mountpoint
                </div>
              </TabsContent>
            </div>
          </Tabs>
        </div>
      </div>
      </main>
      </Show>
    </Loading>
  );
}
