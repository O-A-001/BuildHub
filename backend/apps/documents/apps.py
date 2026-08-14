from django.apps import AppConfig


class DocumentsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.documents"
    verbose_name = "Document control (federation)"

    def ready(self) -> None:
        """Реестрро ҳангоми оғоз ВОҚЕАН import мекунад (fail fast) ва сигналро
        ба ҳамаи моделҳои он васл мекунад.

        Бе сатри якум ``registry.py`` танҳо он вақт import мешуд, ки касе ба
        endpoint муроҷиат кунад — яъне инвариантҳои он (модели ношинос,
        иҷозати ношинос, майдони ношинос) дар вақти deploy хомӯш мемонданд ва
        танҳо дар дархости аввалини корбари зинда 500 медоданд. Ҳамон қарори
        ``apps/common/apps.py``, ки ``throttling``-ро дар ``ready()`` import
        мекунад, то ``check_throttle_scopes`` сабт шавад.

        Васли сигнал маҳз ин ҷо аст, зеро ``ready()`` ЯГОНА лаҳзаест, ки ҳамаи
        аппҳо аллакай бор шудаанд — ``registry`` 25 модели домениро import
        мекунад ва ҳар import-и барвақттар ба ҳалқаи вобастагӣ мезад. Даъвати
        такрории ``ready()`` (муҳити тест) хатарнок нест: ``connect()``
        ``dispatch_uid``-и устувор истифода мебарад.
        """
        from . import registry, signals  # noqa: F401

        signals.connect()
