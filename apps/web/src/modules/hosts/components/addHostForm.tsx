import { Field, Form, getInput, reset, setInput } from "@formisch/solid/v2";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { Button } from "../../../global/components/_common/button";
import Switch from "../../../global/components/_common/switch";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useTabs,
} from "../../../global/components/_common/tabs";
import { TrashIcon } from "../../../global/components/_icons/trash";
import { _CN } from "../../../global/utils/cn";
import type { HostConnectionType, HostItem } from "../types";
import {
  ADD_HOST_INITIAL_INPUT,
  type AddHostFormOutput,
  buildHostEndpoint,
  createAddHostForm,
  hostItemToFormInput,
  toHostItemPayload,
} from "../validation";

export interface AddHostFormProps {
  initialHost?: HostItem | null;
  onSubmit: (host: Omit<HostItem, "id">) => void | Promise<void>;
  onDelete?: (hostId: string) => void | Promise<void>;
  onCancel?: () => void;
  cancelLabel?: string;
  submitLabel?: string;
  bodyClass?: string;
  footerClass?: string;
}

const INPUT_CLASS =
  "w-full rounded bg-[#0a0a0b] border border-transparent px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:outline-none focus:shadow-none focus-visible:shadow-none focus:border-[0.03px] focus:border-gray-500";
const INPUT_ERROR_CLASS = "border-[0.03px] border-red-500/70 focus:border-[0.03px] focus:border-red-500";
const MONO_INPUT_CLASS = `${INPUT_CLASS} font-mono`;
const TEXTAREA_CLASS = `${MONO_INPUT_CLASS} min-h-[76px] resize-y leading-relaxed`;
const LABEL_CLASS = "text-xs font-medium text-neutral-300";

const CONNECTION_TYPES: { value: HostConnectionType; label: string; hint: string }[] = [
  { value: "unix", label: "Unix Socket", hint: "Local or mounted .sock" },
  { value: "ssh", label: "SSH (Remote Socket)", hint: "Read remote docker.sock" },
  { value: "tcp", label: "TCP / TLS", hint: "Direct HTTP/HTTPS API" },
];

function ConnectionTypeTabSync(props: {
  value: () => HostConnectionType;
  onChange: (next: HostConnectionType) => void;
}) {
  const { activeTab, setActiveTab } = useTabs();

  createEffect(
    () => activeTab(),
    (tab) => {
      if (tab === "unix" || tab === "ssh" || tab === "tcp") {
        if (tab !== props.value()) {
          props.onChange(tab);
        }
      }
    }
  );

  createEffect(
    () => props.value(),
    (val) => {
      if (val && val !== activeTab()) {
        setActiveTab(val);
      }
    }
  );

  return null;
}

