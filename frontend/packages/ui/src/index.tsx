import React from "react";

export function Button(
  props: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" }
) {
  const { variant = "primary", style, ...rest } = props;
  const base: React.CSSProperties = {
    padding: "8px 16px",
    borderRadius: 8,
    border: "1px solid transparent",
    cursor: "pointer",
    fontSize: 14,
    fontWeight: 600,
  };
  const variants: Record<string, React.CSSProperties> = {
    primary: { background: "#2563eb", color: "#fff" },
    ghost: { background: "transparent", color: "#2563eb", borderColor: "#2563eb" },
  };
  return <button {...rest} style={{ ...base, ...variants[variant], ...style }} />;
}

export function Card({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <div
      style={{
        border: "1px solid #e5e7eb",
        borderRadius: 12,
        padding: 20,
        background: "#fff",
        boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
      }}
    >
      {title ? <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>{title}</h3> : null}
      {children}
    </div>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label style={{ display: "block", marginBottom: 12 }}>
      <span style={{ display: "block", fontSize: 13, color: "#374151", marginBottom: 4 }}>
        {label}
      </span>
      {children}
    </label>
  );
}
