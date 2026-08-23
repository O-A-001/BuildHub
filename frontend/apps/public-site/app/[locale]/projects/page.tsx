import type { Metadata } from "next";
import Link from "next/link";
import { DEFAULT_LOCALE, type Locale } from "@buildhub/i18n";

import { fetchBootstrap, publicRequestContext } from "../../../lib/bootstrap";
import { fetchProjects } from "../../../lib/projects";
import { isPublicLocale } from "../../../lib/tenant";
import { IconArrowLeft, IconArrowRight } from "../../components/icons";
import { ProjectCard } from "../../components/ProjectCard";

interface PageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const copy: Record<Locale, Record<string, string>> = {
  tg: {
    title: "Лоиҳаҳо",
    subtitle: "Манзили ояндаи худро интихоб кунед",
    search: "Ҷустуҷӯ",
    status: "Ҳолат",
    city: "Шаҳр",
    completion: "Анҷомёбӣ",
    completed: "Анҷомшуда",
    upcoming: "Дар сохтмон",
    featuredOnly: "Танҳо барҷастаҳо",
    sort: "Тартиб",
    apply: "Нишон додан",
    clear: "Пок кардан",
    empty: "Лоиҳаи мувофиқ ёфт нашуд",
    all: "Ҳама",
    previous: "Қаблӣ",
    next: "Баъдӣ",
    results: "натиҷа",
  },
  ru: {
    title: "Проекты",
    subtitle: "Выберите свой будущий дом",
    search: "Поиск",
    status: "Статус",
    city: "Город",
    completion: "Завершение",
    completed: "Завершённые",
    upcoming: "Строящиеся",
    featuredOnly: "Только избранные",
    sort: "Сортировка",
    apply: "Показать",
    clear: "Сбросить",
    empty: "Подходящих проектов не найдено",
    all: "Все",
    previous: "Назад",
    next: "Далее",
    results: "результатов",
  },
  en: {
    title: "Projects",
    subtitle: "Choose your future home",
    search: "Search",
    status: "Status",
    city: "City",
    completion: "Completion",
    completed: "Completed",
    upcoming: "In construction",
    featuredOnly: "Featured only",
    sort: "Sort",
    apply: "Apply",
    clear: "Clear",
    empty: "No matching projects found",
    all: "All",
    previous: "Previous",
    next: "Next",
    results: "results",
  },
};

const sortLabels: Record<Locale, Record<string, string>> = {
  tg: {
    featured: "Барҷастаҳо аввал",
    newest: "Навтарин",
    oldest: "Куҳнатарин",
    completion: "Анҷоми наздик",
    progress: "Пешрафти баланд",
    price_asc: "Нарх: паст ба баланд",
    price_desc: "Нарх: баланд ба паст",
  },
  ru: {
    featured: "Сначала избранные",
    newest: "Сначала новые",
    oldest: "Сначала старые",
    completion: "Ближайшее завершение",
    progress: "Наибольший прогресс",
    price_asc: "Цена по возрастанию",
    price_desc: "Цена по убыванию",
  },
  en: {
    featured: "Featured first",
    newest: "Newest",
    oldest: "Oldest",
    completion: "Completion soonest",
    progress: "Highest progress",
    price_asc: "Price: low to high",
    price_desc: "Price: high to low",
  },
};

