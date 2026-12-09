import { createMemo, createSignal, lazy, Loading, Show } from "solid-js";
import { revalidate, useLocation, useNavigate, useParams } from "@solidjs/router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../global/components/_common/tabs";
import { StatusDot } from "../../../global/components/_common/statusDot";
import { Button } from "../../../global/components/_common/button";
import { Copyable } from "../../../global/components/_common/copyable";
import { NotFoundState } from "../../../global/components/_common/emptyState";
import { BeaconLoader } from "../../../global/components/_common/loader";
import { NetworkIcons } from "../../../global/components/_icons/network";
import { TrashIcon } from "../../../global/components/_icons/trash";
import { inspectNetworkByIDQuery, listNetworksQuery } from "../../../modules/networks/queries";
import { createBGColorGenerator } from "../../../global/reactivity/createBgColor";
import { ContainerStatus } from "../../../modules/containers/constant";
import NetworksAPI from "../../../modules/networks/api";

const LazyNetworkInfo = lazy(() => import("../../../modules/networks/components/networkInfo"));

export default function NetworkByIDScreen() {
  const params = useParams();
  const location: any = useLocation();
  const navigate = useNavigate();
  const [deleting, setDeleting] = createSignal(false);

  const decodedId = createMemo(() => decodeURIComponent(params?.id ?? ""));
  const inspectNetwork = createMemo(() => inspectNetworkByIDQuery(decodedId()));

  const fallback = () => (location?.state?.network ?? {}) as any;
  const data = createMemo<any>(() => inspectNetwork() ?? {});

  const fullId = createMemo(() => {
    return data()?.Id || fallback()?.id || decodedId();
  });

  const networkName = createMemo(() => {
    return data()?.Name || fallback()?.name || fullId().slice(0, 12);
  });

  const driver = createMemo(() => {
    return data()?.Driver || fallback()?.driver || "bridge";
  });

  const [autoColor] = createBGColorGenerator(() => networkName());
  const titleColor = () => location?.state?.color || autoColor();

  const isInUse = createMemo(() => {
    const containersObj = data()?.Containers || fallback()?.containers || {};
    return Object.keys(containersObj).length > 0;
  });

  const handleDelete = async () => {
    const id = fullId();
    const name = networkName();
    if (!id) return;
    const confirmed = confirm(`Are you sure you want to delete network "${name}"?`);
    if (!confirmed) return;

    setDeleting(true);
    try {
      await NetworksAPI.deleteNetworkByID(id);
      revalidate(listNetworksQuery.key);
      revalidate(inspectNetworkByIDQuery.keyFor(decodedId()));
      navigate("/networks", { replace: true });
    } catch (err) {
      console.error("Failed to delete network:", err);
      alert(`Failed to delete network "${name}". Predefined networks or networks in use cannot be deleted.`);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Loading fallback={<BeaconLoader fullHeight label="Loading network..." />}>
      <Show
        when={inspectNetwork()}
        fallback={
          <NotFoundState
            icon={<NetworkIcons size={44} color="#525252" />}
            title="Network Not Found"
            message="The requested network ID does not exist or may have been deleted."
            actionLabel="Back to Networks"
            actionTo="/networks"
          />
        }>
        <main class="w-full h-full p-2 flex flex-col min-w-0">
      {/* Header exactly like container/[id].tsx, images/[id].tsx, and volumes/[id].tsx */}
      <div class="border-b-[0.03px] border-neutral-700 pb-2 shrink-0 min-w-0">
        <div>
          <div class="flex items-center justify-between gap-3 min-w-0">
            <div class="flex items-center justify-start gap-3 min-w-0 flex-1">
              <StatusDot status={isInUse() ? ContainerStatus.RUNNING : ContainerStatus.EXITED} size={10} />
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2 min-w-0">
                  <span style={{ color: titleColor() }} class="text-md font-medium truncate">
                    {networkName()}
                  </span>
                  <span class="text-gray-500 font-mono text-sm shrink-0">
                    / {driver()}
                  </span>
                </div>
                <Copyable
                  value={fullId()}
                  iconPosition="end"
                  iconSize={14}
                  showOnHover={false}
                  copyOnRowClick={true}
                  class="gap-3 mt-0.5"
                  textClass="text-xs text-gray-500 font-mono truncate max-w-[400px]"
                />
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
              </TabsList>
            </div>

            <div class="mt-2 w-full rounded-md flex-1 min-h-0 min-w-0">
              <TabsContent value="info" class="h-full overflow-y-auto overflow-x-hidden min-w-0">
                <Loading fallback={<BeaconLoader fullHeight label="Loading network info..." />}>
                  <LazyNetworkInfo
                    inspect={inspectNetwork}
                    initialNetwork={fallback()}
                    paramsId={decodedId()}
                  />
                </Loading>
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
