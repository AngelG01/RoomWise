# RoomWise

RoomWise is a hotel management project for owners of small and medium-sized hotels. The planned first release supports multiple properties, reservations, housekeeping and payment tracking in Bulgarian and English.

## Project layout

- **backend/** — Django and Django REST Framework with local PostgreSQL.
- **frontend/** — React, TypeScript and Vite with Tailwind CSS. Theme colors live in frontend/src/index.css.

## Frontend quick start

[Open RoomWise](http://127.0.0.1:5173/) with both servers running. Signed-out visitors go to login. Owners without hotels enter setup. Other owners land on the dashboard. Use **Rooms** for room types and creation, the header to change hotels or languages, and the profile menu to sign out. The development server check is at [/design/health/](http://127.0.0.1:5173/design/health/).

[Register an owner](http://127.0.0.1:5173/register/) with Django running. Successful registration creates a persistent local account, signs you in automatically and opens /account/. Refresh to check session persistence. Existing owners can [sign in](http://127.0.0.1:5173/login/). Select **Sign out**, then revisit /account/ to verify it redirects to /login/. The [registration preview](http://127.0.0.1:5173/design/register/) and [login preview](http://127.0.0.1:5173/design/login/) simulate submissions.

[Compare desktop, tablet and phone layouts](http://127.0.0.1:5173/design/layout/) in development. The three previews use real viewport widths inside scaled frames. Reload after switching language to update all three and refresh measurements.

[Preview the sidebar](http://127.0.0.1:5173/design/sidebar/) in development. Choose a destination, switch languages and try Back and Forward. Narrow the window below 1024 px at default browser settings to open the menu from the top left. The destination pages are placeholders.

On the [connection screen](http://127.0.0.1:5173/), use the globe selector to choose Български. The status text should change immediately and stay in Bulgarian after refreshing. Select English to switch back. English is the default. The selection stays in this browser when local storage is available.

The [development design preview](http://127.0.0.1:5173/design/) displays theme colors, English and Bulgarian Inter samples, spacing, corners and shadows. It is excluded from production.

From the project root on a fresh checkout, use Node.js 24 and PowerShell.

~~~powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1
~~~

Open [RoomWise](http://127.0.0.1:5173/) with Django running in another terminal. Vite forwards /api/ requests to 127.0.0.1:8000. The screen checks Django once on load. If the check fails or takes over five seconds, start Django and select **Try again**. This checks API availability only. Run `npm.cmd run build` from the frontend folder to type-check and build the production bundle.

Run `npm.cmd test` from the frontend folder for the component tests. Vitest and React Testing Library use jsdom and simulated network responses, so Django and Vite can be stopped.

### First hotel

After registration or login, [your account](http://127.0.0.1:5173/account/) shows setup if you have no hotels. Enter a hotel name and select **Create hotel** to save it in PostgreSQL. Refresh or sign out and back in to verify the hotel appears. Only saved details persist. The [hotel setup preview](http://127.0.0.1:5173/design/hotel-setup/) never saves a hotel.

Open the hotel selector and choose **Add another hotel**. Cancel returns to the current hotel. Saving selects the new hotel in this tab. Open the account page in two tabs and select a different hotel in each. Refresh both tabs to verify each keeps its selection. Use Back to return to the previous selection. The [navigation preview](http://127.0.0.1:5173/design/sidebar/) uses sample hotels.

### Room types

Select **Room types** on the account page to manage the selected hotel's saved names and nightly prices. Create a test type, edit the rate, refresh and check another hotel before returning to remove the test type. The [design preview](http://127.0.0.1:5173/design/room-types/) uses temporary examples.

## Backend quick start

The [Forgot Password preview](http://127.0.0.1:5173/design/forgot-password/) simulates confirmation without contacting the API.

To test the [live recovery form](http://127.0.0.1:5173/forgot-password/), enter a registered test email. Open the newest message in the Git-ignored `backend/.mail/` folder and copy the full reset URL including the fragment after `#`. Choose a new password and sign in. Links expire after one hour or after a successful reset. Keep reset links private. No messages are delivered externally. The default frontend origin is http://127.0.0.1:5173. Configure real mail delivery, an HTTPS origin and shared rate limiting before production.

On a fresh checkout, use Python 3.14 and PowerShell from the project root.

~~~powershell
python -m venv backend/.venv
backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
~~~

Complete local configuration below before starting the server.

~~~powershell
backend\.venv\Scripts\python.exe backend/manage.py check
backend\.venv\Scripts\python.exe backend/manage.py runserver 127.0.0.1:8000
~~~

For a fresh database, run `backend\.venv\Scripts\python.exe backend/manage.py migrate` before starting the server. Stop it with Ctrl+C. Use `backend\.venv\Scripts\python.exe backend/manage.py showmigrations accounts` to verify the user table migration.

Open [the API health endpoint](http://127.0.0.1:8000/api/v1/health/) to see `{"status":"ok"}`. This public check verifies that Django handles requests without querying PostgreSQL. The root URL has no page. Run `backend\.venv\Scripts\python.exe backend/manage.py test config.tests` to check the response and rejection of POST requests.

## Local configuration

From the project root in PowerShell, create missing local copies without replacing existing settings.

~~~powershell
if (-not (Test-Path -LiteralPath backend/.env)) {
    Copy-Item -LiteralPath backend/.env.example -Destination backend/.env
}
if (-not (Test-Path -LiteralPath frontend/.env)) {
    Copy-Item -LiteralPath frontend/.env.example -Destination frontend/.env
}
~~~

- In `backend/.env`, set `DJANGO_SECRET_KEY` to a unique random value. Generate it locally with `python -c "import secrets; print(secrets.token_urlsafe(64))"`. Keep it private.
- Debugging defaults to off. Set `DJANGO_DEBUG=True` only for local debugging. Hosts are comma-separated.
- Before starting Django, run `backend\.venv\Scripts\python.exe backend\setup_local_db.py` from the project root. Enter the local PostgreSQL administrator password at the hidden terminal prompt. The helper targets 127.0.0.1 port 5432. It creates the roomwise_dev login and database if absent, generates a missing app password for a new role in backend/.env and checks the connection through Django. It never saves the administrator password or runs migrations.
- In `frontend/.env`, keep `VITE_API_BASE_URL=/api/v1/` for the planned development proxy. Browser configuration is public. Never put passwords or keys there.

Run `git check-ignore -v backend/.env frontend/.env` to verify both local paths are ignored. Only the example files belong in Git. Django reads backend/.env at startup. Existing environment variables take precedence.

## Project documents

Start with [progress](PROGRESS.md) and the [roadmap](ROADMAP.md). See the [dashboard mockup](dashboard-v1.png) for the approved desktop design.

- [Architecture](ARCHITECTURE.md), [database](DATABASE.md) and [REST API](API.md)
- [Reservations](RESERVATION_RULES.md), [pricing](PRICING.md) and [financial metrics](FINANCIALS.md)

Keep local credentials out of Git. Only use placeholders in .env.example files.
