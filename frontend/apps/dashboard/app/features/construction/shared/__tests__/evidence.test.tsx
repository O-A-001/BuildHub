// Тестҳои галереяи далелҳо.
//
// ФАРЗИЯҲОИ АСОСӢ:
//   * ҲЕҶ URL-и мустақим — backend онро ҚАСДАН намедиҳад, боркашӣ танҳо аз
//     `POST …/download/` мегузарад;
//   * файли ОМОДАНАШУДА тугмаи баста ва сабаби МАТНӢ мегирад (§28);
//   * номи дастраси тугма номи ФАЙЛРО дар бар мегирад — вагарна дар галереяи
//     20-корта бист тугмаи «Боргирӣ» фарқнашаванда мебуд.

import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  ConstructionEvidenceGallery,
  formatFileSize,
  isImageEvidence,
} from "../components/ConstructionEvidenceGallery";
import type { ConstructionEvidenceItem } from "../contracts";

const t = (key: string): string => translate("tg", key);

function item(overrides: Partial<ConstructionEvidenceItem> = {}): ConstructionEvidenceItem {
  return {
    id: "e-1",
    fileName: "beton.jpg",
    contentType: "image/jpeg",
    size: 2048,
    fileStatus: "ready",
    kind: "photo",
    caption: "Рехтани бетон",
    capturedAt: "2026-08-01T09:00:00Z",
    createdAt: "2026-08-01T10:00:00Z",
    ...overrides,
  };
}

describe("формат", () => {
  it("`formatFileSize` воҳиди 1024-ро истифода мебарад", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2.0 KB");
    expect(formatFileSize(1024 * 1024 * 5)).toBe("5.0 MB");
    // `null` = ҳаҷм маълум нест (нуқс онро умуман намедиҳад) -> сатри холӣ.
    expect(formatFileSize(null)).toBe("");
    expect(formatFileSize(-1)).toBe("");
  });

  it("`isImageEvidence` танҳо аз рӯи `content_type` кор мекунад", () => {
    expect(isImageEvidence(item({ contentType: "image/png" }))).toBe(true);
    // Васеъшавии файл дурӯғ гуфта метавонад — сарлавҳаи storage не.
    expect(isImageEvidence(item({ fileName: "x.jpg", contentType: "application/pdf" }))).toBe(
      false
    );
  });
});

