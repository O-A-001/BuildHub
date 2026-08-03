"use client";

// Идоракунии офисҳои оммавӣ (Phase 4.13, dashboard).
//
// ҚОИДАҲО:
//
// 1. **Ҳеҷ қоидаи бизнес ин ҷо такрор намешавад.** Монеаҳои нашр
//    (`publish_blockers`), инварианти «як офиси асосӣ», валидатсияи телефон ва
//    ҷадвали корӣ — ҳама дар backend. UI танҳо натиҷаро нишон медиҳад ва
//    рамзҳоро тарҷума мекунад.
// 2. **`publication_status`/`is_public` тавассути PATCH иваз намешаванд** —
//    танҳо `publish`/`unpublish`. Ҳамин тавр офис бе валидатсия ба сайт
//    намебарояд.
// 3. **Ҳар mutation `expected_version` мефиристад**; 409 → огоҳии ошкоро ва
//    боркунии дубора, на бознависии хомӯшонаи кори корбари дигар.
// 4. **Иҷозатҳо ошкоро ҷудоанд:** дидан `public_site.view`, таҳрир
//    `public_site.manage`, нашр `public_site.publish`. Тугмаи иҷозатнадошта
//    render НАМЕШАВАД — «ғайрифаъол»-и хомӯш ба корбар сабабро намегӯяд.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  OfficeDto,
  OfficeTranslationDto,
} from "@buildhub/api-client/src/office-settings";
import { OFFICE_TYPES } from "@buildhub/api-client/src/office-settings";
import type { PublicSiteLocale } from "@buildhub/types";

import { useLocale } from "../../locale";
import {
  OFFICE_LOCALES,
  emptyForm,
  isStaleError,
  movedOrder,
  officeErrorText,
  toForm,
  toWriteBody,
  type OfficeFormState,
} from "./helpers";
import { blockerKey, officeTypeKey, resolveT, statusKey, weekdayKey } from "./messages";

const EMPTY_TRANSLATION: OfficeTranslationDto = {
  title: "",
  address_line: "",
  description: "",
  directions: "",
};

type TranslationMap = Partial<Record<PublicSiteLocale, OfficeTranslationDto>>;

