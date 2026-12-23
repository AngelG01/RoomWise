"""Provision only the default RoomWise development database on localhost."""

import getpass
import os
import secrets
from pathlib import Path

import psycopg
from dotenv import dotenv_values, set_key
from psycopg import sql

ENV_FILE = Path(__file__).resolve().with_name(".env")
NAME = "roomwise_dev"
LOCAL = {"host": "127.0.0.1", "port": 5432}


def main():
    settings = dotenv_values(ENV_FILE)
    if any(settings.get(key) != value for key, value in {
        "DB_NAME": NAME, "DB_USER": NAME, "DB_HOST": LOCAL["host"], "DB_PORT": "5432"
    }.items()):
        raise SystemExit("Expected the default local database settings in backend/.env.")

    with psycopg.connect(
        **LOCAL, dbname="postgres", user="postgres", autocommit=True,
        password=getpass.getpass("Local PostgreSQL password for postgres: "),
    ) as admin:
        role = admin.execute(
            "SELECT 1 FROM pg_roles WHERE rolname = %s", (NAME,)
        ).fetchone()
        database = admin.execute(
            "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = %s",
            (NAME,),
        ).fetchone()
        password = settings.get("DB_PASSWORD")
        if database and database[0] != NAME:
            raise SystemExit("Database already exists with another owner. Stopped.")
        if role and not password:
            raise SystemExit("Role already exists. No password changed. Check backend/.env.")
        if not role:
            if not password:
                password = secrets.token_urlsafe(36)
                set_key(str(ENV_FILE), "DB_PASSWORD", password)
            admin.execute(sql.SQL("CREATE ROLE {} LOGIN PASSWORD {}").format(
                sql.Identifier(NAME), sql.Literal(password)
            ))
        with psycopg.connect(**LOCAL, dbname="postgres", user=NAME, password=password):
            pass
        if not database:
            admin.execute(sql.SQL("CREATE DATABASE {} OWNER {}").format(
                sql.Identifier(NAME), sql.Identifier(NAME)
            ))

    import django
    from django.db import connection

    os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings"
    django.setup()
    with connection.cursor() as cursor:
        cursor.execute("SELECT current_database(), current_user")
        identity = cursor.fetchone()
        if identity != (NAME, NAME):
            raise SystemExit("Unexpected database or role. Check environment overrides.")
        print("Django connected:", identity)


if __name__ == "__main__":
    try:
        main()
    except psycopg.Error as error:
        raise SystemExit(error.diag.message_primary or str(error)) from None
