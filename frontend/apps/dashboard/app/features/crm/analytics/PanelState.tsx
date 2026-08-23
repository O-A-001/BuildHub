"use client";

// Панели таҳлил бо ҲАМАИ ҳолатҳо дар ЯК ҷо.
//
// Ҳашт панел ҳамон чор ҳолатро доранд: боркунӣ, хато, дастрасӣ манъ, маълумот.
// Агар ҳар панел онҳоро худаш менавишт, ҳашт нусхаи каме фарқкунанда пайдо
// мешуд ва яке аз онҳо ҳатман `request_id`-ро гум мекард. Ин ҷо ЯК қоида ҳаст.
//
// ХАТОИ 403 АЗ ХАТОИ ДИГАР ҶУДО КОРКАРД МЕШАВАД: сервер метавонад ба як
// endpoint иҷозат надиҳад, дар ҳоле ки панели ҳамсоя кор мекунад (масалан
// бандҳо иҷозати худро доранд). «Хатои система» гуфтан дар чунин ҳолат хабари
// нодуруст мебуд.
//
// Сарлавҳаи панел `<h2>` аст: `<h1>`-и ягонаи саҳифа дар `CrmPageHeader` мемонад
// (қоидаи ошкори қабати муштарак), ва панелҳо сатҳи дуюмро мегиранд.

import type { ReactNode } from "react";
import { useId } from "react";
import { useLocale } from "../../../locale";
import {
  CrmErrorState,
  CrmLoadingState,
  crmColors,
  isForbiddenError,
  panelStyle,
  useCrmError,
} from "../shared";

export interface PanelStateProps {
  title: string;
  /** Тавзеҳи кӯтоҳи панел (аз i18n). */
  description?: string;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  /** `true` = маълумот ҳаст, вале ҳама сифр/холӣ. */
  empty?: boolean;
  emptyTitle?: string;
  emptyHint?: string;
  children: ReactNode;
  /** Блоки иловагӣ дар зери сарлавҳа (масалан `EnvelopeNotice`). */
  meta?: ReactNode;
}

export function AnalyticsPanel({
  title,
  description,
  loading,
  error,
  onRetry,
  empty = false,
  emptyTitle,
  emptyHint,
  children,
  meta,
}: PanelStateProps) {
  const { t } = useLocale();
  const { message, requestId } = useCrmError();
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="stack" style={{ ...panelStyle, gap: 12 }}>
      <div className="stack" style={{ gap: 4 }}>
        <h2 id={headingId} style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
          {title}
        </h2>
        {description ? (
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {description}
          </p>
        ) : null}
        {meta}
      </div>

      {error !== null && error !== undefined ? (
        <CrmErrorState
          variant={isForbiddenError(error) ? "forbidden" : "error"}
          message={message(error)}
          requestId={requestId(error)}
          onRetry={onRetry}
          compact
        />
      ) : loading ? (
        <CrmLoadingState variant="block" rows={4} label={t("crm.common.loading")} />
      ) : empty ? (
        <div style={{ color: crmColors.textMuted }}>
          <EmptyBlock title={emptyTitle} hint={emptyHint} />
        </div>
      ) : (
        children
      )}
    </section>
  );
}

/** Ҳолати холии панел — матни пешфарз аз i18n. */
function EmptyBlock({ title, hint }: { title?: string | undefined; hint?: string | undefined }) {
  const { t } = useLocale();
  return (
    <div className="stack" style={{ gap: 6, padding: "16px 0" }}>
      <p style={{ margin: 0, fontWeight: 600, color: crmColors.text }}>
        {title ?? t("crm.analytics.emptyTitle")}
      </p>
      <p className="muted" style={{ margin: 0 }}>
        {hint ?? t("crm.analytics.emptyHint")}
      </p>
    </div>
  );
}

export default AnalyticsPanel;