export function OfficeSettingsPage() {
  const { client, hasPermission } = useAuth();
  const { locale } = useLocale();
  const t = useMemo(() => resolveT(locale), [locale]);

  const [offices, setOffices] = useState<OfficeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<OfficeFormState>(emptyForm());
  const [translations, setTranslations] = useState<TranslationMap>({});
  const [activeLocale, setActiveLocale] = useState<PublicSiteLocale>("tg");

  const canView = hasPermission("public_site.view");
  const canManage = hasPermission("public_site.manage");
  const canPublish = hasPermission("public_site.publish");

  const api = client.publicSite.offices;

  const handle = useCallback(
    (raised: unknown, fallback: string) => {
      if (isStaleError(raised)) {
        setStale(true);
        return;
      }
      setError(officeErrorText(locale, raised, fallback));
    },
    [locale],
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      const response = await api.list();
      setOffices(response.results);
      setStale(false);
    } catch (raised) {
      setError(officeErrorText(locale, raised, t("officeSettings.loadFailed")));
    } finally {
      setLoading(false);
    }
  }, [api, locale, t]);

  useEffect(() => {
    if (!canView) {
      setLoading(false);
      return;
    }
    void load();
  }, [canView, load]);

  const startCreate = useCallback(() => {
    setEditing("new");
    setForm(emptyForm());
    setTranslations({});
    setError(null);
  }, []);

  const startEdit = useCallback((office: OfficeDto) => {
    setEditing(office.public_id);
    setForm(toForm(office));
    setTranslations({ ...office.translations });
    setError(null);
  }, []);

  const cancel = useCallback(() => {
    setEditing(null);
    setError(null);
  }, []);

  const currentOffice = useMemo(
    () => offices.find((office) => office.public_id === editing) ?? null,
    [offices, editing],
  );

  const save = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const body = toWriteBody(form);
      const saved =
        editing === "new"
          ? await api.create(body)
          : await api.update(String(editing), body, currentOffice?.row_version ?? 0);
      // Тарҷумаҳо сатри ҶУДОГОНАанд ва version-и офисро намехоҳанд, вале
      // ҳамеша ПАС АЗ сабти худи офис фиристода мешаванд: агар офис сохта
      // нашавад, тарҷумаи «бесоҳиб» боқӣ намемонад.
      const payload: TranslationMap = {};
      for (const item of OFFICE_LOCALES) {
        const row = translations[item];
        if (row) payload[item] = row;
      }
      if (Object.keys(payload).length > 0) {
        await api.setTranslations(saved.public_id, { translations: payload });
      }
      setEditing(null);
      await load();
    } catch (raised) {
      handle(raised, t("officeSettings.loadFailed"));
    } finally {
      setBusy(false);
    }
  }, [api, currentOffice, editing, form, handle, load, t, translations]);

  const remove = useCallback(
    async (office: OfficeDto) => {
      setBusy(true);
      setError(null);
      try {
        await api.remove(office.public_id);
        await load();
      } catch (raised) {
        handle(raised, t("officeSettings.error.publishedDelete"));
      } finally {
        setBusy(false);
      }
    },
    [api, handle, load, t],
  );

  const togglePublication = useCallback(
    async (office: OfficeDto) => {
      setBusy(true);
      setError(null);
      try {
        if (office.publication_status === "published") {
          await api.unpublish(office.public_id, office.row_version);
        } else {
          await api.publish(office.public_id, office.row_version);
        }
        await load();
      } catch (raised) {
        handle(raised, t("officeSettings.loadFailed"));
      } finally {
        setBusy(false);
      }
    },
    [api, handle, load, t],
  );

  const move = useCallback(
    async (office: OfficeDto, delta: number) => {
      const ids = offices.map((row) => row.public_id);
      const next = movedOrder(ids, office.public_id, delta);
      if (next.join() === ids.join()) return;
      setBusy(true);
      setError(null);
      try {
        const response = await api.reorder(next);
        setOffices(response.results);
      } catch (raised) {
        handle(raised, t("officeSettings.loadFailed"));
      } finally {
        setBusy(false);
      }
    },
    [api, handle, offices, t],
  );

  if (!canView) {
    return (
      <section>
        <h1>{t("officeSettings.deniedTitle")}</h1>
        <p>{t("officeSettings.deniedText")}</p>
      </section>
    );
  }

  const translation = translations[activeLocale] ?? EMPTY_TRANSLATION;
  const setTranslationField = (field: keyof OfficeTranslationDto, value: string) => {
    setTranslations((previous) => ({
      ...previous,
      [activeLocale]: { ...(previous[activeLocale] ?? EMPTY_TRANSLATION), [field]: value },
    }));
  };

  return (
    <section aria-labelledby="offices-title">
      <h1 id="offices-title">{t("officeSettings.title")}</h1>
      <p>{t("officeSettings.subtitle")}</p>

      {stale ? (
        <p role="alert">
          {t("officeSettings.error.stale")}{" "}
          <button type="button" onClick={() => void load()}>
            {t("officeSettings.action.save")}
          </button>
        </p>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}

      {loading ? <p>{t("officeSettings.loading")}</p> : null}

      {!loading && offices.length === 0 ? <p>{t("officeSettings.empty")}</p> : null}

      {!loading && offices.length > 0 ? (
        <>
          <p>
            {t("officeSettings.count")}: <strong>{offices.length}</strong>
          </p>
          <ul>
            {offices.map((office, index) => (
              <li key={office.public_id} data-office={office.public_id}>
                <h2>{office.name}</h2>
                <p>{t(officeTypeKey(office.office_type))}</p>
                <p data-status={office.publication_status}>
                  {t(statusKey(office.publication_status))}
                </p>
                {office.is_primary ? <p>{t("officeSettings.primaryBadge")}</p> : null}

                {office.publish_blockers.length > 0 ? (
                  <div>
                    <h3>{t("officeSettings.blockers.title")}</h3>
                    <ul>
                      {office.publish_blockers.map((code) => (
                        <li key={code}>{t(blockerKey(code))}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {canManage ? (
                  <>
                    <button type="button" onClick={() => startEdit(office)} disabled={busy}>
                      {t("officeSettings.action.edit")}
                    </button>
                    <button type="button" onClick={() => void remove(office)} disabled={busy}>
                      {t("officeSettings.action.delete")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void move(office, -1)}
                      disabled={busy || index === 0}
                    >
                      {t("officeSettings.action.moveUp")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void move(office, 1)}
                      disabled={busy || index === offices.length - 1}
                    >
                      {t("officeSettings.action.moveDown")}
                    </button>
                  </>
                ) : null}

                {canPublish ? (
                  <button
                    type="button"
                    onClick={() => void togglePublication(office)}
                    disabled={busy}
                  >
                    {office.publication_status === "published"
                      ? t("officeSettings.action.unpublish")
                      : t("officeSettings.action.publish")}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {canManage && editing === null ? (
        <button type="button" onClick={startCreate}>
          {t("officeSettings.action.create")}
        </button>
      ) : null}

      {canManage && editing !== null ? (
        <form
          aria-label={t("officeSettings.title")}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <p>
            <label htmlFor="office-name">{t("officeSettings.field.name")}</label>
            <input
              id="office-name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
            />
            <span>{t("officeSettings.field.nameHint")}</span>
          </p>

          <p>
            <label htmlFor="office-type">{t("officeSettings.field.officeType")}</label>
            <select
              id="office-type"
              value={form.officeType}
              onChange={(event) =>
                setForm({ ...form, officeType: event.target.value as OfficeDto["office_type"] })
              }
            >
              {OFFICE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(officeTypeKey(type))}
                </option>
              ))}
            </select>
          </p>

          <p>
            <label htmlFor="office-address">{t("officeSettings.field.address")}</label>
            <input
              id="office-address"
              value={form.address}
              onChange={(event) => setForm({ ...form, address: event.target.value })}
            />
          </p>

          <p>
            <label htmlFor="office-city">{t("officeSettings.field.city")}</label>
            <input
              id="office-city"
              value={form.city}
              onChange={(event) => setForm({ ...form, city: event.target.value })}
            />
          </p>

          <p>
            <label htmlFor="office-lat">{t("officeSettings.field.latitude")}</label>
            <input
              id="office-lat"
              value={form.latitude}
              onChange={(event) => setForm({ ...form, latitude: event.target.value })}
            />
          </p>

          <p>
            <label htmlFor="office-lng">{t("officeSettings.field.longitude")}</label>
            <input
              id="office-lng"
              value={form.longitude}
              onChange={(event) => setForm({ ...form, longitude: event.target.value })}
            />
          </p>

          <p>
            <label htmlFor="office-phones">{t("officeSettings.field.phones")}</label>
            <textarea
              id="office-phones"
              value={form.phones}
              onChange={(event) => setForm({ ...form, phones: event.target.value })}
            />
            <span>{t("officeSettings.field.listHint")}</span>
          </p>

          <p>
            <label htmlFor="office-emails">{t("officeSettings.field.emails")}</label>
            <textarea
              id="office-emails"
              value={form.emails}
              onChange={(event) => setForm({ ...form, emails: event.target.value })}
            />
          </p>

          <fieldset>
            <legend>{t("officeSettings.field.workingHours")}</legend>
            {form.workingHours.map((row, index) => (
              <p key={row.day}>
                <label htmlFor={`office-day-${row.day}`}>{t(weekdayKey(row.day))}</label>
                <input
                  id={`office-day-${row.day}`}
                  type="checkbox"
                  checked={row.is_closed}
                  aria-label={`${t(weekdayKey(row.day))} — ${t("officeSettings.hours.closed")}`}
                  onChange={(event) => {
                    const next = [...form.workingHours];
                    next[index] = { ...row, is_closed: event.target.checked };
                    setForm({ ...form, workingHours: next });
                  }}
                />
                <input
                  aria-label={`${t(weekdayKey(row.day))} — ${t("officeSettings.hours.opens")}`}
                  value={row.opens}
                  disabled={row.is_closed}
                  onChange={(event) => {
                    const next = [...form.workingHours];
                    next[index] = { ...row, opens: event.target.value };
                    setForm({ ...form, workingHours: next });
                  }}
                />
                <input
                  aria-label={`${t(weekdayKey(row.day))} — ${t("officeSettings.hours.closes")}`}
                  value={row.closes}
                  disabled={row.is_closed}
                  onChange={(event) => {
                    const next = [...form.workingHours];
                    next[index] = { ...row, closes: event.target.value };
                    setForm({ ...form, workingHours: next });
                  }}
                />
              </p>
            ))}
          </fieldset>

          <fieldset>
            <legend>{t("officeSettings.translations.title")}</legend>
            <p>{t("officeSettings.translations.hint")}</p>
            {OFFICE_LOCALES.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={activeLocale === item}
                onClick={() => setActiveLocale(item)}
              >
                {item}
              </button>
            ))}
            <p>
              <label htmlFor="office-translation-title">
                {t("officeSettings.translations.name")}
              </label>
              <input
                id="office-translation-title"
                value={translation.title}
                onChange={(event) => setTranslationField("title", event.target.value)}
              />
            </p>
            <p>
              <label htmlFor="office-translation-address">
                {t("officeSettings.translations.addressLine")}
              </label>
              <input
                id="office-translation-address"
                value={translation.address_line}
                onChange={(event) => setTranslationField("address_line", event.target.value)}
              />
            </p>
            <p>
              <label htmlFor="office-translation-directions">
                {t("officeSettings.translations.directions")}
              </label>
              <input
                id="office-translation-directions"
                value={translation.directions}
                onChange={(event) => setTranslationField("directions", event.target.value)}
              />
            </p>
          </fieldset>

          <fieldset>
            <legend>{t("officeSettings.field.showMap")}</legend>
            <label htmlFor="office-primary">
              <input
                id="office-primary"
                type="checkbox"
                checked={form.isPrimary}
                onChange={(event) => setForm({ ...form, isPrimary: event.target.checked })}
              />
              {t("officeSettings.field.isPrimary")}
            </label>
            <label htmlFor="office-show-map">
              <input
                id="office-show-map"
                type="checkbox"
                checked={form.showMap}
                onChange={(event) => setForm({ ...form, showMap: event.target.checked })}
              />
              {t("officeSettings.field.showMap")}
            </label>
            <label htmlFor="office-show-phones">
              <input
                id="office-show-phones"
                type="checkbox"
                checked={form.showPhones}
                onChange={(event) => setForm({ ...form, showPhones: event.target.checked })}
              />
              {t("officeSettings.field.showPhones")}
            </label>
            <label htmlFor="office-show-emails">
              <input
                id="office-show-emails"
                type="checkbox"
                checked={form.showEmails}
                onChange={(event) => setForm({ ...form, showEmails: event.target.checked })}
              />
              {t("officeSettings.field.showEmails")}
            </label>
            <label htmlFor="office-show-hours">
              <input
                id="office-show-hours"
                type="checkbox"
                checked={form.showWorkingHours}
                onChange={(event) => setForm({ ...form, showWorkingHours: event.target.checked })}
              />
              {t("officeSettings.field.showWorkingHours")}
            </label>
          </fieldset>

          <button type="submit" disabled={busy}>
            {busy ? t("officeSettings.action.saving") : t("officeSettings.action.save")}
          </button>
          <button type="button" onClick={cancel} disabled={busy}>
            {t("officeSettings.action.cancel")}
          </button>
        </form>
      ) : null}
    </section>
  );
}

export default OfficeSettingsPage;
