from rest_framework import serializers

from .models import Hotel, HousekeepingStatus, Room, RoomType, StayStatus


class AvailabilityQuerySerializer(serializers.Serializer):
    editing = serializers.IntegerField(min_value=1, max_value=2**63 - 1, required=False)
    arrival = serializers.DateField()
    departure = serializers.DateField()
    room_id = serializers.ListField(
        child=serializers.IntegerField(min_value=1, max_value=2**63 - 1), required=False, allow_empty=False,
    )
    headcount = serializers.IntegerField(min_value=1, max_value=2**31 - 1, required=False)

    def validate(self, attrs):
        if attrs["departure"] <= attrs["arrival"]:
            raise serializers.ValidationError(
                {"departure": "Departure must follow arrival."}, code="invalid_dates"
            )
        if ("room_id" in attrs) != ("headcount" in attrs):
            raise serializers.ValidationError("Provide room IDs and headcount together.")
        return attrs


class AvailableRoomSerializer(serializers.ModelSerializer):
    class Meta:
        model = Room
        fields = ("id", "number", "room_type_id", "max_occupancy", "housekeeping_status")


class HotelSerializer(serializers.ModelSerializer):
    class Meta:
        model = Hotel
        fields = ("id", "name", "city", "time_zone", "currency")
        read_only_fields = ("id",)


class HotelSettingsSerializer(HotelSerializer):
    class Meta(HotelSerializer.Meta):
        read_only_fields = ("id", "time_zone", "currency")

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save(update_fields=validated_data.keys())
        instance.refresh_from_db()
        return instance


class RoomTypeSerializer(serializers.ModelSerializer):
    default_nightly_rate = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0)

    class Meta:
        model = RoomType
        fields = ("id", "name", "default_nightly_rate")
        read_only_fields = ("id",)


class RoomSerializer(serializers.ModelSerializer):
    room_type_id = serializers.PrimaryKeyRelatedField(
        source="room_type", queryset=RoomType.objects.none(),
        pk_field=serializers.IntegerField(min_value=1, max_value=2**63 - 1),
    )
    max_occupancy = serializers.IntegerField(min_value=1, max_value=2**31 - 1)
    nightly_rate_override = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=0, required=False, allow_null=True,
    )
    nightly_rate = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)

    class Meta:
        model = Room
        fields = (
            "id", "number", "room_type_id", "max_occupancy", "nightly_rate_override",
            "nightly_rate", "housekeeping_status",
        )
        read_only_fields = ("id",)

    def get_fields(self):
        fields = super().get_fields()
        hotel = self.context["view"].hotel
        fields["room_type_id"].queryset = hotel.room_types.select_for_update()
        return fields

    def validate_housekeeping_status(self, value):
        if self.instance and value == HousekeepingStatus.OUT_OF_SERVICE and (
            self.instance.assignments.filter(status=StayStatus.CHECKED_IN).exists()
        ):
            raise serializers.ValidationError("Check out the current guest first.", code="occupied")
        return value

    def validate_number(self, value):
        if any(ord(char) < 32 or 127 <= ord(char) <= 159 for char in value):
            raise serializers.ValidationError("Use a single line of text.", code="invalid")
        return value


class RoomListSerializer(RoomSerializer):
    occupied = serializers.BooleanField(read_only=True)
    room_type_name = serializers.CharField(source="room_type.name", read_only=True)

    class Meta(RoomSerializer.Meta):
        fields = (*RoomSerializer.Meta.fields, "room_type_name", "occupied")
