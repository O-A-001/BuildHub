from django.apps import AppConfig


class CommonConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.common"
    label = "common"

    def ready(self) -> None:
        """Санҷишҳои сатҳи оғози ``apps.common``-ро сабт мекунад.

        ``check_throttle_scopes`` тавассути декоратори ``@register`` ҳангоми
        IMPORT-и модул сабт мешавад. Бе ин сатр модул то нахустин дархосте, ки
        throttle истифода мебарад, умуман import намешуд — яъне санҷиш дар
        ``manage.py check`` ва дар CI ҲЕҶ ГОҲ иҷро намешуд ва коди мурда буд.
        Маҳз ҳамин сабаб `public_inquiry`, `crm_contact_write` ва
        `crm_contact_merge` метавонистанд моҳҳо бе ҳадди суръат бимонанд.
        """
        # Ҳамон сабаб: санҷиш тавассути `@register` ҳангоми IMPORT сабт
        # мешавад, ва бе ин сатр модул умуман import намешуд.
        from apps.common import (
            checks_public_site,  # noqa: F401 — сабти system check
            throttling,  # noqa: F401 — сабти system check
        )

        # Phase 18.5 — пайгирии хатоҳо.
        #
        # 【ЧАРО ДАР `ready()`, НА ДАР `config/settings`】Ҷои КАНОНИИ Sentry
        # `settings` аст (он ҷо ҳатто хатои импорти оғозро мегирад), вале он
        # файл дар ин мавҷ соҳиби агенти дигар дорад. `ready()` ҳам дар web,
        # ҳам дар worker, ҳам дар `manage.py` иҷро мешавад — яъне ҳеҷ ҷараён
        # бе пайгирӣ намемонад. Даъват идемпотент аст (`is_initialized`),
        # бинобар ин интегратор метавонад онро бе хатари ду оғозкунӣ ба
        # `settings` кӯчонад.
        #
        # Бе `SENTRY_DSN` ин сатр ҳеҷ кор намекунад ва `False` бармегардонад.
        from apps.common.observability import init_sentry

        init_sentry()
