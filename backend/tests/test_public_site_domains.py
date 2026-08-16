"""Phase 17.4 — тасдиқи ВОҚЕИИ домени фармоишӣ тавассути DNS.

Ин маҷмӯа маҳз он занҷиреро мебандад, ки пеш шикаста буд: тугмаи «Тасдиқ»
токени ҳатмӣ талаб мекард, вале ҳеҷ ҷавоби API ин токенро намедод — яъне
домени фармоишӣ бе дастрасӣ ба база тасдиқшаванда набуд.

ҲЕҶ тест ба DNS-и ВОҚЕӢ намебарояд: ``dns_check.set_resolver`` seam-и
ягонаест, ки resolver-и қалбакиро мегузорад. Ин на танҳо суръат аст — тесте,
ки ба зонаи бегона такя мекунад, аз тағйири он зона меафтад ва ҳеҷ чизро
кафолат намедиҳад.
"""

from __future__ import annotations

import uuid

import pytest

from apps.audit.models import AuditEvent
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import create_default_scope
from apps.public_site import dns_check, services, tasks
from apps.public_site.models import CompanyDomain

pytestmark = pytest.mark.django_db

DOMAINS_URL = "/api/v1/public-site/domains/"


# --- Resolver-и қалбакӣ ---------------------------------------------------------
class FakeResolver:
    """Resolver-и назоратшаванда: ҷавобҳо аз рӯи ном пешакӣ гузошта мешаванд."""

    def __init__(self, txt=None, addresses=None, error=None):
        self._txt = txt or {}
        self._addresses = addresses or {}
        self._error = error
        self.txt_calls: list[str] = []

    def txt(self, name: str) -> list[str]:
        self.txt_calls.append(name)
        if self._error is not None:
            raise dns_check.DnsLookupError(self._error)
        return list(self._txt.get(name, []))

    def addresses(self, name: str) -> list[str]:
        return list(self._addresses.get(name, []))


@pytest.fixture(autouse=True)
def _no_real_dns():
    """Кафолати сахт: пас аз ҳар тест seam ба ҳолати аслӣ бармегардад.

    Бе ин fixture як тести фаромӯшшуда resolver-и қалбакиро дар тамоми
    процесс мемонд ва тестҳои дигар хомӯшона «сабз» мешуданд.
    """
    dns_check.set_resolver(FakeResolver())
    yield
    dns_check.set_resolver(None)


def _install(row: CompanyDomain, *, addresses=None) -> FakeResolver:
    """Resolver-е, ки сабти TXT-и ДУРУСТИ ҳамин сатрро дорад."""
    resolver = FakeResolver(
        txt={
            dns_check.expected_txt_name(row.domain): [
                dns_check.expected_txt_value(row.verification_token)
            ]
        },
        addresses=addresses or {},
    )
    dns_check.set_resolver(resolver)
    return resolver


def _custom_member(company, user, codes: list[str]):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(
        company=company,
        code=f"custom-{uuid.uuid4().hex[:8]}",
        name="Custom",
        is_system=False,
        is_custom=True,
        is_active=True,
    )
    for permission in Permission.objects.filter(code__in=codes):
        RolePermission.objects.create(role=role, permission=permission)
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")
    return membership


@pytest.fixture
def tenant(make_company, auth_client):
    company, owner, _ = make_company(name="Domain Co", slug="domain-co")
    return company, owner, auth_client(owner, company)


