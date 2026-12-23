from django.db import migrations


def add_missing_types(apps, schema_editor):
    Hotel = apps.get_model("hotels", "Hotel")
    RoomType = apps.get_model("hotels", "RoomType")
    db = schema_editor.connection.alias
    names = (
        "Single Room", "Double Room", "Twin Room", "Triple Room",
        "Family Room", "Studio", "Apartment", "Suite",
    )
    for hotel_id in Hotel.objects.using(db).values_list("pk", flat=True).iterator():
        # The per-hotel index also matches case and surrounding space variants.
        RoomType.objects.using(db).bulk_create(
            [RoomType(hotel_id=hotel_id, name=name, default_nightly_rate=0) for name in names],
            ignore_conflicts=True,
        )


class Migration(migrations.Migration):
    dependencies = [("hotels", "0002_roomtype")]
    # Owners can edit these rows, so reversing must leave their data intact.
    operations = [migrations.RunPython(add_missing_types, migrations.RunPython.noop)]
