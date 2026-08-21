"""Ҷустуҷӯи маркази ҳуҷҷат бояд ба калимаи НОПУРРА ҷавоб диҳад.

【МАСЪАЛАИ ВОҚЕӢ】``SEARCH_CONFIG`` = ``"simple"`` — ҳеҷ стемминг. Дар тоҷикӣ
пасванд ҳатмист (``-и``, ``-ро``, ``-ҳо``), бинобар ин корбар қариб ҳеҷ гоҳ ба
лексемаи дақиқ намезанад. Дар стеки production-монанд чунин чен шуд::

    ?q=Шартномаи  -> count 2
    ?q=шартнома   -> count 0     ← ҲАМОН ҳуҷҷатҳо
    ?q=Семент     -> count 1
    ?q=семен      -> count 0

Яъне ҷустуҷӯ танҳо ҳангоми АЙНАН навиштани шакли пурра кор мекард.

⚠️ Ин тестҳо танҳо дар PostgreSQL маъно доранд: дар SQLite шохаи
``icontains`` кор мекунад ва он аллакай ЗЕРСАТРӢ аст — яъне он ҷо камбудӣ
ҳеҷ гоҳ намоён намешуд. Маҳз ҳамин фарқ сабаби он буд, ки камбудӣ то аудити
зинда пинҳон монд.
"""

from __future__ import annotations

import pytest

from apps.documents import services_index

pytestmark = [
    pytest.mark.django_db,
    pytest.mark.skipif(
        not services_index.supports_full_text_search(),
        reason="Ҷустуҷӯи пешвандӣ танҳо дар PostgreSQL маъно дорад (SQLite icontains аст).",
    ),
]


def _entry(company, owner, title: str):
    """Сатри индекс бо `object_id`-и ЯГОНА.

    `uq_document_index_company_kind_object` такрорро манъ мекунад — ҳар сатр
    ба объекти воқеии домен ишора мекунад.
    """
    import uuid

    from apps.documents.models_index import DocumentIndexEntry

    entry = DocumentIndexEntry.objects.create(
        company=company,
        kind="construction_document",
        object_id=str(uuid.uuid4()),
        title=title,
        number="",
        filename="",
        owner_label="",
    )
    services_index._apply_search_vector([entry.pk])
    return entry


def _titles(company, term: str) -> set[str]:
    from apps.documents.models_index import DocumentIndexEntry

    queryset = DocumentIndexEntry.objects.filter(company=company)
    return set(services_index.search_index(queryset, term).values_list("title", flat=True))


def test_a_word_without_its_suffix_still_finds_the_document(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    _entry(company, owner, "Шартномаи таъминоти семент")

    assert _titles(company, "Шартномаи") == {"Шартномаи таъминоти семент"}
    # Маҳз ин ҷо камбудӣ буд: корбар решаро менависад, на шакли пурра.
    assert _titles(company, "шартнома") == {"Шартномаи таъминоти семент"}
    assert _titles(company, "семен") == {"Шартномаи таъминоти семент"}


def test_two_words_narrow_the_result_instead_of_widening_it(make_company):
    """Токенҳо бо `&` ҳамроҳ мешаванд — ҳарду бояд мувофиқат кунанд."""
    company, owner, _ = make_company("Acme", slug="acme")
    _entry(company, owner, "Шартномаи таъминоти семент")
    _entry(company, owner, "Шартномаи корӣ")

    assert len(_titles(company, "шартнома")) == 2
    assert _titles(company, "шартнома семен") == {"Шартномаи таъминоти семент"}


def test_a_word_that_matches_nothing_still_returns_nothing(make_company):
    """КОНТРОЛИ МАНФӢ: пешванд набояд ҳама чизро баргардонад."""
    company, owner, _ = make_company("Acme", slug="acme")
    _entry(company, owner, "Шартномаи таъминоти семент")

    assert _titles(company, "хишт") == set()
    assert _titles(company, "шартномаҳои") == set()


def test_tsquery_operators_from_the_user_are_not_executed(make_company):
    """Матни корбар синтаксиси `tsquery` НЕСТ — вагарна ин инъексия мебуд."""
    company, owner, _ = make_company("Acme", slug="acme")
    _entry(company, owner, "Шартномаи таъминоти семент")

    # `!` дар `tsquery` инкор аст. Агар матн хом мерафт, ин ҳама чизро
    # бармегардонд ё хатои синтаксис медод.
    assert _titles(company, "!шартнома") == {"Шартномаи таъминоти семент"}
    assert _titles(company, "шартнома & | ( )") == {"Шартномаи таъминоти семент"}
    assert _titles(company, "'\"") == set()