# =============================================================================
# A) Дастури DNS — камбудии асосӣ: корбар токенро гирифта наметавонист
# =============================================================================
class TestDnsInstructions:
    def test_create_returns_actionable_dns_instructions(self, tenant):
        _, _, client = tenant
        response = client.post(DOMAINS_URL, {"domain": "Shop.Example.COM"}, format="json")
        assert response.status_code == 201
        body = response.json()

        row = CompanyDomain.objects.get(pk=body["id"])
        hints = body["dns_instructions"]
        assert hints["txt_record_type"] == "TXT"
        assert hints["txt_record_name"] == "_buildhub-verify.shop.example.com"
        # Маҳз ин чизест, ки пеш вуҷуд надошт: корбар қимати сабтро мебинад.
        assert hints["txt_record_value"].endswith(row.verification_token)
        assert hints["txt_record_value"].startswith("buildhub-site-verification=")
        assert hints["target_record_name"] == "shop.example.com"
        assert hints["target_record_type"] == "CNAME"

    def test_apex_domain_is_flagged_for_a_record(self, tenant):
        _, _, client = tenant
        apex = client.post(DOMAINS_URL, {"domain": "example.com"}, format="json").json()
        sub = client.post(DOMAINS_URL, {"domain": "www2.example.com"}, format="json").json()
        # CNAME дар apex аз рӯи RFC иҷозат нест — UI бояд инро гуфта тавонад.
        assert apex["dns_instructions"]["apex_requires_a_record"] is True
        assert sub["dns_instructions"]["apex_requires_a_record"] is False

    def test_path_domain_has_no_dns_instructions(self, tenant):
        _, _, client = tenant
        body = client.post(
            DOMAINS_URL, {"domain": "p.example.com", "domain_type": "path"}, format="json"
        ).json()
        # Роҳи дохилӣ ҳеҷ зонаи DNS надорад; дастури DNS барои он дурӯғ мебуд.
        assert body["dns_instructions"] is None

    def test_token_stays_out_of_audit(self, tenant):
        company, _, client = tenant
        created = client.post(DOMAINS_URL, {"domain": "a.example.com"}, format="json").json()
        token = CompanyDomain.objects.get(pk=created["id"]).verification_token
        events = AuditEvent.objects.filter(company=company, action="public_site.domain_added")
        assert events.exists()
        assert all(token not in str(event.new_values or {}) for event in events)


