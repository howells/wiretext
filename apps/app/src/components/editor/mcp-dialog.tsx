"use client";

import { COMPONENT_DEFS } from "@wiretext/engine";
import type { ComponentType } from "@wiretext/engine";
import { useState } from "react";

import { ModalDialog } from "@/components/editor/modal-dialog";
import { copyToClipboard } from "@/lib/clipboard";

interface McpDialogProps {
  onClose: () => void;
  open: boolean;
}

interface ConnectOption {
  code: string;
  name: string;
  /** The file or settings screen the code goes in. */
  where?: string;
}

const MCP_URL = "https://wiretext.app/mcp";

const CONNECT_OPTIONS: ConnectOption[] = [
  {
    code: MCP_URL,
    name: "Claude",
    where: "Connectors → Add custom connector",
  },
  {
    code: MCP_URL,
    name: "ChatGPT",
    where: "Plugins → Add custom MCP server",
  },
  {
    code: `claude mcp add --transport http wiretext ${MCP_URL}`,
    name: "Claude Code",
  },
  {
    code: `{
  "mcpServers": {
    "wiretext": {
      "url": "${MCP_URL}"
    }
  }
}`,
    name: "Cursor",
    where: ".cursor/mcp.json",
  },
  {
    code: `[mcp_servers.wiretext]
url = "${MCP_URL}"`,
    name: "Codex",
    where: "~/.codex/config.toml",
  },
];

const LABEL_CHECKED_PROPS = "label, checked";

const COMPONENT_DOCS: Record<ComponentType, { desc: string; props: string }> = {
  alert: { desc: "Alert banner", props: "label, alertType" },
  avatar: { desc: "User avatar", props: "label (initials), icon" },
  breadcrumb: { desc: "Breadcrumb nav", props: "items, separator" },
  browser: { desc: "Browser window", props: "label (URL)" },
  button: { desc: "Clickable button", props: "label, icon, align" },
  card: { desc: "Content card", props: "label (title), body" },
  checkbox: { desc: "Checkbox with label", props: LABEL_CHECKED_PROPS },
  divider: { desc: "Horizontal rule", props: "label" },
  icon: { desc: "Single icon character", props: "icon" },
  image: { desc: "Image placeholder", props: "label, icon" },
  input: { desc: "Text input field", props: "label, icon" },
  list: { desc: "Bulleted/numbered list", props: "items, listStyle" },
  modal: { desc: "Modal dialog", props: "label, body" },
  navbar: { desc: "Navigation bar", props: "navItems" },
  progress: { desc: "Progress bar", props: "progress (0-100)" },
  radio: { desc: "Radio button", props: LABEL_CHECKED_PROPS },
  rating: { desc: "Dot rating", props: "value, maxValue" },
  select: { desc: "Dropdown select", props: "label" },
  skeleton: { desc: "Loading placeholder", props: "width, height" },
  stepper: { desc: "Step indicator", props: "items, activeStep" },
  table: { desc: "Data table", props: "columns, rows, filterable" },
  tabs: { desc: "Tab bar", props: "tabs" },
  toggle: { desc: "On/off switch", props: LABEL_CHECKED_PROPS },
};

const COMPONENTS = COMPONENT_DEFS.map((def) => ({
  ...COMPONENT_DOCS[def.type],
  type: def.type,
}));

const CopyButton = ({ text }: { text: string }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
      }, 1500);
    }
  };

  return (
    <button
      className="absolute top-2 right-2 rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] text-text-dim hover:text-text"
      onClick={() => {
        void handleCopy();
      }}
      type="button"
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
};

const ConnectSection = () => (
  <div className="border-border border-b px-5 py-4">
    <h3 className="mb-3 text-[10px] text-text-dim uppercase tracking-wider">
      Connect
    </h3>
    <p className="mb-3 text-[11px] text-text-dim">
      Nothing to install, and no login. Add the address to your assistant:
    </p>
    <div className="flex flex-col gap-3">
      {CONNECT_OPTIONS.map((cfg) => (
        <div key={cfg.name}>
          <span className="font-mono text-accent text-xs">{cfg.name}</span>
          {cfg.where !== undefined && (
            <span className="ml-2 text-[10px] text-text-dim">{cfg.where}</span>
          )}
          <div className="relative mt-1">
            <pre className="overflow-x-auto rounded border border-border bg-bg p-2.5 pr-14 font-mono text-[11px] text-text leading-relaxed compact:min-h-15 compact:content-center">
              {cfg.code}
            </pre>
            <CopyButton text={cfg.code} />
          </div>
        </div>
      ))}
    </div>
  </div>
);

const ToolsSection = () => (
  <div className="border-border border-b px-5 py-4">
    <h3 className="mb-3 text-[10px] text-text-dim uppercase tracking-wider">
      Tools
    </h3>
    <div className="flex flex-col gap-2">
      <div>
        <span className="font-mono text-accent text-xs">create_wireframe</span>
        <p className="mt-0.5 text-[11px] text-text-dim">
          Generate an editable Wiretext URL from wire objects.
        </p>
      </div>
      <div>
        <span className="font-mono text-accent text-xs">render_wireframe</span>
        <p className="mt-0.5 text-[11px] text-text-dim">
          Render wire objects as ASCII art inline.
        </p>
      </div>
      <div>
        <span className="font-mono text-accent text-xs">read_wireframe</span>
        <p className="mt-0.5 text-[11px] text-text-dim">
          Read a wireframe back from its link. After you edit one, press Share
          and give your assistant the new link.
        </p>
      </div>
    </div>
  </div>
);

const ComponentsSection = () => (
  <div className="px-5 py-4">
    <h3 className="mb-2 text-[10px] text-text-dim uppercase tracking-wider">
      Components
    </h3>
    <p className="mb-3 text-[11px] text-text-dim">
      Primitives: <code className="text-text">box</code>,{" "}
      <code className="text-text">text</code>,{" "}
      <code className="text-text">line</code>,{" "}
      <code className="text-text">arrow</code>,{" "}
      <code className="text-text">connector</code>
    </p>
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead>
          <tr className="border-border border-b text-[10px] text-text-dim">
            <th className="pr-3 pb-1.5 font-normal">Type</th>
            <th className="pr-3 pb-1.5 font-normal">Description</th>
            <th className="pb-1.5 font-normal">Key Props</th>
          </tr>
        </thead>
        <tbody>
          {COMPONENTS.map((c) => (
            <tr className="border-border border-b last:border-b-0" key={c.type}>
              <td className="py-1 pr-3 font-mono text-[11px] text-accent">
                {c.type}
              </td>
              <td className="py-1 pr-3 text-[11px] text-text-dim">{c.desc}</td>
              <td className="py-1 font-mono text-[10px] text-text-dim">
                {c.props}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

export const McpDialog = ({ open, onClose }: McpDialogProps) => (
  <ModalDialog
    ariaLabel="MCP Server"
    onClose={onClose}
    open={open}
    subtitle={
      <>
        Let AI assistants generate wireframes with{" "}
        <a
          className="text-accent hover:underline"
          href="https://modelcontextprotocol.io"
          rel="noopener noreferrer"
          target="_blank"
        >
          MCP
        </a>
      </>
    }
    title="MCP Server"
    widthClass="w-[560px]"
  >
    <div className="min-h-0 overflow-y-auto">
      <ConnectSection />
      <ToolsSection />
      <ComponentsSection />
    </div>
  </ModalDialog>
);
