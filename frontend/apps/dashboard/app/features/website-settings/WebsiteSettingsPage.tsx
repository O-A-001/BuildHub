"use client";

// Саҳифаи идоракунии сомонаи оммавӣ (Phase 4.1, §24 — UI-и МИНИМАЛӢ).
//
// Тартиби кор:
//   * маълумот аз manage API-и `/api/v1/public-site/…` (қарордод §6) меояд;
//   * ҳар mutation-и settings бо `expected_version` меравад; 409 → диалоги
//     «маълумот кӯҳна шуд» бо тугмаи бор кардани нав (ҳеҷ маҷбуран навиштан);
//   * нашр/бекории нашр бо ТАСДИҚ; валидатсияи нокоми сервер (400) айнан
//     нишон дода мешавад — ҳеҷ қоидаи §25 дар frontend такрор намешавад;
//   * иҷозатҳо: view → дидан, manage → таҳрир, publish → нашр,
//     manage_domain → доменҳо (сервер ҳаками ниҳоӣ мемонад).

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { errorMessage } from "@buildhub/i18n";
import { ApiClientError } from "@buildhub/api-client";
import type {
  CompanyDomainDto,
  CompanyDomainType,
  PublicNavigationItemDto,
  PublicSiteSettingsDto,
  UUID,
} from "@buildhub/types";
import { PermissionGate } from "@buildhub/permissions";
import { useLocale } from "../../locale";
import {
  PUBLIC_SITE_MANAGE_DOMAIN_PERMISSION,
  PUBLIC_SITE_MANAGE_PERMISSION,
  PUBLIC_SITE_PUBLISH_PERMISSION,
  PUBLIC_SITE_VIEW_PERMISSION,
} from "./constants";
import {
  errorIssues,
  isStaleError,
  isValidationError,
  toFormState,
  toUpdateBody,
  type SettingsFormState,
} from "./form";
import { ConfirmActionDialog, StaleVersionDialog } from "./dialogs";
import {
  AddressingSection,
  BrandingSection,
  ContactsSection,
  LocalesSection,
  SeoSection,
  type FormPatch,
} from "./FormSections";
import { DomainsSection } from "./DomainsSection";
import { NavigationSection } from "./NavigationSection";

