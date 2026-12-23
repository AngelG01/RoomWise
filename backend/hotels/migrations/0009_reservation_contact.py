from django.core.validators import RegexValidator
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("hotels", "0008_booking_requests")]

    operations = [
        migrations.AddField(
            model_name="reservation", name="first_name",
            field=models.CharField(max_length=150, default=""), preserve_default=False,
        ),
        migrations.AddField(
            model_name="reservation", name="last_name",
            field=models.CharField(max_length=150, default=""), preserve_default=False,
        ),
        migrations.AddField(
            model_name="reservation", name="phone",
            field=models.CharField(
                max_length=32, default="",
                validators=[RegexValidator(r"\A\+?(?=[0-9 ().-]*[0-9])[0-9 ().-]+\Z", "Enter a phone number.")],
            ),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name="reservation", name="internal_notes",
            field=models.TextField(blank=True, max_length=2000),
        ),
        # A profile shared by multiple reservations becomes an independent copy on each.
        migrations.RunSQL("""
            UPDATE hotels_reservation AS r
            SET first_name = g.first_name, last_name = g.last_name,
                phone = g.phone, internal_notes = g.internal_notes
            FROM hotels_guest AS g
            WHERE r.guest_id = g.id AND r.hotel_id = g.hotel_id;
            ALTER TABLE hotels_reservation DROP CONSTRAINT reservation_guest_same_hotel;
        """),
        migrations.RemoveField(model_name="reservation", name="guest"),
        migrations.DeleteModel(name="Guest"),
    ]