# =============================================================================
# B) Занҷири тасдиқ — тугма бе бадан кор мекунад
# =============================================================================
class TestVerifyChain:
    def test_verify_without_body_succeeds_when_txt_present(self, tenant):
        company, _, client = tenant
        created = client.post(DOMAINS_URL, {"domain": "ok.example.com"}, format="json").json()
        row = CompanyDomain.objects.get(pk=created["id"])
        resolver = _install(row)

        # МАҲЗ ҳамин дархост пеш 400 (`token: required`) мегирифт.
        response = client.post(f"{DOMAINS_URL}{created['id']}/verify/", format="json")
        assert response.status_code == 200
        body = response.json()
        assert body["status"] == "verified"
        assert body["failure_reason"] == ""
        assert body["verified_at"] is not None
        assert resolver.txt_calls == ["_buildhub-verify.ok.example.com"]
        assert AuditEvent.objects.filter(
            company=company, action="public_site.domain_verified"
        ).exists()

    def test_verify_does_not_claim_active(self, tenant):
        """Тасдиқи DNS домейнро ФАЪОЛ намекунад — TLS/nginx ҳанӯз дастист."""
        _, _, client = tenant
        created = client.post(DOMAINS_URL, {"domain": "tls.example.com"}, format="json").json()
        _install(CompanyDomain.objects.get(pk=created["id"]))
        body = client.post(f"{DOMAINS_URL}{created['id']}/verify/", format="json").json()
        assert body["status"] != "active"
        # ..ва домейни ҳанӯз хизматнарасон ба tenant ҳал НАМЕШАВАД.
        from apps.public_site import resolution

        assert resolution._resolve_by_custom_domain("tls.example.com") is None

    @pytest.mark.parametrize(
        ("values", "expected"),
        [
            # Умуман ҳеҷ сабт нест.
            ([], dns_check.FailureReason.TXT_MISSING),
            # Сабт ҳаст, вале аз они мо нест — барои корбар ин ҳамон «нест» аст.
            (["v=spf1 -all"], dns_check.FailureReason.TXT_MISSING),
            # Сабти МО ҳаст, вале токен кӯҳна/дигар — сабаби комилан дигар.
            (["buildhub-site-verification=stale"], dns_check.FailureReason.TXT_MISMATCH),
        ],
    )
    def test_failure_reasons_are_specific(self, tenant, values, expected):
        """«Ноком» бе сабаб бефоида буд — корбар бояд фарқи сабтро бидонад."""
        _, _, client = tenant
        created = client.post(DOMAINS_URL, {"domain": "f.example.com"}, format="json").json()
        name = "_buildhub-verify.f.example.com"
        dns_check.set_resolver(FakeResolver(txt={name: values} if values else {}))

        response = client.post(f"{DOMAINS_URL}{created['id']}/verify/", format="json")
        # Нокомии санҷиш хатои ДАРХОСТ нест — дархост дуруст иҷро шуд.
        assert response.status_code == 200
        body = response.json()
        assert body["status"] == "failed"
        assert body["failure_reason"] == expected
        assert body["last_checked_at"] is not None
        assert body["check_attempts"] == 1

    @pytest.mark.parametrize(
        "reason",
        [
            dns_check.FailureReason.DOMAIN_NOT_FOUND,
            dns_check.FailureReason.DNS_TIMEOUT,
            dns_check.FailureReason.RESOLVER_UNAVAILABLE,
        ],
    )
    def test_resolver_errors_become_reported_state(self, tenant, reason):
        _, _, client = tenant
        created = client.post(DOMAINS_URL, {"domain": "e.example.com"}, format="json").json()
        dns_check.set_resolver(FakeResolver(error=reason))
        body = client.post(f"{DOMAINS_URL}{created['id']}/verify/", format="json").json()
        assert body["status"] == "failed"
        assert body["failure_reason"] == reason

    def test_retry_after_failure_succeeds_and_resets_attempts(self, tenant):
        _, _, client = tenant
        created = client.post(DOMAINS_URL, {"domain": "r.example.com"}, format="json").json()
        url = f"{DOMAINS_URL}{created['id']}/verify/"

        dns_check.set_resolver(FakeResolver())
        assert client.post(url, format="json").json()["check_attempts"] == 1
        assert client.post(url, format="json").json()["check_attempts"] == 2

        _install(CompanyDomain.objects.get(pk=created["id"]))
        body = client.post(url, format="json").json()
        assert body["status"] == "verified"
        assert body["check_attempts"] == 0

    def test_activation_is_a_separate_human_step(self, tenant):
        """`verified` → `active` танҳо бо PATCH-и ошкоро (эълони оператор)."""
        _, _, client = tenant
        created = client.post(DOMAINS_URL, {"domain": "go.example.com"}, format="json").json()
        _install(CompanyDomain.objects.get(pk=created["id"]))
        client.post(f"{DOMAINS_URL}{created['id']}/verify/", format="json")

        response = client.patch(
            f"{DOMAINS_URL}{created['id']}/", {"status": "active"}, format="json"
        )
        assert response.status_code == 200
        assert response.json()["status"] == "active"

    def test_activation_rejected_before_verification(self, tenant):
        _, _, client = tenant
        created = client.post(DOMAINS_URL, {"domain": "no.example.com"}, format="json").json()
        response = client.patch(
            f"{DOMAINS_URL}{created['id']}/", {"status": "active"}, format="json"
        )
        assert response.status_code == 409
        assert response.json()["error"]["details"]["reason"] == "invalid_domain_transition"

    def test_verify_is_idempotent_for_active_domain(self, tenant):
        _, _, client = tenant
        created = client.post(DOMAINS_URL, {"domain": "i.example.com"}, format="json").json()
        _install(CompanyDomain.objects.get(pk=created["id"]))
        client.post(f"{DOMAINS_URL}{created['id']}/verify/", format="json")
        client.patch(f"{DOMAINS_URL}{created['id']}/", {"status": "active"}, format="json")

        # Resolver-и шикаста набояд домейни зиндаро хомӯш кунад.
        dns_check.set_resolver(FakeResolver(error=dns_check.FailureReason.DNS_TIMEOUT))
        body = client.post(f"{DOMAINS_URL}{created['id']}/verify/", format="json").json()
        assert body["status"] == "active"

    def test_disabled_domain_cannot_be_verified(self, tenant):
        _, _, client = tenant
        created = client.post(DOMAINS_URL, {"domain": "d.example.com"}, format="json").json()
        _install(CompanyDomain.objects.get(pk=created["id"]))
        client.post(f"{DOMAINS_URL}{created['id']}/verify/", format="json")
        client.patch(f"{DOMAINS_URL}{created['id']}/", {"status": "disabled"}, format="json")
        response = client.post(f"{DOMAINS_URL}{created['id']}/verify/", format="json")
        assert response.status_code == 409
        assert response.json()["error"]["details"]["reason"] == "domain_disabled"


# =============================================================================
# C) Иҷозат ва изолятсияи tenant
# =============================================================================
class TestDomainAccess:
    def test_verify_requires_manage_domain(self, tenant, make_user, auth_client):
        company, _, client = tenant
        created = client.post(DOMAINS_URL, {"domain": "perm.example.com"}, format="json").json()
        editor = make_user()
        _custom_member(company, editor, ["public_site.view", "public_site.manage"])
        response = auth_client(editor, company).post(
            f"{DOMAINS_URL}{created['id']}/verify/", format="json"
        )
        assert response.status_code == 403

    @pytest.mark.isolation
    def test_cross_tenant_verify_is_404_and_runs_no_dns(self, tenant, make_company, auth_client):
        company_a, _, _ = tenant
        row = services.add_domain(company_a, domain="secret.example.com")
        resolver = FakeResolver()
        dns_check.set_resolver(resolver)

        company_b, owner_b, _ = make_company(name="B Co", slug="b-co-dom")
        client_b = auth_client(owner_b, company_b)
        assert client_b.post(f"{DOMAINS_URL}{row.pk}/verify/", format="json").status_code == 404
        assert client_b.get(f"{DOMAINS_URL}{row.pk}/").status_code == 404
        # 404 бояд ПЕШ аз ҳар кори шабакавӣ бошад, вагарна ширкати бегона
        # метавонист платформаро маҷбур кунад ба домени дилхоҳ пурсиш кунад.
        assert resolver.txt_calls == []
        row.refresh_from_db()
        assert row.status == CompanyDomain.Status.PENDING


