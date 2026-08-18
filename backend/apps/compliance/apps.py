from django.apps import AppConfig


class ComplianceConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.compliance"
    verbose_name = "Compliance (data export & account deletion)"

    def ready(self) -> None:
        """Реестрҳоро ҳангоми оғоз ВОҚЕАН import мекунад (fail fast).

        Ҳамон қарори ``apps/documents/apps.py``: бе ин сатр реестри содирот ва
        реестри анонимизатсия танҳо ҳангоми дархости аввалини корбари зинда
        import мешуданд, яъне инварианти «модели ношинос / майдони ношинос»
        дар вақти deploy хомӯш мемонд ва баъдтар 500 медод. Ҳарду реестр
        моделҳои даҳҳо аппи доменро мехонанд, бинобар ин ``ready()`` ягона
        лаҳзаи бехатари import аст — ҳамаи аппҳо аллакай бор шудаанд.
        """
        from . import registry_anonymize, registry_export

        registry_export.validate()
        registry_anonymize.validate()
