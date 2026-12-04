import { createMemo, createSignal, lazy, Loading, Show } from "solid-js";
import { useLocation, useParams } from "@solidjs/router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../global/components/_common/tabs";
import { Button } from "../../../global/components/_common/button";
import { Copyable } from "../../../global/components/_common/copyable";
import { NotFoundState } from "../../../global/components/_common/emptyState";
import { LayersIcon } from "../../../global/components/_icons/layers";
import { ExportIcon } from "../../../global/components/_icons/export";
import { inspectImageByIDQuery } from "../../../modules/images/queries";
import { createBGColorGenerator } from "../../../global/reactivity/createBgColor";
import { ContainerStatus } from "../../../modules/containers/constant";
import { listContainersQuery } from "../../../modules/containers/queries";
import ImagesAPI from "../../../modules/images/api";

const LazyImageInfo = lazy(() => import("../../../modules/images/components/imageInfo"));
const LazyImageHistory = lazy(() => import("../../../modules/images/components/imageHistory"));

export default function ImageByIDScreen() {
  const params = useParams();
  const location: any = useLocation();
  const [exporting, setExporting] = createSignal(false);

  const decodedId = createMemo(() => decodeURIComponent(params?.id ?? ""));
  const inspectImage = createMemo(() => inspectImageByIDQuery(decodedId()));

  const fallback = () => location?.state?.image ?? {};
  const data = createMemo(() => inspectImage() ?? {});

  const fullId = createMemo(() => {
    return data()?.Id || fallback()?.id || decodedId();
  });

  const subId = createMemo(() => {
    return fullId().replace("sha256:", "");
  });

  const imageName = createMemo(() => {
    if (fallback()?.name && fallback()?.name !== "<none>") return fallback().name;
    const repoTags: string[] = data()?.RepoTags || fallback()?.repo_tags || [];
    if (repoTags.length > 0) {
      return repoTags[0].split(":")[0];
    }
    return subId().slice(0, 12);
  });

  const [autoColor] = createBGColorGenerator(() => imageName());
  const titleColor = () => location?.state?.color || autoColor();

  const containers = createMemo(() => listContainersQuery() ?? []);

  const handleExport = async () => {
    const id = decodedId();
    if (!id) return;
    setExporting(true);
    try {
      await ImagesAPI.exportImageByID(id);
      alert(`Image export initiated for "${imageName()}"`);
    } catch (err) {
      console.error("Failed to export image:", err);
    } finally {
      setExporting(false);
    }
  };

  return (
    <Show
      when={inspectImage()}
      fallback={
        <NotFoundState
          icon={<LayersIcon size={44} color="#525252" />}
          title="Image Not Found"
          message="The requested image ID does not exist or may have been deleted."
          actionLabel="Back to Images"
          actionTo="/images"
        />
      }>
      <main class="w-full h-full p-2 flex flex-col min-w-0">
      {/* Header exactly like container/[id].tsx and Image 2 with Export on the top right */}
      <div class="border-b-[0.03px] border-neutral-700 pb-2 shrink-0 min-w-0">
        <div>
          <div class="flex items-center justify-between gap-3 min-w-0">
            <div class="flex items-center justify-start gap-3 min-w-0 flex-1">
              <div class="min-w-0 flex-1">
                <span style={{ color: titleColor() }} class="text-md truncate block">
                  {imageName()}
                </span>
                <Copyable
                  value={fullId()}
                  display={subId()}
                  iconPosition="end"
                  iconSize={16}
                  showOnHover={false}
                  copyOnRowClick={true}
                  class="gap-3"
                  textClass="text-xs text-gray-600 truncate"
                />
              </div>
            </div>
            <div class="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                loading={exporting()}
                onClick={handleExport}>
                <Show when={!exporting()}>
                  <ExportIcon size={14} />
                </Show>
                <span>{exporting() ? "Exporting..." : "Export"}</span>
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
                <TabsTrigger value="history" style="flex flex-row items-center justify-center gap-3 text-center">
                  <span>History</span>
                </TabsTrigger>
                <TabsTrigger value="terminal" style="flex flex-row items-center justify-center gap-3 text-center">
                  <span>Terminal</span>
                </TabsTrigger>
                <TabsTrigger value="files" style="flex flex-row items-center justify-center gap-3 text-center">
                  <span>Files</span>
                </TabsTrigger>
              </TabsList>
            </div>

            <div class="mt-2 w-full rounded-md flex-1 min-h-0 min-w-0">
              <TabsContent value="info" class="h-full overflow-y-auto overflow-x-hidden min-w-0">
                <Loading
                  fallback={
                    <div class="h-full flex items-center justify-center text-gray-500">
                      Loading...
                    </div>
                  }>
                  <LazyImageInfo
                    inspect={inspectImage}
                    initialImage={fallback()}
                    paramsId={decodedId()}
                  />
                </Loading>
              </TabsContent>
              <TabsContent value="history" class="h-full overflow-y-auto">
                <LazyImageHistory id={decodedId()} />
              </TabsContent>
              <TabsContent value="terminal" class="h-full overflow-y-auto">
                <div class="h-full flex items-center justify-center text-neutral-500 text-sm">
                  Terminal is available when a container is running from this image
                </div>
              </TabsContent>
              <TabsContent value="files" class="h-full overflow-y-auto">
                <div class="h-full flex items-center justify-center text-neutral-500 text-sm">
                  Files view for image layers
                </div>
              </TabsContent>
            </div>
          </Tabs>
        </div>
      </div>
      </main>
    </Show>
  );
}
