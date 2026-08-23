"use client";

// Дарахти кодҳои хароҷот — намоиши РЕКУРСИВӢ бо сохтори дурусти ARIA.
//
// Компонент презентатсионист: он ҳеҷ дархост намефиристад ва ҳеҷ иҷозатро
// намесанҷад. Гиреҳи интихобшуда ва тугмаҳо аз саҳифа меоянд, то ҳамон дарахт
// ҳам дар саҳифаи идора ва ҳам дар интихобкунандаи оянда кор кунад.
//
// `depth` аз худи гиреҳ гирифта мешавад (кэши СЕРВЕР) — рекурсия онро НАМЕШУМОРАД.

import type { ReactNode } from "react";
import type { CostCodeTreeNode } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { FINANCE_TONES, badgeStyle, financeColors } from "../shared";

export interface CostCodeTreeProps {
  nodes: readonly CostCodeTreeNode[];
  /** ID-и гиреҳи ҷорӣ — сатр таъкид мешавад ва `aria-current` мегирад. */
  selectedId?: string | null;
  onSelect?: (node: CostCodeTreeNode) => void;
  /** Тугмаҳои сатр (таҳрир/кӯчонидан/бойгонӣ) — аз саҳифа. */
  renderActions?: (node: CostCodeTreeNode) => ReactNode;
  /** `aria-label`-и дарахт. */
  label?: string;
}

function CostCodeBranch({
  node,
  selectedId,
  onSelect,
  renderActions,
}: {
  node: CostCodeTreeNode;
  selectedId: string | null;
  onSelect: ((node: CostCodeTreeNode) => void) | undefined;
  renderActions: ((node: CostCodeTreeNode) => ReactNode) | undefined;
}) {
  const { t } = useLocale();
  const selected = selectedId === node.id;
  const archived = node.archived_at !== null;

  return (
    <li>
      <div
        className="row"
        data-cost-code={node.code}
        data-depth={node.depth}
        style={{
          gap: 8,
          alignItems: "center",
          flexWrap: "wrap",
          padding: "6px 8px",
          borderRadius: 6,
          background: selected ? financeColors.accentSoft : undefined,
          boxShadow: selected ? `inset 3px 0 0 0 ${financeColors.accent}` : undefined,
        }}
      >
        {onSelect ? (
          <button
            type="button"
            className="bhf-focusable"
            aria-current={selected ? "true" : undefined}
            onClick={() => onSelect(node)}
            style={{
              border: "none",
              background: "none",
              padding: 0,
              cursor: "pointer",
              fontWeight: 600,
              color: selected ? financeColors.accentText : financeColors.link,
              textAlign: "left",
            }}
          >
            {node.code}
          </button>
        ) : (
          <span style={{ fontWeight: 600 }}>{node.code}</span>
        )}

        <span style={{ minWidth: 0 }}>{node.name}</span>

        {node.is_active ? null : (
          <span
            style={{
              ...badgeStyle,
              background: FINANCE_TONES.muted.background,
              color: FINANCE_TONES.muted.color,
              borderColor: FINANCE_TONES.muted.border,
            }}
          >
            {t("finance.common.no")}
          </span>
        )}

        {archived ? (
          <span
            style={{
              ...badgeStyle,
              background: FINANCE_TONES.warning.background,
              color: FINANCE_TONES.warning.color,
              borderColor: FINANCE_TONES.warning.border,
            }}
          >
            {t("finance.costCodes.archived")}
          </span>
        ) : null}

        {node.children.length > 0 ? (
          <span className="muted" style={{ fontSize: 12 }}>
            {`${t("finance.costCodes.children")}: ${node.children.length}`}
          </span>
        ) : null}

        {renderActions?.(node)}
      </div>

      {node.children.length > 0 ? (
        <ul>
          {node.children.map((child) => (
            <CostCodeBranch
              key={child.id}
              node={child}
              selectedId={selectedId}
              onSelect={onSelect}
              renderActions={renderActions}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function CostCodeTree({
  nodes,
  selectedId = null,
  onSelect,
  renderActions,
  label,
}: CostCodeTreeProps) {
  const { t } = useLocale();
  return (
    <ul className="bhf-tree" aria-label={label ?? t("finance.costCodes.treeTitle")}>
      {nodes.map((node) => (
        <CostCodeBranch
          key={node.id}
          node={node}
          selectedId={selectedId}
          onSelect={onSelect}
          renderActions={renderActions}
        />
      ))}
    </ul>
  );
}
