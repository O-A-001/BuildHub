"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { Project } from "@buildhub/types";
import { ApiClientError } from "@buildhub/api-client";
import { errorMessage } from "@buildhub/i18n";
import { useLocale } from "../../locale";

export default function ProjectsPage() {
  const { client, hasPermission } = useAuth();
  const { t, locale } = useLocale();
  const [rows, setRows] = useState<Project[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", code: "", project_type: "residential", city: "" });
  const [saving, setSaving] = useState(false);

  const canCreate = hasPermission("project.create");

  const load = useCallback(() => {
    setLoading(true);
    client
      .projects()
      .then((r) => setRows(r.results))
      .catch((e) =>
        setError(e instanceof ApiClientError ? errorMessage(locale, e.code, e.message) : "…")
      )
      .finally(() => setLoading(false));
  }, [client, locale]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await client.createProject(form);
      setForm({ name: "", code: "", project_type: "residential", city: "" });
      load();
    } catch (err) {
      setError(err instanceof ApiClientError ? errorMessage(locale, err.code, err.message) : "…");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div>{t("common.loading")}</div>;

  return (
    <div className="stack">
      <h1>{t("nav.projects")}</h1>
      {error && <div className="error">{error}</div>}

      {canCreate && (
        <form className="row" onSubmit={submit}>
          <input
            placeholder="Ном"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
            style={{ maxWidth: 220 }}
          />
          <input
            placeholder="Код"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            required
            style={{ maxWidth: 120 }}
          />
          <select
            value={form.project_type}
            onChange={(e) => setForm({ ...form, project_type: e.target.value })}
            style={{ maxWidth: 160 }}
          >
            <option value="residential">Истиқоматӣ</option>
            <option value="commercial">Тиҷоратӣ</option>
            <option value="mixed_use">Омехта</option>
          </select>
          <input
            placeholder="Шаҳр"
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
            style={{ maxWidth: 160 }}
          />
          <button type="submit" disabled={saving}>
            {t("common.save")}
          </button>
        </form>
      )}

      <table>
        <thead>
          <tr>
            <th>Ном</th>
            <th>Код</th>
            <th>Навъ</th>
            <th>Шаҳр</th>
            <th>Ҳолат</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td>{p.name}</td>
              <td>{p.code}</td>
              <td>{p.project_type}</td>
              <td>{p.city}</td>
              <td>{p.status}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={5} className="muted">
                —
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
