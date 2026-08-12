// Портфели лоиҳаҳо (Phase 10.2) — `models_portfolio.ProjectPortfolio` ва
// `ProjectPortfolioMembership`.
//
// *** ПОРТФЕЛ ГУРӮҲ АСТ, НА ИЕРАРХИЯ ***
// Як лоиҳа метавонад ба якчанд портфел дохил шавад (узвият ҷадвали ҷудост),
// бинобар ин матнҳо «илова кардан»/«хориҷ кардан» мегӯянд, на «кӯчонидан»:
// хориҷ кардани лоиҳа аз портфел худи лоиҳаро нест намекунад ва корбар бояд
// инро аз матн бифаҳмад.

import type { ExecutiveNamespace } from "./types";

export const portfolio: ExecutiveNamespace = {
  tg: {
    "executive.portfolio.title": "Портфелҳои лоиҳаҳо",
    "executive.portfolio.subtitle": "Гурӯҳбандии лоиҳаҳо барои ҷамъбасти роҳбарӣ",
    "executive.portfolio.detailTitle": "Портфели лоиҳаҳо",
    "executive.portfolio.name": "Номи портфел",
    "executive.portfolio.code": "Коди портфел",
    "executive.portfolio.description": "Тавсиф",
    "executive.portfolio.manager": "Роҳбари портфел",
    "executive.portfolio.noManager": "Роҳбар таъин нашудааст",
    "executive.portfolio.status": "Ҳолати портфел",
    "executive.portfolio.sortOrder": "Тартиби намоиш",
    "executive.portfolio.projectCount": "Шумораи лоиҳаҳо",
    "executive.portfolio.projects": "Лоиҳаҳои портфел",
    "executive.portfolio.addProject": "Илова кардани лоиҳа",
    "executive.portfolio.addProjectHint": "Як лоиҳа метавонад дар якчанд портфел бошад",
    "executive.portfolio.removeProject": "Хориҷ кардани лоиҳа",
    "executive.portfolio.removeConfirm":
      "Лоиҳаро аз ин портфел хориҷ мекунед? Худи лоиҳа нест намешавад.",
    "executive.portfolio.empty": "Ягон портфел вуҷуд надорад",
    "executive.portfolio.emptyHint":
      "Портфели аввалро созед, то лоиҳаҳоро барои ҷамъбаст гурӯҳбандӣ кунед",
    "executive.portfolio.notFound": "Портфел ёфт нашуд",
    "executive.portfolio.create": "Портфели нав",
    "executive.portfolio.edit": "Тағйири портфел",
    "executive.portfolio.delete": "Нест кардани портфел",
    "executive.portfolio.saved": "Портфел нигоҳ дошта шуд",
    "executive.portfolio.deleted": "Портфел нест карда шуд",
    "executive.portfolio.kpis": "Нишондиҳандаҳои портфел",
    "executive.portfolio.selectProject": "Интихоби лоиҳа",
    "executive.portfolio.projectAdded": "Лоиҳа ба портфел илова шуд",
    "executive.portfolio.projectRemoved": "Лоиҳа аз портфел хориҷ шуд",
    "executive.portfolio.backToList": "Бозгашт ба рӯйхати портфелҳо",

    // --- enum (`models_portfolio.PortfolioStatus`) ---
    "executive.portfolioStatus.active": "Фаъол",
    "executive.portfolioStatus.paused": "Муваққатан истода",
    "executive.portfolioStatus.completed": "Анҷомёфта",
    "executive.portfolioStatus.archived": "Ба бойгонӣ гузошта",
  },

  ru: {
    "executive.portfolio.title": "Портфели проектов",
    "executive.portfolio.subtitle": "Группировка проектов для сводки руководства",
    "executive.portfolio.detailTitle": "Портфель проектов",
    "executive.portfolio.name": "Название портфеля",
    "executive.portfolio.code": "Код портфеля",
    "executive.portfolio.description": "Описание",
    "executive.portfolio.manager": "Руководитель портфеля",
    "executive.portfolio.noManager": "Руководитель не назначен",
    "executive.portfolio.status": "Статус портфеля",
    "executive.portfolio.sortOrder": "Порядок отображения",
    "executive.portfolio.projectCount": "Количество проектов",
    "executive.portfolio.projects": "Проекты портфеля",
    "executive.portfolio.addProject": "Добавить проект",
    "executive.portfolio.addProjectHint": "Один проект может входить в несколько портфелей",
    "executive.portfolio.removeProject": "Убрать проект",
    "executive.portfolio.removeConfirm":
      "Убрать проект из этого портфеля? Сам проект не будет удалён.",
    "executive.portfolio.empty": "Портфелей нет",
    "executive.portfolio.emptyHint":
      "Создайте первый портфель, чтобы сгруппировать проекты для сводки",
    "executive.portfolio.notFound": "Портфель не найден",
    "executive.portfolio.create": "Новый портфель",
    "executive.portfolio.edit": "Изменить портфель",
    "executive.portfolio.delete": "Удалить портфель",
    "executive.portfolio.saved": "Портфель сохранён",
    "executive.portfolio.deleted": "Портфель удалён",
    "executive.portfolio.kpis": "Показатели портфеля",
    "executive.portfolio.selectProject": "Выбор проекта",
    "executive.portfolio.projectAdded": "Проект добавлен в портфель",
    "executive.portfolio.projectRemoved": "Проект убран из портфеля",
    "executive.portfolio.backToList": "Назад к списку портфелей",

    "executive.portfolioStatus.active": "Активен",
    "executive.portfolioStatus.paused": "Приостановлен",
    "executive.portfolioStatus.completed": "Завершён",
    "executive.portfolioStatus.archived": "В архиве",
  },

  en: {
    "executive.portfolio.title": "Project portfolios",
    "executive.portfolio.subtitle": "Grouping of projects for executive roll-ups",
    "executive.portfolio.detailTitle": "Project portfolio",
    "executive.portfolio.name": "Portfolio name",
    "executive.portfolio.code": "Portfolio code",
    "executive.portfolio.description": "Description",
    "executive.portfolio.manager": "Portfolio manager",
    "executive.portfolio.noManager": "No manager assigned",
    "executive.portfolio.status": "Portfolio status",
    "executive.portfolio.sortOrder": "Display order",
    "executive.portfolio.projectCount": "Project count",
    "executive.portfolio.projects": "Projects in the portfolio",
    "executive.portfolio.addProject": "Add project",
    "executive.portfolio.addProjectHint": "A project can belong to several portfolios",
    "executive.portfolio.removeProject": "Remove project",
    "executive.portfolio.removeConfirm":
      "Remove the project from this portfolio? The project itself is kept.",
    "executive.portfolio.empty": "There are no portfolios",
    "executive.portfolio.emptyHint":
      "Create the first portfolio to group projects for the roll-up",
    "executive.portfolio.notFound": "Portfolio not found",
    "executive.portfolio.create": "New portfolio",
    "executive.portfolio.edit": "Edit portfolio",
    "executive.portfolio.delete": "Delete portfolio",
    "executive.portfolio.saved": "Portfolio saved",
    "executive.portfolio.deleted": "Portfolio deleted",
    "executive.portfolio.kpis": "Portfolio KPIs",
    "executive.portfolio.selectProject": "Select project",
    "executive.portfolio.projectAdded": "Project added to the portfolio",
    "executive.portfolio.projectRemoved": "Project removed from the portfolio",
    "executive.portfolio.backToList": "Back to the portfolio list",

    "executive.portfolioStatus.active": "Active",
    "executive.portfolioStatus.paused": "Paused",
    "executive.portfolioStatus.completed": "Completed",
    "executive.portfolioStatus.archived": "Archived",
  },
};
