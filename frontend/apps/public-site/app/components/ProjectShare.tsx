"use client";

import { useState } from "react";

export function ProjectShare({
  label,
  title,
}: {
  label: string;
  title: string;
}) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Native share cancellation and denied clipboard access are non-fatal.
    }
  };

  return (
    <button
      className="landing-button project-share"
      type="button"
      onClick={() => void share()}
      aria-live="polite"
      data-analytics-event="project_social_click"
    >
      {copied ? "✓" : "↗"} {label}
    </button>
  );
}
