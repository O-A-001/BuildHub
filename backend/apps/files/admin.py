from django.contrib import admin

from .models import FileObject


@admin.register(FileObject)
class FileObjectAdmin(admin.ModelAdmin):
    list_display = ["original_filename", "company", "category", "status", "size", "created_at"]
    list_filter = ["status", "category", "is_private"]
    search_fields = ["original_filename", "object_key"]
    raw_id_fields = ["company", "uploaded_by"]
    # ``purged_at`` READ-ONLY аст ва бо даст гузошта намешавад: он далели
    # «байтҳо воқеан аз анбор рафтанд» мебошад. Тағйири дастӣ ё файли зиндаро
    # барои retention ноаён мекард, ё файли нестшударо ҳамчун мавҷуд нишон медод.
    readonly_fields = [
        "id",
        "object_key",
        "checksum",
        "created_at",
        "updated_at",
        "completed_at",
        "purged_at",
    ]
