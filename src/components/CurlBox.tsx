"use client";
import { useState, useSyncExternalStore } from "react";

function useOrigin(): string {
  return useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
}

export default function CurlBox({ endpoint }: { endpoint: string }) {
  const url = useOrigin() + endpoint;
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked (non-secure context); the text stays selectable.
    }
  }
  return (
    <div>
      <div className="mb-1.5 text-sm text-muted">Endpoint</div>
      <div className="flex items-stretch overflow-hidden rounded-md border border-line bg-wash">
        <code className="flex-1 overflow-x-auto px-3 py-2.5 font-mono text-[13px] whitespace-pre">{url}</code>
        <button
          onClick={copy}
          className="w-20 shrink-0 border-l border-line text-sm text-muted hover:bg-paper hover:text-ink"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