# =============================================================================
# D) Ҳимояи SSRF дар санҷиши TLS
# =============================================================================
class TestTlsProbeGuards:
    @pytest.mark.parametrize(
        "addr",
        ["127.0.0.1", "10.0.0.5", "192.168.1.1", "172.16.0.1", "169.254.1.1", "::1", "0.0.0.0"],
    )
    def test_private_addresses_are_never_dialled(self, addr, monkeypatch):
        """Домени ба шабакаи дохилӣ равонашуда набояд пайваст гирад."""

        def explode(*args, **kwargs):  # pragma: no cover - набояд даъват шавад
            raise AssertionError("пайвасти TCP ба суроғаи ғайрипублик кушода шуд")

        monkeypatch.setattr(dns_check.socket, "create_connection", explode)
        assert dns_check.probe_tls("evil.example.com", [addr]) == dns_check.TlsStatus.UNREACHABLE

    def test_garbage_address_is_rejected(self, monkeypatch):
        monkeypatch.setattr(
            dns_check.socket,
            "create_connection",
            lambda *a, **k: (_ for _ in ()).throw(AssertionError("набояд")),
        )
        assert (
            dns_check.probe_tls("x.example.com", ["not-an-ip"]) == dns_check.TlsStatus.UNREACHABLE
        )

    def test_no_addresses_means_unreachable(self):
        assert dns_check.probe_tls("x.example.com", []) == dns_check.TlsStatus.UNREACHABLE

    def test_tls_is_not_probed_before_dns_proof(self, tenant, monkeypatch):
        """То исботи моликият ҳеҷ пайваст ба номи бегона кушода намешавад."""
        company, _, _ = tenant
        row = services.add_domain(company, domain="unproven.example.com")
        monkeypatch.setattr(
            dns_check,
            "probe_tls",
            lambda *a, **k: pytest.fail("TLS пеш аз тасдиқи DNS санҷида шуд"),
        )
        dns_check.set_resolver(FakeResolver())
        services.verify_domain(row)
        assert row.tls_status == dns_check.TlsStatus.UNKNOWN

    def test_tls_result_is_recorded_after_dns_proof(self, tenant, monkeypatch):
        company, _, _ = tenant
        row = services.add_domain(company, domain="served.example.com")
        _install(row, addresses={"served.example.com": ["93.184.216.34"]})
        monkeypatch.setattr(dns_check, "probe_tls", lambda *a, **k: dns_check.TlsStatus.OK)
        services.verify_domain(row)
        row.refresh_from_db()
        assert row.status == CompanyDomain.Status.VERIFIED
        assert row.tls_status == dns_check.TlsStatus.OK
        assert row.tls_checked_at is not None


