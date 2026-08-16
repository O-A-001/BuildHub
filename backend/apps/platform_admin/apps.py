from django.apps import AppConfig


class PlatformAdminConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.platform_admin"
    label = "platform_admin"
    verbose_name = "Platform super admin"

    def ready(self) -> None:
        """Васли ``celery.signals.task_failure`` → ``TaskFailure``.

        Ин ягона манбаи маълумоти ҷадвали «вазифаҳои ноком» аст. Import дар
        дохили метод меистад, зеро ``signals_celery`` моделро мехонад ва дар
        сатҳи модул реестри аппҳо ҳанӯз тайёр нест.

        Хато ба боло намебарояд: агар Celery насб набошад (муҳити танҳо-web),
        набудани реестри вазифаҳо набояд ба нашудани старти Django оварад.
        """
        try:
            from . import signals_celery

            signals_celery.connect()
        except ImportError:  # pragma: no cover — муҳити бе Celery
            pass
