"""Сериализаторҳои онбординг (Phase 11.3) — қарордоди ҷавоб.

Ҷавоб ҳам ``status``-и САБТШУДА ва ҳам ``satisfied``-и ЗИНДА дорад. Ду майдон
қасдан ҷудоянд: якум қарори корбар аст («ман ин қадамро бастам»), дуюм ҳолати
воқеии домен. Танҳо бо ду майдон UI метавонад ҳолати «тасдиқ шуда буд, вале
акнун вайрон» (масалан лоиҳа нест карда шуд)-ро дуруст нишон диҳад.
"""

from __future__ import annotations

from rest_framework import serializers


class OnboardingStepSerializer(serializers.Serializer):
    code = serializers.CharField()
    title_key = serializers.CharField()
    description_key = serializers.CharField()
    order = serializers.IntegerField()
    # ``required`` номи қарордоди МИЗОҶ аст («оё ин қадам ҳатмист») ва бо
    # атрибути худи ``serializers.Field.required`` ҳамном мебарояд. Ном иваз
    # намешавад — вагарна қарордоди оммавӣ мешикаст; ба ҷои он ин ҷо як
    # ignore-и МАҲДУД гузошта мешавад.
    required = serializers.BooleanField()  # type: ignore[assignment]
    status = serializers.ChoiceField(choices=["pending", "completed", "skipped"])
    satisfied = serializers.BooleanField()


class OnboardingStateSerializer(serializers.Serializer):
    status = serializers.CharField()
    current_step = serializers.CharField()
    completed_count = serializers.IntegerField()
    total = serializers.IntegerField()
    progress_percent = serializers.IntegerField()
    started_at = serializers.DateTimeField(allow_null=True)
    completed_at = serializers.DateTimeField(allow_null=True)
    steps = OnboardingStepSerializer(many=True)