# =============================================================================
# E) Такрорсанҷии даврӣ
# =============================================================================
class TestPeriodicRecheck:
    def test_pending_domain_is_promoted_without_user_action(self, tenant):
        """Сабти DNS дер паҳн мешавад — платформа худаш пайдо шуданашро мебинад."""
        company, _, _ = tenant
        row = services.add_domain(company, domain="late.example.com")
        _install(row)
        result = tasks.recheck_pending_domains()
        row.refresh_from_db()
        assert row.status == CompanyDomain.Status.VERIFIED
        assert result == {"checked": 1, "verified": 1, "failed": 0}

    def test_active_domain_is_never_demoted_by_a_blip(self, tenant):
        """Як нокомии гузарои DNS набояд сайти зиндаро хомӯш кунад."""
        company, _, _ = tenant
        row = services.add_domain(company, domain="live.example.com")
        _install(row)
        services.verify_domain(row)
        services.update_domain(row, {"status": CompanyDomain.Status.ACTIVE.value})

        dns_check.set_resolver(FakeResolver(error=dns_check.FailureReason.DNS_TIMEOUT))
        tasks.recheck_pending_domains()
        row.refresh_from_db()
        assert row.status == CompanyDomain.Status.ACTIVE
        # ..вале мушоҳида ростқавлона сабт мешавад.
        assert row.failure_reason == dns_check.FailureReason.DNS_TIMEOUT

    def test_abandoned_domain_stops_generating_queries(self, tenant):
        company, _, _ = tenant
        row = services.add_domain(company, domain="dead.example.com")
        CompanyDomain.objects.filter(pk=row.pk).update(
            status=CompanyDomain.Status.FAILED,
            check_attempts=dns_check.AUTO_RECHECK_MAX_ATTEMPTS,
        )
        resolver = FakeResolver()
        dns_check.set_resolver(resolver)
        assert tasks.recheck_pending_domains()["checked"] == 0
        assert resolver.txt_calls == []

    def test_path_domains_are_skipped(self, tenant):
        company, _, _ = tenant
        services.add_domain(company, domain="pp.example.com", domain_type="path")
        resolver = FakeResolver()
        dns_check.set_resolver(resolver)
        assert tasks.recheck_pending_domains()["checked"] == 0
        assert resolver.txt_calls == []

    def test_batch_is_bounded(self, tenant, monkeypatch):
        """Як run набояд ба шумораи номаҳдуди пурсиши DNS табдил ёбад."""
        company, _, _ = tenant
        monkeypatch.setattr(dns_check, "AUTO_RECHECK_BATCH", 2)
        for index in range(5):
            services.add_domain(company, domain=f"b{index}.example.com")
        resolver = FakeResolver()
        dns_check.set_resolver(resolver)
        tasks.recheck_pending_domains()
        assert len(resolver.txt_calls) == 2

    def test_one_broken_zone_does_not_stop_the_batch(self, tenant, monkeypatch):
        company, _, _ = tenant
        services.add_domain(company, domain="boom.example.com")
        good = services.add_domain(company, domain="fine.example.com")

        real_run = dns_check.run_check

        def flaky(row, **kwargs):
            if row.domain == "boom.example.com":
                raise RuntimeError("зонаи шикаста")
            return real_run(row, **kwargs)

        monkeypatch.setattr(dns_check, "run_check", flaky)
        _install(good)
        assert tasks.recheck_pending_domains()["checked"] == 1
        good.refresh_from_db()
        assert good.status == CompanyDomain.Status.VERIFIED


# =============================================================================
# F) Худи қабати санҷиш (бе HTTP)
# =============================================================================
class TestCheckLayer:
    def test_txt_chunks_are_joined(self, tenant):
        """TXT-и >255 байт ба порчаҳо тақсим мешавад; қимат пайвасти онҳост."""
        company, _, _ = tenant
        row = services.add_domain(company, domain="chunk.example.com")
        expected = dns_check.expected_txt_value(row.verification_token)
        # Resolver-и воқеӣ порчаҳоро пайваст мекунад — қалбакӣ ҳамон шакл медиҳад.
        dns_check.set_resolver(
            FakeResolver(txt={dns_check.expected_txt_name(row.domain): [expected]})
        )
        assert dns_check.run_check(row, with_tls=False).ok is True

    def test_quoted_txt_values_are_tolerated(self, tenant):
        """Баъзе зонаҳо қиматро бо нохунак бармегардонанд."""
        company, _, _ = tenant
        row = services.add_domain(company, domain="quoted.example.com")
        expected = dns_check.expected_txt_value(row.verification_token)
        dns_check.set_resolver(
            FakeResolver(txt={dns_check.expected_txt_name(row.domain): [f'"{expected}"']})
        )
        assert dns_check.run_check(row, with_tls=False).ok is True

    def test_other_companies_token_does_not_verify(self, tenant, make_company):
        """Сабти TXT-и ширкати дигар набояд домейни моро тасдиқ кунад."""
        company_a, _, _ = tenant
        company_b, _, _ = make_company(name="C Co", slug="c-co-dom")
        mine = services.add_domain(company_a, domain="mix.example.com")
        theirs = services.add_domain(company_b, domain="their.example.com")
        dns_check.set_resolver(
            FakeResolver(
                txt={
                    dns_check.expected_txt_name(mine.domain): [
                        dns_check.expected_txt_value(theirs.verification_token)
                    ]
                }
            )
        )
        outcome = dns_check.run_check(mine, with_tls=False)
        assert outcome.ok is False
        assert outcome.reason == dns_check.FailureReason.TXT_MISMATCH

    def test_path_type_is_not_applicable(self, tenant):
        company, _, _ = tenant
        row = services.add_domain(company, domain="np.example.com", domain_type="path")
        outcome = dns_check.run_check(row)
        assert outcome.ok is False
        assert outcome.reason == dns_check.FailureReason.NOT_APPLICABLE