describe("ConstructionEvidenceGallery", () => {
  it("минтақаи номдор ва рӯйхати воқеӣ месозад", () => {
    renderWithLocale(<ConstructionEvidenceGallery items={[item()]} />);
    expect(
      screen.getByRole("region", { name: t("construction.evidence.title") })
    ).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  // *** ҲЕҶ URL-и МУСТАҚИМ ***
  it("бе `previewUrl` ҳеҷ `<img>` намесозад", () => {
    const { container } = renderWithLocale(<ConstructionEvidenceGallery items={[item()]} />);
    expect(container.querySelector("img")).toBeNull();
  });

  it("бо `previewUrl` сурат `alt`-и маънодор мегирад", () => {
    renderWithLocale(
      <ConstructionEvidenceGallery items={[item()]} previewUrl={() => "blob:preview"} />
    );
    // `alt` аз сарлавҳа меояд — сурат мазмуни маънодор аст, на ороиш.
    expect(screen.getByRole("img", { name: "Рехтани бетон" })).toBeInTheDocument();
  });

  it("бе сарлавҳа `alt` номи файл мешавад", () => {
    renderWithLocale(
      <ConstructionEvidenceGallery
        items={[item({ caption: "" })]}
        previewUrl={() => "blob:preview"}
      />
    );
    expect(screen.getByRole("img", { name: "beton.jpg" })).toBeInTheDocument();
  });

  it("файли ғайри-сурат ҳатто бо URL `<img>` намегирад", () => {
    const { container } = renderWithLocale(
      <ConstructionEvidenceGallery
        items={[item({ contentType: "application/pdf" })]}
        previewUrl={() => "blob:preview"}
      />
    );
    expect(container.querySelector("img")).toBeNull();
  });

  it("номи дастраси тугма номи ФАЙЛРО дар бар мегирад", async () => {
    const user = userEvent.setup();
    const onDownload = vi.fn();
    renderWithLocale(
      <ConstructionEvidenceGallery
        items={[item(), item({ id: "e-2", fileName: "plan.pdf", contentType: "application/pdf" })]}
        onDownload={onDownload}
      />
    );
    await user.click(
      screen.getByRole("button", { name: `${t("construction.common.download")}: plan.pdf` })
    );
    expect(onDownload).toHaveBeenCalledTimes(1);
    expect(onDownload.mock.calls[0]?.[0]).toMatchObject({ id: "e-2" });
  });

  // *** §28 ***
  it("файли ОМОДАНАШУДА тугмаи баста ва сабаби МАТНӢ дорад", () => {
    renderWithLocale(
      <ConstructionEvidenceGallery items={[item({ fileStatus: "pending" })]} onDownload={vi.fn()} />
    );
    expect(
      screen.getByRole("button", { name: `${t("construction.common.download")}: beton.jpg` })
    ).toBeDisabled();
    expect(screen.getByText(t("construction.evidence.notReady"))).toBeInTheDocument();
    // Нишонаи ҳолат низ матн дорад, на танҳо ранг.
    expect(screen.getByText(t("construction.fileStatus.pending"))).toBeInTheDocument();
  });

  it("файли ОМОДА нишонаи ҳолат надорад ва тугмааш кушода аст", () => {
    renderWithLocale(<ConstructionEvidenceGallery items={[item()]} onDownload={vi.fn()} />);
    expect(
      screen.getByRole("button", { name: `${t("construction.common.download")}: beton.jpg` })
    ).toBeEnabled();
    expect(screen.queryByText(t("construction.evidence.notReady"))).not.toBeInTheDocument();
  });

  it("навъи далел нишонаи худро мегирад, набудани он — не", () => {
    renderWithLocale(
      <ConstructionEvidenceGallery items={[item({ kind: "before" }), item({ id: "e-2", kind: "" })]} />
    );
    expect(screen.getByText(t("construction.evidenceKind.before"))).toBeInTheDocument();
    // Далели санҷиш навъ надорад — нишонаи холӣ сохта намешавад.
    expect(screen.queryByText("construction.evidenceKind.")).not.toBeInTheDocument();
  });

  it("номи набуда бо матни ошкоро иваз мешавад", () => {
    renderWithLocale(<ConstructionEvidenceGallery items={[item({ fileName: "" })]} />);
    expect(screen.getByText(t("construction.evidence.unnamed"))).toBeInTheDocument();
  });

  it("ҳаҷми НОМАЪЛУМ (`null`) сатри холӣ намесозад", () => {
    const { container } = renderWithLocale(
      <ConstructionEvidenceGallery items={[item({ size: null, capturedAt: null })]} />
    );
    // Ҳеҷ «B»/«KB» дар корт нест.
    expect(container.textContent).not.toMatch(/\d+\s?(B|KB|MB)/);
  });

  it("тугмаи хориҷ кардан танҳо бо `onRemove` пайдо мешавад", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    renderWithLocale(<ConstructionEvidenceGallery items={[item()]} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();

    renderWithLocale(<ConstructionEvidenceGallery items={[item()]} onRemove={onRemove} />);
    await user.click(
      screen.getByRole("button", { name: `${t("construction.common.remove")}: beton.jpg` })
    );
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it("ҳолати ХОЛӢ ва ҳолати БОРКУНӢ landmark-ро нигоҳ медоранд", () => {
    const empty = renderWithLocale(<ConstructionEvidenceGallery items={[]} />);
    expect(
      screen.getByRole("region", { name: t("construction.evidence.title") })
    ).toBeInTheDocument();
    expect(screen.getByText(t("construction.evidence.empty"))).toBeInTheDocument();
    empty.unmount();

    renderWithLocale(<ConstructionEvidenceGallery items={[]} loading />);
    expect(
      screen.getByRole("region", { name: t("construction.evidence.title") })
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("`data-file-status` барои тести E2E устувор мемонад", () => {
    const { container } = renderWithLocale(
      <ConstructionEvidenceGallery items={[item({ fileStatus: "pending" })]} />
    );
    expect(container.querySelector('[data-file-status="pending"]')).not.toBeNull();
  });
});
