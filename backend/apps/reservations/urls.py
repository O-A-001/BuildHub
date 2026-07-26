"""URL-ҳои банди объект.

Router бо префикси ХОЛӢ сабт мешавад, зеро худи модул таҳти
``api/v1/reservations/`` васл мешавад — вагарна роҳ ``/reservations/reservations/``
мешуд.

``SimpleRouter`` истифода мешавад, на ``DefaultRouter``: ``DefaultRouter``
«api root»-и худро маҳз дар ``^$`` сабт мекунад ва он ҳангоми префикси холӣ
роҳи ``list``/``create``-ро пахш мекунад — яъне ``GET/POST /reservations/``
умуман кор намекард.
"""

from rest_framework.routers import SimpleRouter

from .views import ReservationViewSet

router = SimpleRouter()
router.register("", ReservationViewSet, basename="reservation")

urlpatterns = [*router.urls]