function first(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps): Promise<Metadata> {
  const [{ locale: raw }, query, bootstrap, context] = await Promise.all([
    params,
    searchParams,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  const locale = isPublicLocale(raw) ? raw : DEFAULT_LOCALE;
  const title = `${copy[locale].title}${bootstrap ? ` — ${bootstrap.site.name}` : ""}`;
  const filtered = Boolean(
    first(query.search) ||
      first(query.status) ||
      first(query.city) ||
      first(query.completion) ||
      first(query.featured) ||
      first(query.page),
  );
  return {
    title,
    description: copy[locale].subtitle,
    alternates: {
      canonical: `${context.origin}${context.prefix}/${locale}/projects`,
    },
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default async function ProjectsPage({
  params,
  searchParams,
}: PageProps) {
  const [{ locale: raw }, query, bootstrap, context] = await Promise.all([
    params,
    searchParams,
    fetchBootstrap(),
    publicRequestContext(),
  ]);
  if (!bootstrap) return null;
  const locale = isPublicLocale(raw) ? raw : DEFAULT_LOCALE;
  const text = copy[locale];
  const filters = {
    search: first(query.search),
    status: first(query.status),
    city: first(query.city),
    completion: first(query.completion),
    featured: first(query.featured),
    sort: first(query.sort),
    page: first(query.page),
  };
  const catalog = await fetchProjects(locale, filters, context);
  if (!catalog) {
    return (
      <div className="pub-status-page">
        <div>
          <h1>{text.title}</h1>
          <p>{text.empty}</p>
        </div>
      </div>
    );
  }
  const base = `${context.prefix}/${locale}/projects`;
  return (
    <div className="projects-page">
      <header className="projects-heading pub-container">
        <p className="landing-eyebrow">{bootstrap.company.name}</p>
        <h1>{text.title}</h1>
        <p>{text.subtitle}</p>
      </header>
      <section className="pub-container" aria-label={text.search}>
        <form className="project-filters" method="get">
          <label>
            {text.search}
            <input
              name="search"
              defaultValue={filters.search}
              maxLength={100}
            />
          </label>
          <label>
            {text.status}
            <select name="status" defaultValue={filters.status}>
              <option value="">{text.all}</option>
              {catalog.filter_options.statuses.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            {text.city}
            <select name="city" defaultValue={filters.city}>
              <option value="">{text.all}</option>
              {catalog.filter_options.cities.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            {text.completion}
            <select name="completion" defaultValue={filters.completion}>
              <option value="">{text.all}</option>
              <option value="upcoming">{text.upcoming}</option>
              <option value="completed">{text.completed}</option>
            </select>
          </label>
          <label className="project-filter-check">
            <input
              type="checkbox"
              name="featured"
              value="true"
              defaultChecked={filters.featured === "true"}
            />
            {text.featuredOnly}
          </label>
          <label>
            {text.sort}
            <select name="sort" defaultValue={filters.sort || "featured"}>
              {catalog.filter_options.sorts.map((value) => (
                <option key={value} value={value}>
                  {sortLabels[locale][value] ?? value}
                </option>
              ))}
            </select>
          </label>
          <button type="submit">{text.apply}</button>
          <Link href={base}>{text.clear}</Link>
        </form>
      </section>
      {/* `<section>`, на `<main>`: саҳифа аллакай `main#main-content`-и
          қабати PublicShell-ро дорад ва ду `main` дар як ҳуҷҷат манъ аст. */}
      <section
        className="pub-container project-results"
        id="projects-results"
        tabIndex={-1}
      >
        <p className="project-count" aria-live="polite">
          {catalog.count} {text.results}
        </p>
        {catalog.results.length ? (
          <div className="project-grid" role="list">
            {catalog.results.map((project) => (
              <div role="listitem" key={project.public_id ?? project.slug}>
                <ProjectCard
                  project={project}
                  locale={locale}
                  prefix={context.prefix}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="project-empty">
            <h2>{text.empty}</h2>
            <Link className="pub-cta" href={base}>
              {text.clear}
            </Link>
          </div>
        )}
        {catalog.total_pages > 1 ? (
          <nav className="project-pagination" aria-label="Pagination">
            {catalog.previous ? (
              <Link href={`${base}${catalog.previous}`} rel="prev">
                <IconArrowLeft size={16} />
                {text.previous}
              </Link>
            ) : (
              <span />
            )}
            <span className="project-pagination-state">
              {catalog.page} / {catalog.total_pages}
            </span>
            {catalog.next ? (
              <Link href={`${base}${catalog.next}`} rel="next">
                {text.next}
                <IconArrowRight size={16} />
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </section>
    </div>
  );
}
