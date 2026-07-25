"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { ImportJob } from "@buildhub/types";
import { ApiClientError } from "@buildhub/api-client";
import { errorMessage } from "@buildhub/i18n";
import { useLocale } from "../../../locale";

function ImportInner() {
  const { client } = useAuth();
  const { locale } = useLocale();
  const buildingId = useSearchParams().get("building") ?? "";

  const [job, setJob] = useState<ImportJob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fail = (e: unknown) =>
    setError(e instanceof ApiClientError ? errorMessage(locale, e.code, e.message) : "…");

  const upload = async (file: File) => {
    setBusy(true);
    setError(null);
    setJob(null);
    try {
      setJob(await client.uploadImport(buildingId, file));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!job) return;
    setBusy(true);
    setError(null);
    try {
      const dispatched = await client.confirmImport(job.id);
      setJob(dispatched);
      // Confirm only ENQUEUES a Celery task; poll until the worker finishes
      // (with eager Celery it is already completed on the first read).
      const terminal = ["completed", "failed", "cancelled"];
      for (let i = 0; i < 30 && !terminal.includes(dispatched.status); i += 1) {
        await new Promise((r) => setTimeout(r, 1000));
        const latest = await client.importJob(job.id);
        setJob(latest);
        if (terminal.includes(latest.status)) break;
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  if (!buildingId) {
    return (
      <div className="stack">
        <p className="error">Бино интихоб нашудааст.</p>
        <Link href="/inventory">← Бозгашт</Link>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>Воридоти объектҳо</h1>
        <Link href="/inventory">← Объектҳо</Link>
      </div>
      <p className="muted">
        Сутуни ҳатмӣ: <code>number</code>. Ихтиёрӣ: base_price, total_area, floor_number, rooms,
        discount_percent, unit_type...
      </p>

      <input
        type="file"
        accept=".csv,.xlsx"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
        style={{ maxWidth: 360 }}
      />

      {error && <div className="error">{error}</div>}

      {job && (
        <div className="stack">
          <div className="cards">
            <div className="card">
              <div className="k">Ҳолат</div>
              <div className="v">{job.status}</div>
            </div>
            <div className="card">
              <div className="k">Сатрҳо</div>
              <div className="v">{job.total_rows}</div>
            </div>
            <div className="card">
              <div className="k">Дуруст</div>
              <div className="v">{job.valid_rows}</div>
            </div>
            <div className="card">
              <div className="k">Хато</div>
              <div className="v">{job.error_rows}</div>
            </div>
            <div className="card">
              <div className="k">Сохташуда</div>
              <div className="v">{job.created_rows}</div>
            </div>
          </div>

          {job.header_errors && job.header_errors.length > 0 && (
            <div className="error">Хатои сарлавҳа: {JSON.stringify(job.header_errors)}</div>
          )}

          {job.row_results && job.row_results.some((r) => !r.valid) && (
            <table>
              <thead>
                <tr>
                  <th>Сатр</th>
                  <th>Рақам</th>
                  <th>Хатогиҳо</th>
                </tr>
              </thead>
              <tbody>
                {job.row_results
                  .filter((r) => !r.valid)
                  .slice(0, 50)
                  .map((r) => (
                    <tr key={r.row}>
                      <td>{r.row}</td>
                      <td>{r.number ?? "—"}</td>
                      <td className="error">{JSON.stringify(r.errors)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {job.status === "validated" && job.valid_rows > 0 && (
            <div>
              <button onClick={confirm} disabled={busy}>
                Тасдиқ ва воридот ({job.valid_rows})
              </button>
            </div>
          )}
          {job.status === "completed" && (
            <p>✅ {job.created_rows} объект бомуваффақият ворид карда шуд.</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function ImportPage() {
  return (
    <Suspense fallback={<div>…</div>}>
      <ImportInner />
    </Suspense>
  );
}
