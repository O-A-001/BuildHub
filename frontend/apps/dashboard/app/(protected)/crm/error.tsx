"use client";

// Сарҳади хатои сегменти CRM (App Router).
//
// `"use client"` ва имзои `{ error, reset }` талаботи ХУДИ Next.js мебошанд —
// он ин файлро ҳамчун Error Boundary-и React мебандад. Қабат (`layout.tsx`)
// дар ҷои худ мемонад: корбар менюро мебинад ва метавонад ба бахши дигар
// гузарад, ба ҷои он ки дар экрани сафед монад.
//
// ЧАРО МАТНИ ХАТО АЗ i18n. Backend паёмҳои худро ба тоҷикӣ мефиристад ва
// барои корбари ru/en онҳо тарҷума намешаванд. `crmErrorKey` аз рӯи `code`-и
// хато калиди дурустро месозад — маҳз ҳамин ҷо `useCrmError().message`
// истифода мешавад.
//
// ЧАРО РАМЗИ ДАРХОСТ. Ҳар ҷавоби хатои backend
// (`apps/common/api/exception_handler.py`) `request_id` дорад, ва бе он
// дастгирӣ дар журналҳо ҳеҷ чиз ёфта наметавонад. Агар хато аз сервери Next
// омада бошад (`ApiClientError` нест), ҳамон вазифаро `error.digest` иҷро
// мекунад — рамзи мувофиқати журнали сервер. Ҳарду ЯК маъно доранд: «ҳангоми
// муроҷиат ин рамзро гӯед», барои ҳамин зери як ном нишон дода мешаванд.

import { useEffect } from "react";
import Link from "next/link";
import { useLocale } from "../../locale";
import { CRM_HOME_HREF } from "../../features/crm/navigation";
import { CrmErrorState } from "../../features/crm/shared/components";
import { crmRequestId, isForbiddenError, isNotFoundError, useCrmError } from "../../features/crm/shared/errors";

export default function CrmError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useLocale();
  const { message } = useCrmError();

  // Хатои қабати CRM набояд хомӯшона нопадид шавад: консол ягона ҷоест, ки
  // тафсилоти пурраи `stack` дар муҳити production боқӣ мемонад.
  useEffect(() => {
    console.error("CRM segment error", error);
  }, [error]);

  const requestId = crmRequestId(error) || (error.digest ?? "");
  const variant = isForbiddenError(error)
    ? "forbidden"
    : isNotFoundError(error)
      ? "notFound"
      : "error";

  return (
    <CrmErrorState
      variant={variant}
      message={message(error)}
      requestId={requestId === "" ? null : requestId}
      onRetry={reset}
      retryLabel={t("crm.errors.retry")}
      action={
        <Link href={CRM_HOME_HREF} className="crm-focusable">
          {t("crm.navigation.backToCrm")}
        </Link>
      }
    />
  );
}