/** Тартиби устувори бандҳои навигатсия: аз рӯи `order`, баъд `id`. */
function sortNavItems(items: readonly PublicNavigationItemDto[]): PublicNavigationItemDto[] {
  return [...items].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

interface Banner {
  kind: "success" | "error";
  text: string;
}

export interface WebsiteSettingsPageProps {
  /**
   * Боркунии логотип. Пешфарз — pipeline-и мавҷудаи files (presign → PUT →
   * complete) тавассути `createFilesApi`; тестҳо дубли худро медиҳанд.
   */
  uploadLogo?: (file: File) => Promise<{ id: UUID }>;
}

export function WebsiteSettingsPage({ uploadLogo }: WebsiteSettingsPageProps) {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();

  const canView = hasPermission(PUBLIC_SITE_VIEW_PERMISSION);
  const canManage = hasPermission(PUBLIC_SITE_MANAGE_PERMISSION);
  const canPublish = hasPermission(PUBLIC_SITE_PUBLISH_PERMISSION);
  const canManageDomain = hasPermission(PUBLIC_SITE_MANAGE_DOMAIN_PERMISSION);

  const [settings, setSettings] = useState<PublicSiteSettingsDto | null>(null);
  const [form, setForm] = useState<SettingsFormState | null>(null);
  const [domains, setDomains] = useState<CompanyDomainDto[]>([]);
  const [navItems, setNavItems] = useState<PublicNavigationItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [publishIssues, setPublishIssues] = useState<string[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"publish" | "unpublish" | null>(null);

  /** Матни хатои умумӣ аз envelope (бо `code`-и backend). */
  const describeError = useCallback(
    (error: unknown): string => {
      if (error instanceof ApiClientError) return errorMessage(locale, error.code, error.message);
      return t("common.unknownError");
    },
    [locale, t]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const [nextSettings, nextDomains, nextNav] = await Promise.all([
        client.publicSite.settings.get(),
        client.publicSite.domains.list(),
        client.publicSite.navigation.list(),
      ]);
      setSettings(nextSettings);
      setForm(toFormState(nextSettings));
      setDomains(nextDomains.results);
      setNavItems(sortNavItems(nextNav.results));
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    if (!canView) return;
    void load();
  }, [canView, load]);

  const onFormChange = useCallback((patch: FormPatch) => {
    setForm((current) => (current === null ? current : { ...current, ...patch }));
  }, []);

  /** Хатои mutation: 409 → диалоги stale; боқимонда → banner. */
  const handleMutationError = useCallback(
    (error: unknown) => {
      if (isStaleError(error)) {
        setStale(true);
        return;
      }
      setBanner({ kind: "error", text: describeError(error) });
    },
    [describeError]
  );

  const applySettings = useCallback((next: PublicSiteSettingsDto) => {
    setSettings(next);
    setForm(toFormState(next));
  }, []);

  const onSave = useCallback(async () => {
    if (settings === null || form === null) return;
    setBusy(true);
    setBanner(null);
    setPublishIssues([]);
    try {
      const next = await client.publicSite.settings.update(
        toUpdateBody(form),
        settings.row_version
      );
      applySettings(next);
      setBanner({ kind: "success", text: t("success.saved") });
    } catch (error) {
      handleMutationError(error);
    } finally {
      setBusy(false);
    }
  }, [applySettings, client, form, handleMutationError, settings, t]);

  const runPublishAction = useCallback(
    async (action: "publish" | "unpublish") => {
      if (settings === null) return;
      setConfirmAction(null);
      setBusy(true);
      setBanner(null);
      setPublishIssues([]);
      try {
        const next =
          action === "publish"
            ? await client.publicSite.settings.publish(settings.row_version)
            : await client.publicSite.settings.unpublish(settings.row_version);
        applySettings(next);
        setBanner({
          kind: "success",
          text: t(action === "publish" ? "websiteSettings.published" : "websiteSettings.unpublished"),
        });
      } catch (error) {
        if (action === "publish" && isValidationError(error)) {
          // Натиҷаи валидатсияи сервер (§25) — рӯйхати пурраи камбудиҳо.
          setPublishIssues(errorIssues(error));
        } else {
          handleMutationError(error);
        }
      } finally {
        setBusy(false);
      }
    },
    [applySettings, client, handleMutationError, settings, t]
  );

  // --- логотип ---------------------------------------------------------------
  const defaultUploader = useMemo(
    () => async (file: File): Promise<{ id: UUID }> => {
      // Import-и lazy: модули files танҳо ҳангоми боркунии воқеӣ лозим аст.
      const { createFilesApi } = await import("@buildhub/api-client/src/files");
      const uploaded = await createFilesApi().uploadFile(file, {
        category: "public-site",
        isPrivate: false,
      });
      return { id: uploaded.id };
    },
    []
  );

  const onUploadLogo = useCallback(
    (file: File) => {
      setUploadError(null);
      const run = uploadLogo ?? defaultUploader;
      void run(file)
        .then((result) => {
          // Танҳо ҳолати форма — маъмур бо «Нигоҳ доштан» тасдиқ мекунад.
          setForm((current) => (current === null ? current : { ...current, logo: result.id }));
        })
        .catch(() => {
          setUploadError(t("websiteSettings.logoUploadFailed"));
        });
    },
    [defaultUploader, t, uploadLogo]
  );

  // --- доменҳо ---------------------------------------------------------------
  const onAddDomain = useCallback(
    async (domain: string, domainType: CompanyDomainType) => {
      setBusy(true);
      setBanner(null);
      try {
        await client.publicSite.domains.create({ domain, domain_type: domainType });
        const fresh = await client.publicSite.domains.list();
        setDomains(fresh.results);
      } catch (error) {
        setBanner({ kind: "error", text: describeError(error) });
      } finally {
        setBusy(false);
      }
    },
    [client, describeError]
  );

  // Санҷиши DNS нокомии худро ҳамчун МАЪЛУМОТ бармегардонад (200 бо
  // `failure_reason`), на ҳамчун истисно — бинобар ин `catch` танҳо барои
  // хатои воқеии шабака/иҷозат аст ва натиҷаи манфӣ дар ҷадвал дида мешавад.
  const onVerifyDomain = useCallback(
    async (id: string) => {
      setBusy(true);
      setBanner(null);
      try {
        const checked = await client.publicSite.domains.verify(id);
        setDomains((current) => current.map((row) => (row.id === checked.id ? checked : row)));
      } catch (error) {
        setBanner({ kind: "error", text: describeError(error) });
      } finally {
        setBusy(false);
      }
    },
    [client, describeError]
  );

  const onActivateDomain = useCallback(
    async (id: string) => {
      setBusy(true);
      setBanner(null);
      try {
        // Backend ҳакам аст: гузариш танҳо баъд аз `verified_at` мегузарад.
        const updated = await client.publicSite.domains.update(id, { status: "active" });
        setDomains((current) => current.map((row) => (row.id === updated.id ? updated : row)));
      } catch (error) {
        setBanner({ kind: "error", text: describeError(error) });
      } finally {
        setBusy(false);
      }
    },
    [client, describeError]
  );

  // --- навигатсия ------------------------------------------------------------
  const onMoveNavItem = useCallback(
    async (id: string, direction: -1 | 1) => {
      const index = navItems.findIndex((item) => item.id === id);
      const current = navItems[index];
      const neighbor = navItems[index + direction];
      if (current === undefined || neighbor === undefined) return;
      setBusy(true);
      setBanner(null);
      try {
        // Мубодилаи `order`-и ду банди ҳамсоя — ду PATCH-и пайдарпай.
        await client.publicSite.navigation.update(current.id, { order: neighbor.order });
        await client.publicSite.navigation.update(neighbor.id, { order: current.order });
        const fresh = await client.publicSite.navigation.list();
        setNavItems(sortNavItems(fresh.results));
      } catch (error) {
        setBanner({ kind: "error", text: describeError(error) });
      } finally {
        setBusy(false);
      }
    },
    [client, describeError, navItems]
  );

  const onToggleNavVisible = useCallback(
    async (id: string) => {
      const item = navItems.find((row) => row.id === id);
      if (item === undefined) return;
      setBusy(true);
      setBanner(null);
      try {
        const next = await client.publicSite.navigation.update(item.id, {
          is_visible: !item.is_visible,
        });
        setNavItems((current) =>
          sortNavItems(current.map((row) => (row.id === next.id ? next : row)))
        );
      } catch (error) {
        setBanner({ kind: "error", text: describeError(error) });
      } finally {
        setBusy(false);
      }
    },
    [client, describeError, navItems]
  );

  const onStaleReload = useCallback(() => {
    setStale(false);
    setBanner(null);
    setPublishIssues([]);
    void load();
  }, [load]);

  // --- render ----------------------------------------------------------------
  if (!canView) {
    return (
      <main>
        <h1>{t("websiteSettings.deniedTitle")}</h1>
        <p>{t("websiteSettings.deniedText")}</p>
      </main>
    );
  }

  if (loading) {
    return (
      <main>
        <h1>{t("websiteSettings.title")}</h1>
        <p>{t("common.loading")}</p>
      </main>
    );
  }

  if (loadFailed || settings === null || form === null) {
    return (
      <main>
        <h1>{t("websiteSettings.title")}</h1>
        <p role="alert">{t("websiteSettings.loadFailed")}</p>
        <button type="button" onClick={() => void load()}>
          {t("common.retry")}
        </button>
      </main>
    );
  }

  return (
    <main>
      <h1>{t("websiteSettings.title")}</h1>
      <p>{t("websiteSettings.hint")}</p>
      {!canManage ? <p>{t("websiteSettings.readOnly")}</p> : null}

      {banner !== null ? (
        <p role={banner.kind === "error" ? "alert" : "status"}>{banner.text}</p>
      ) : null}

      {/* --- ҳолат ва нашр --- */}
      <section
        aria-label={t("websiteSettings.state")}
        style={{ border: "1px solid #e2e8f0", borderRadius: 8, padding: "1rem", marginBottom: "1rem" }}
      >
        <h2>{t("websiteSettings.state")}</h2>
        <p>
          {t("websiteSettings.state")}: <strong>{t(`websiteSettings.state.${settings.status}`)}</strong>
        </p>
        {settings.published_at !== null ? (
          <p>
            {t("websiteSettings.publishedAt")}: {settings.published_at}
          </p>
        ) : null}
        <span style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
          <input
            id="ws-enabled"
            type="checkbox"
            checked={form.isEnabled}
            disabled={!canManage || busy}
            onChange={(event) => onFormChange({ isEnabled: event.target.checked })}
          />
          <label htmlFor="ws-enabled">{t("websiteSettings.enabled")}</label>
        </span>

        <PermissionGate code={PUBLIC_SITE_PUBLISH_PERMISSION}>
          <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem" }}>
            {settings.status === "published" ? (
              <button type="button" disabled={busy} onClick={() => setConfirmAction("unpublish")}>
                {t("websiteSettings.unpublish")}
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={() => setConfirmAction("publish")}>
                {t("websiteSettings.publish")}
              </button>
            )}
          </div>
        </PermissionGate>

        {publishIssues.length > 0 ? (
          <div role="alert">
            <p>{t("websiteSettings.publishFailed")}</p>
            <ul>
              {publishIssues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <BrandingSection
        form={form}
        onChange={onFormChange}
        disabled={!canManage || busy}
        onUploadLogo={onUploadLogo}
        uploadError={uploadError}
      />
      <ContactsSection form={form} onChange={onFormChange} disabled={!canManage || busy} />
      <LocalesSection form={form} onChange={onFormChange} disabled={!canManage || busy} />
      <SeoSection form={form} onChange={onFormChange} disabled={!canManage || busy} />
      <AddressingSection form={form} onChange={onFormChange} disabled={!canManage || busy} />

      <PermissionGate code={PUBLIC_SITE_MANAGE_PERMISSION}>
        <button type="button" disabled={busy} onClick={() => void onSave()}>
          {t("common.save")}
        </button>
      </PermissionGate>

      <DomainsSection
        domains={domains}
        canManage={canManageDomain}
        onAdd={(domain, domainType) => void onAddDomain(domain, domainType)}
        onVerify={(id) => void onVerifyDomain(id)}
        onActivate={(id) => void onActivateDomain(id)}
        busy={busy}
      />

      <NavigationSection
        items={navItems}
        canManage={canManage}
        onMove={(id, direction) => void onMoveNavItem(id, direction)}
        onToggleVisible={(id) => void onToggleNavVisible(id)}
        busy={busy}
      />

      <ConfirmActionDialog
        open={confirmAction !== null}
        title={
          confirmAction === "unpublish"
            ? t("websiteSettings.unpublish")
            : t("websiteSettings.publish")
        }
        text={
          confirmAction === "unpublish"
            ? t("websiteSettings.unpublishConfirm")
            : t("websiteSettings.publishConfirm")
        }
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction !== null) void runPublishAction(confirmAction);
        }}
      />

      <StaleVersionDialog open={stale} onReload={onStaleReload} onClose={() => setStale(false)} />
    </main>
  );
}
