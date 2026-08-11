"use client";

// Боркунии файл дар ПОРТАЛ: `presign` -> `PUT` -> `complete`.
//
// *** ЧАРО РОҲИ КОРМАНДИИ `/files/` ДИГАР КОР НАМЕКУНАД ***
// Backend ҳоло ошкоро талаб мекунад, ки файли ба сатри муштарӣ вобаста
// (далели пардохт, замимаи дархост) аз ҶОНИБИ ҲАМИН корбар ва дар
// категорияи иҷозатдодашуда бор шуда бошад
// (`services_upload.ensure_customer_file`). Файли аз `/files/presign-upload/`
// омада ҳарду шартро иҷро карда наметавонад ва 404 мегирад — бинобар ин
// ҷараён ба `/portal/uploads/` кӯчид.
//
// *** ЧАРО ҚАДАМИ МИЁНА ИН ҶО, НА ДАР `api-client` ***
// `PUT` ба анбор БЕ `Authorization` меравад (имзо дар худи URL аст), вале
// seam-и `CustomerPortalHttp` ҳамеша токен ва CSRF мегузорад. Аз ин рӯ
// қадами байтҳо дар қабати app мемонад ва ду қадами REST дар мизоҷ.
//
// ҲЕҶ `<input type="file">` худаш ин ҷо нест — ин танҳо мантиқи транспорт аст.

import type { ApiClient } from "@buildhub/api-client";
import type { PortalUploadCategory, UUID } from "@buildhub/types";

/**
 * Файлро бор мекунад ва `id`-и `FileObject`-и ТАЙЁРро бармегардонад.
 *
 * Хатои ҳар се қадам бетағйир боло партофта мешавад: саҳифа худаш қарор
 * мегирад, ки кадом ҷумларо нишон диҳад («файл нарасид» ё «маълумот
 * нодуруст»).
 */
export async function uploadPortalFile(
  client: ApiClient,
  file: File,
  category: PortalUploadCategory
): Promise<UUID> {
  const presigned = await client.customerPortal.uploads.presign({
    filename: file.name,
    content_type: file.type || "application/octet-stream",
    size: file.size,
    category,
  });

  // ДИҚҚАТ: ҳеҷ сарлавҳаи `Authorization` — имзо дар худи URL аст.
  const response = await fetch(presigned.upload.url, {
    method: presigned.upload.method || "PUT",
    headers: presigned.upload.headers ?? {},
    body: file,
  });
  if (!response.ok) throw new Error(`portal upload failed: ${response.status}`);

  const completed = await client.customerPortal.uploads.complete({
    file_id: presigned.file.id,
  });
  return completed.id;
}