export function AddHostForm(props: AddHostFormProps) {
  const form = createAddHostForm();
  const [submitError, setSubmitError] = createSignal<string | null>(null);
  const [isDeleting, setIsDeleting] = createSignal(false);

  const isEditing = () => Boolean(props.initialHost);
  const canDelete = () =>
    Boolean(props.initialHost && props.onDelete && props.initialHost.id !== "local");

  createEffect(
    () => props.initialHost,
    (host) => {
      setSubmitError(null);
      setInput(form, {
        input: host ? hostItemToFormInput(host) : ADD_HOST_INITIAL_INPUT,
      });
    }
  );

  const connectionType = () =>
    getInput(form, { path: ["connectionType"] }) ?? "unix";
  const sshAuthType = () =>
    getInput(form, { path: ["sshAuthType"] }) ?? "password";
  const sshKeyMode = () =>
    getInput(form, { path: ["sshKeyMode"] }) ?? "path";
  const tlsEnabled = () =>
    Boolean(getInput(form, { path: ["tlsEnabled"] }));
  const tlsInputMode = () =>
    getInput(form, { path: ["tlsInputMode"] }) ?? "path";
  const autoDetectApiVersion = () =>
    Boolean(getInput(form, { path: ["autoDetectApiVersion"] }));

  const previewEndpoint = createMemo(() => buildHostEndpoint(getInput(form)));

  const extractError = (err: unknown, fallback: string) =>
    err instanceof Error
      ? err.message
      : typeof err === "object" && err !== null && "responseBody" in err
        ? String(
            (err as { responseBody?: { error?: { message?: string } } }).responseBody
              ?.error?.message || fallback
          )
        : fallback;

  const handleFormSubmit = async (output: AddHostFormOutput) => {
    setSubmitError(null);
    try {
      await props.onSubmit(toHostItemPayload(output));
      reset(form);
    } catch (err) {
      setSubmitError(extractError(err, "Failed to save host"));
    }
  };

  const handleDeleteClick = async () => {
    const host = props.initialHost;
    if (!host || !props.onDelete) return;
    setSubmitError(null);
    setIsDeleting(true);
    try {
      await props.onDelete(host.id);
      reset(form);
    } catch (err) {
      setSubmitError(extractError(err, "Failed to delete host"));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Form of={form} class="flex flex-col" onSubmit={handleFormSubmit}>
      <div class={_CN("flex flex-col gap-3.5", props.bodyClass)}>
        {/* Common Field: Host Name / Label */}
        <Field of={form} path={["hostName"]}>
          {(field) => (
            <div class="flex flex-col gap-1">
              <label for="host-name" class={LABEL_CLASS}>
                Host Name / Label
              </label>
              <input
                {...field.props}
                id="host-name"
                type="text"
                placeholder="Prod VPS, Home Lab"
                value={field.input ?? ""}
                class={_CN(INPUT_CLASS, field.errors && INPUT_ERROR_CLASS)}
              />
              <Show when={field.errors}>
                {(errors) => <span class="text-[11px] text-red-400">{errors()[0]}</span>}
              </Show>
            </div>
          )}
        </Field>

        {/* Common Field: Connection Type (Inbuilt Tabs) + Dynamic Type-wise Fields */}
        <Tabs defaultValue="unix">
          <ConnectionTypeTabSync
            value={connectionType}
            onChange={(next) =>
              setInput(form, { path: ["connectionType"], input: next })
            }
          />
          <div class="flex flex-col gap-1.5">
            <span class={LABEL_CLASS}>Connection Type</span>
            <TabsList
              style="bg-[#0a0a0b] p-1 rounded gap-1"
              indicatorStyle="bg-[#3B3B3B80]">
              <For each={CONNECTION_TYPES}>
                {(item) => (
                  <TabsTrigger
                    value={item.value}
                    style="flex-1 flex flex-row items-center justify-center text-center text-xs font-medium py-1 focus:shadow-none focus-visible:shadow-none">
                    <span>{item.label}</span>
                  </TabsTrigger>
                )}
              </For>
            </TabsList>
            <span class="text-[11px] text-neutral-500">
              {CONNECTION_TYPES.find((t) => t.value === connectionType())?.hint}
            </span>
          </div>

          {/* Dynamic Type-wise Fields */}
          <div class="rounded-md border border-orange-200/25 bg-orange-200/10 p-3.5 flex flex-col gap-3">
            {/* Option A: Unix Socket */}
            <TabsContent value="unix" style="flex flex-col gap-3">
              <Field of={form} path={["socketPath"]}>
                {(field) => (
                  <div class="flex flex-col gap-1">
                    <label for="unix-socket-path" class={LABEL_CLASS}>
                      Socket Path
                    </label>
                    <input
                      {...field.props}
                      id="unix-socket-path"
                      type="text"
                      placeholder="/var/run/docker.sock"
                      value={field.input ?? ""}
                      class={_CN(MONO_INPUT_CLASS, field.errors && INPUT_ERROR_CLASS)}
                    />
                    <Show
                      when={field.errors}
                      fallback={
                        <span class="text-[11px] text-neutral-500">
                          Local or SSH-forwarded socket path (e.g. /tmp/remote-docker.sock).
                        </span>
                      }>
                      {(errors) => (
                        <span class="text-[11px] text-red-400">{errors()[0]}</span>
                      )}
                    </Show>
                  </div>
                )}
              </Field>
            </TabsContent>

            {/* Option B: SSH (Remote Socket) */}
            <TabsContent value="ssh" style="flex flex-col gap-3">
              <div class="grid grid-cols-3 gap-2.5">
                <Field of={form} path={["sshHost"]}>
                  {(field) => (
                    <div class="col-span-2 flex flex-col gap-1">
                      <label for="ssh-host" class={LABEL_CLASS}>
                        SSH Host / IP
                      </label>
                      <input
                        {...field.props}
                        id="ssh-host"
                        type="text"
                        placeholder="192.168.1.50"
                        value={field.input ?? ""}
                        class={_CN(MONO_INPUT_CLASS, field.errors && INPUT_ERROR_CLASS)}
                      />
                      <Show when={field.errors}>
                        {(errors) => (
                          <span class="text-[11px] text-red-400">{errors()[0]}</span>
                        )}
                      </Show>
                    </div>
                  )}
                </Field>

                <Field of={form} path={["sshPort"]}>
                  {(field) => (
                    <div class="col-span-1 flex flex-col gap-1">
                      <label for="ssh-port" class={LABEL_CLASS}>
                        Port
                      </label>
                      <input
                        {...field.props}
                        id="ssh-port"
                        type="number"
                        min={1}
                        max={65535}
                        placeholder="22"
                        value={field.input ?? ""}
                        class={_CN(MONO_INPUT_CLASS, field.errors && INPUT_ERROR_CLASS)}
                      />
                      <Show when={field.errors}>
                        {(errors) => (
                          <span class="text-[11px] text-red-400">{errors()[0]}</span>
                        )}
                      </Show>
                    </div>
                  )}
                </Field>
              </div>

              <div class="grid grid-cols-2 gap-2.5">
                <Field of={form} path={["sshUsername"]}>
                  {(field) => (
                    <div class="flex flex-col gap-1">
                      <label for="ssh-username" class={LABEL_CLASS}>
                        Username
                      </label>
                      <input
                        {...field.props}
                        id="ssh-username"
                        type="text"
                        placeholder="ubuntu, root"
                        value={field.input ?? ""}
                        class={_CN(MONO_INPUT_CLASS, field.errors && INPUT_ERROR_CLASS)}
                      />
                      <Show when={field.errors}>
                        {(errors) => (
                          <span class="text-[11px] text-red-400">{errors()[0]}</span>
                        )}
                      </Show>
                    </div>
                  )}
                </Field>

                <div class="flex flex-col gap-1">
                  <span class={LABEL_CLASS}>Auth Type</span>
                  <div class="grid grid-cols-2 gap-1 p-1 rounded bg-[#0a0a0b] h-[34px]">
                    <button
                      type="button"
                      onClick={() =>
                        setInput(form, { path: ["sshAuthType"], input: "password" })
                      }
                      class={_CN(
                        "rounded text-[11px] font-medium transition-colors cursor-pointer",
                        sshAuthType() === "password"
                          ? "bg-[#3B3B3B80] text-white"
                          : "text-neutral-400 hover:text-neutral-200"
                      )}>
                      Password
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setInput(form, { path: ["sshAuthType"], input: "key" })
                      }
                      class={_CN(
                        "rounded text-[11px] font-medium transition-colors cursor-pointer",
                        sshAuthType() === "key"
                          ? "bg-[#3B3B3B80] text-white"
                          : "text-neutral-400 hover:text-neutral-200"
                      )}>
                      Private Key
                    </button>
                  </div>
                </div>
              </div>

              <Show
                when={sshAuthType() === "key"}
                fallback={
                  <Field of={form} path={["sshPassword"]}>
                    {(field) => (
                      <div class="flex flex-col gap-1">
                        <label for="ssh-password" class={LABEL_CLASS}>
                          SSH Password
                        </label>
                        <input
                          {...field.props}
                          id="ssh-password"
                          type="password"
                          placeholder="••••••••••••"
                          value={field.input ?? ""}
                          class={_CN(INPUT_CLASS, field.errors && INPUT_ERROR_CLASS)}
                        />
                        <Show when={field.errors}>
                          {(errors) => (
                            <span class="text-[11px] text-red-400">{errors()[0]}</span>
                          )}
                        </Show>
                      </div>
                    )}
                  </Field>
                }>
                <div class="flex flex-col gap-1.5">
                  <div class="flex items-center justify-between">
                    <label
                      for={sshKeyMode() === "path" ? "ssh-key-path" : "ssh-key-pem"}
                      class={LABEL_CLASS}>
                      SSH Private Key
                    </label>
                    <div class="inline-flex rounded bg-[#0a0a0b] p-0.5 gap-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setInput(form, { path: ["sshKeyMode"], input: "path" })
                        }
                        class={_CN(
                          "px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer",
                          sshKeyMode() === "path"
                            ? "bg-[#3B3B3B80] text-white"
                            : "text-neutral-400 hover:text-neutral-200"
                        )}>
                        Key Path
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setInput(form, { path: ["sshKeyMode"], input: "pem" })
                        }
                        class={_CN(
                          "px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer",
                          sshKeyMode() === "pem"
                            ? "bg-[#3B3B3B80] text-white"
                            : "text-neutral-400 hover:text-neutral-200"
                        )}>
                        Paste PEM
                      </button>
                    </div>
                  </div>

                  <Show
                    when={sshKeyMode() === "path"}
                    fallback={
                      <Field of={form} path={["sshKeyPem"]}>
                        {(field) => (
                          <div class="flex flex-col gap-1">
                            <textarea
                              {...field.props}
                              id="ssh-key-pem"
                              placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                              value={field.input ?? ""}
                              class={_CN(TEXTAREA_CLASS, field.errors && INPUT_ERROR_CLASS)}
                            />
                            <Show when={field.errors}>
                              {(errors) => (
                                <span class="text-[11px] text-red-400">
                                  {errors()[0]}
                                </span>
                              )}
                            </Show>
                          </div>
                        )}
                      </Field>
                    }>
                    <Field of={form} path={["sshKeyPath"]}>
                      {(field) => (
                        <div class="flex flex-col gap-1">
                          <input
                            {...field.props}
                            id="ssh-key-path"
                            type="text"
                            placeholder="~/.ssh/id_ed25519"
                            value={field.input ?? ""}
                            class={_CN(MONO_INPUT_CLASS, field.errors && INPUT_ERROR_CLASS)}
                          />
                          <Show when={field.errors}>
                            {(errors) => (
                              <span class="text-[11px] text-red-400">{errors()[0]}</span>
                            )}
                          </Show>
                        </div>
                      )}
                    </Field>
                  </Show>
                </div>
              </Show>

              <Field of={form} path={["remoteSocketPath"]}>
                {(field) => (
                  <div class="flex flex-col gap-1">
                    <label for="ssh-remote-socket" class={LABEL_CLASS}>
                      Remote Socket Path
                    </label>
                    <input
                      {...field.props}
                      id="ssh-remote-socket"
                      type="text"
                      placeholder="/var/run/docker.sock"
                      value={field.input ?? ""}
                      class={_CN(MONO_INPUT_CLASS, field.errors && INPUT_ERROR_CLASS)}
                    />
                    <Show when={field.errors}>
                      {(errors) => (
                        <span class="text-[11px] text-red-400">{errors()[0]}</span>
                      )}
                    </Show>
                  </div>
                )}
              </Field>
            </TabsContent>

            {/* Option C: TCP / TLS */}
            <TabsContent value="tcp" style="flex flex-col gap-3">
              <Field of={form} path={["dockerUrl"]}>
                {(field) => (
                  <div class="flex flex-col gap-1">
                    <label for="tcp-docker-url" class={LABEL_CLASS}>
                      Docker URL
                    </label>
                    <input
                      {...field.props}
                      id="tcp-docker-url"
                      type="text"
                      placeholder={
                        tlsEnabled()
                          ? "https://192.168.1.50:2376"
                          : "tcp://192.168.1.50:2375"
                      }
                      value={field.input ?? ""}
                      class={_CN(MONO_INPUT_CLASS, field.errors && INPUT_ERROR_CLASS)}
                    />
                    <Show when={field.errors}>
                      {(errors) => (
                        <span class="text-[11px] text-red-400">{errors()[0]}</span>
                      )}
                    </Show>
                  </div>
                )}
              </Field>

              <div class="flex items-center justify-between pt-1">
                <div>
                  <div class={LABEL_CLASS}>Enable TLS (mTLS)</div>
                  <div class="text-[11px] text-neutral-500">
                    Use CA, Client Cert, and Client Key for HTTPS (port 2376).
                  </div>
                </div>
                <Switch
                  checked={tlsEnabled()}
                  onCheckedChange={(next) =>
                    setInput(form, { path: ["tlsEnabled"], input: next })
                  }
                />
              </div>

              <Show when={tlsEnabled()}>
                <div class="flex flex-col gap-2.5 pt-2 border-t border-neutral-800/80">
                  <div class="flex items-center justify-between">
                    <span class="text-[11px] font-medium text-neutral-400">
                      mTLS Certificates
                    </span>
                    <div class="inline-flex rounded bg-[#0a0a0b] p-0.5 gap-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setInput(form, { path: ["tlsInputMode"], input: "path" })
                        }
                        class={_CN(
                          "px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer",
                          tlsInputMode() === "path"
                            ? "bg-[#3B3B3B80] text-white"
                            : "text-neutral-400 hover:text-neutral-200"
                        )}>
                        File Path
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setInput(form, { path: ["tlsInputMode"], input: "pem" })
                        }
                        class={_CN(
                          "px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer",
                          tlsInputMode() === "pem"
                            ? "bg-[#3B3B3B80] text-white"
                            : "text-neutral-400 hover:text-neutral-200"
                        )}>
                        Paste PEM
                      </button>
                    </div>
                  </div>

                  <Field of={form} path={["caCert"]}>
                    {(field) => (
                      <div class="flex flex-col gap-1">
                        <label for="tls-ca-cert" class={LABEL_CLASS}>
                          CA Cert
                        </label>
                        <Show
                          when={tlsInputMode() === "path"}
                          fallback={
                            <textarea
                              {...field.props}
                              id="tls-ca-cert"
                              placeholder="-----BEGIN CERTIFICATE-----"
                              value={field.input ?? ""}
                              class={_CN(TEXTAREA_CLASS, field.errors && INPUT_ERROR_CLASS)}
                            />
                          }>
                          <input
                            {...field.props}
                            id="tls-ca-cert"
                            type="text"
                            placeholder="~/.docker/ca.pem"
                            value={field.input ?? ""}
                            class={_CN(MONO_INPUT_CLASS, field.errors && INPUT_ERROR_CLASS)}
                          />
                        </Show>
                        <Show when={field.errors}>
                          {(errors) => (
                            <span class="text-[11px] text-red-400">{errors()[0]}</span>
                          )}
                        </Show>
                      </div>
                    )}
                  </Field>

                  <Field of={form} path={["clientCert"]}>
                    {(field) => (
                      <div class="flex flex-col gap-1">
                        <label for="tls-client-cert" class={LABEL_CLASS}>
                          Client Cert
                        </label>
                        <Show
                          when={tlsInputMode() === "path"}
                          fallback={
                            <textarea
                              {...field.props}
                              id="tls-client-cert"
                              placeholder="-----BEGIN CERTIFICATE-----"
                              value={field.input ?? ""}
                              class={_CN(TEXTAREA_CLASS, field.errors && INPUT_ERROR_CLASS)}
                            />
                          }>
                          <input
                            {...field.props}
                            id="tls-client-cert"
                            type="text"
                            placeholder="~/.docker/cert.pem"
                            value={field.input ?? ""}
                            class={_CN(MONO_INPUT_CLASS, field.errors && INPUT_ERROR_CLASS)}
                          />
                        </Show>
                        <Show when={field.errors}>
                          {(errors) => (
                            <span class="text-[11px] text-red-400">{errors()[0]}</span>
                          )}
                        </Show>
                      </div>
                    )}
                  </Field>

                  <Field of={form} path={["clientKey"]}>
                    {(field) => (
                      <div class="flex flex-col gap-1">
                        <label for="tls-client-key" class={LABEL_CLASS}>
                          Client Key
                        </label>
                        <Show
                          when={tlsInputMode() === "path"}
                          fallback={
                            <textarea
                              {...field.props}
                              id="tls-client-key"
                              placeholder="-----BEGIN RSA PRIVATE KEY-----"
                              value={field.input ?? ""}
                              class={_CN(TEXTAREA_CLASS, field.errors && INPUT_ERROR_CLASS)}
                            />
                          }>
                          <input
                            {...field.props}
                            id="tls-client-key"
                            type="text"
                            placeholder="~/.docker/key.pem"
                            value={field.input ?? ""}
                            class={_CN(MONO_INPUT_CLASS, field.errors && INPUT_ERROR_CLASS)}
                          />
                        </Show>
                        <Show when={field.errors}>
                          {(errors) => (
                            <span class="text-[11px] text-red-400">{errors()[0]}</span>
                          )}
                        </Show>
                      </div>
                    )}
                  </Field>
                </div>
              </Show>
            </TabsContent>
          </div>
        </Tabs>

        {/* Common Optional Field: Docker API Version */}
        <Field of={form} path={["apiVersion"]}>
          {(field) => (
            <div class="flex flex-col gap-1">
              <div class="flex items-center justify-between">
                <label for="docker-api-version" class={LABEL_CLASS}>
                  Docker API Version{" "}
                  <span class="text-neutral-500 font-normal">(Optional)</span>
                </label>
                <label class="inline-flex items-center gap-1.5 text-[11px] text-neutral-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoDetectApiVersion()}
                    onChange={(e) =>
                      setInput(form, {
                        path: ["autoDetectApiVersion"],
                        input: e.currentTarget.checked,
                      })
                    }
                    class="accent-orange-500 rounded cursor-pointer"
                  />
                  <span>Auto-detect via /version</span>
                </label>
              </div>
              <input
                {...field.props}
                id="docker-api-version"
                type="text"
                disabled={autoDetectApiVersion()}
                placeholder={
                  autoDetectApiVersion() ? "Auto-detect from /version" : "v1.51"
                }
                value={autoDetectApiVersion() ? "" : (field.input ?? "")}
                class={_CN(
                  MONO_INPUT_CLASS,
                  autoDetectApiVersion() ? "opacity-50 cursor-not-allowed" : "",
                  field.errors && INPUT_ERROR_CLASS
                )}
              />
              <Show when={field.errors}>
                {(errors) => <span class="text-[11px] text-red-400">{errors()[0]}</span>}
              </Show>
            </div>
          )}
        </Field>

        {/* Live Endpoint Preview */}
        <div class="rounded bg-[#0a0a0b] px-2.5 py-2 flex items-center justify-between gap-2">
          <span class="text-[11px] text-neutral-500 shrink-0">Resolved URI</span>
          <span class="text-[11px] font-mono text-neutral-300 truncate">
            {previewEndpoint()}
          </span>
        </div>

        <Show when={submitError() || form.errors?.[0]}>
          {(message) => (
            <div
              role="alert"
              class="rounded bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-400">
              {message()}
            </div>
          )}
        </Show>
      </div>

      <div
        class={_CN(
          "flex items-center gap-2 pt-3 border-t border-neutral-800 mt-4",
          canDelete() ? "justify-between" : "justify-end",
          props.footerClass
        )}>
        <Show when={canDelete()}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isDeleting() || form.isSubmitting}
            onClick={handleDeleteClick}
            title={isDeleting() ? "Deleting..." : "Delete host"}
            aria-label="Delete host"
            class="p-1.5 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 border border-red-500/30">
            <TrashIcon size={14} />
          </Button>
        </Show>

        <div class="flex items-center gap-2">
          <Show when={props.onCancel}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isDeleting()}
              onClick={() => {
                setSubmitError(null);
                reset(form);
                props.onCancel?.();
              }}
              class="px-3 py-1.5 rounded text-xs font-medium bg-[#222326] hover:bg-neutral-800 text-neutral-300 border border-neutral-700/60">
              {props.cancelLabel || "Cancel"}
            </Button>
          </Show>
          <Button
            type="submit"
            size="sm"
            disabled={form.isSubmitting || isDeleting()}
            class="bg-[#FF5200] hover:bg-[#FF5200]/90 text-white rounded font-medium">
            {form.isSubmitting
              ? isEditing()
                ? "Saving..."
                : "Connecting..."
              : props.submitLabel || (isEditing() ? "Save Changes" : "Add Host")}
          </Button>
        </div>
      </div>
    </Form>
  );
}
