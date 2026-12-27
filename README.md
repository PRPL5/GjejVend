# GjejVend

Parking marketplace for Pristina: owners list lots (location, price, hours, live availability); drivers find, compare and pre-book spots.

- **Backend:** ASP.NET Core 8 Web API, layered architecture (`backend/`)
- **Frontend:** React + TypeScript + Vite (`frontend/`)
- **Contract:** OpenAPI spec exposed by the API at `/swagger/v1/swagger.json`

## Architecture

Classic layered architecture. Each layer calls only the layer below it:

```
Api (controllers, workers)  ->  Application (services, DTOs, validation)  ->  Infrastructure (repositories, EF Core, gateways)  ->  Domain (entities, enums, rules)
```

Projects: `GjejVend.Api`, `GjejVend.Application`, `GjejVend.Infrastructure`, `GjejVend.Domain` in `backend/src`, with tests in `backend/tests`. Every module owns a folder in each layer. Modules talk to each other only through interfaces in `Application` (for example M2 asks M1 through `IAvailabilityService` and `IPricingQuery`, M1 offers `IListingModeration` so M3 can publish or suspend a lot).

## Team and responsibilities

| Member         | Module                         | Backend packages                                                                                                                                                                                                                               | Main classes                                                                                                                                                                                                                                                                                                                                                                | Frontend                                                                                                                                                 | Pattern                                                                              |
| -------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Valzon Morina  | **M1 Listings & Availability** | `Api/Controllers/Listings`, `Application/Listings`, `Infrastructure/Listings`, `Domain/Listings`, `Domain/Pricing`                                                                                                                             | `ProviderService`, `ListingService`, `ParkingLocationFactory`, `ScheduleService`, `RateService`, `PricingQuery` (`IPricingQuery`), `AvailabilityService` (`IAvailabilityService`), `OccupancyService`, `SearchService`, `SpaceService`, `FeatureService`, `PhotoService`, `ListingReviewService`, `ListingModeration` (`IListingModeration`), `*Repository`                 | `features/listing`, `features/search/MapFilters.tsx`                                                                                                     | Facade (`IAvailabilityService`, `IPricingQuery`), Factory (`ParkingLocationFactory`) |
| Erin Abduli    | **M2 Bookings**                | `Api/Controllers/Bookings`, `Api/Workers`, `Application/Bookings`, `Infrastructure/Bookings`, `Domain/Bookings`, `Domain/Reviews`, `Domain/Engagement`                                                                                         | `BookingService`, `BookingDeskService`, `BookingLifecycleService`, `ReviewService`, `FavoriteService`, `NotificationService`, `BookingEventPublisher` + observers in `Application/Bookings/Events`, `BookingLifecycleWorker`, `BookingRepository`                                                                                                                           | `features/booking` (checkout, bookings, ticket, arrivals, favorites, notifications, reviews), `features/discover`, `features/search`, `app/m2Routes.tsx` | Observer (`IBookingEventObserver`)                                                   |
| Jakub Demaliaj | **M3 Payments & Earnings**     | `PaymentsController`, `PayoutsController`, `OwnerEarningsController`, `FeesController`, `AdminController` in `Api/Controllers`, `Application/Payments`, `Application/Admin`, `Infrastructure/Payments`, `Domain/Payments`, `Domain/Moderation` | `PaymentService`, `PaymentWebhookService`, `RefundService`, `IRefundPolicy` (`FullRefundPolicy`, `NoRefundPolicy`, `TimeBasedRefundPolicy`), `CommissionService`, `EarningsService`, `InvoiceService`, `PayoutService`, `VerificationService`, `ReportService`, `AuditLogService`, `AdminSettingsService`, `IPaymentGateway` (`StripePaymentGateway`, `FakePaymentGateway`) | `features/admin`, `features/owner`, `features/moderation`, payment and invoice pages in `features/booking`, `app/m3Routes.tsx`                           | Strategy (`IRefundPolicy`)                                                           |

Shared work:

| Area                                    | Where                                                              | Done by             |
| --------------------------------------- | ------------------------------------------------------------------ | ------------------- |
| Database schema, migrations, auth model | `Infrastructure/Persistence`, `Domain`                             | Erin                |
| Common errors, access checks            | `Application/Common`, `Api/Middleware`                             | Jakub               |
| Roles in `GET /me`                      | `Application/Identity`, `Infrastructure/Identity`                  | Valzon              |
| Frontend shell, UI kit, i18n            | `frontend/src/app`, `frontend/src/components`, `frontend/src/i18n` | Erin, Jakub, Valzon |
| CI (GitHub Actions)                     | `.github/workflows/ci.yml`                                         | Valzon              |
| Docker compose, local test setup        | `docker-compose.yml`, `dev/test-env`                               | Jakub               |
| Demo data                               | `dev/test-env/seed-demo.mjs`                                       | Valzon              |

Design documents (SAD, DDD) are written in Albanian for the course "Dizajni i Sistemit të Softuerit".

## Run with Docker

```bash
docker compose up --build
```

Web: http://localhost:5173, API: http://localhost:5185/swagger, database: `localhost:5433` (user `postgres`, password `gjejvend_dev`). The local database is migrated automatically and starts empty. Sign-in needs a Supabase project: copy `.env.example` to `.env` and fill it in.

## Quick start without Docker

```bash
cd backend && cp .env.example .env   # fill in the Supabase password
dotnet run --project src/GjejVend.Api
cd frontend && cp .env.example .env && npm install && npm run dev
```

## Database (Supabase)

The API uses the existing Supabase Postgres project through EF Core (`GjejVendDbContext` in `GjejVend.Infrastructure`).

- **Config:** the API reads `ConnectionStrings__Default`. Locally it is loaded from `backend/.env` (gitignored) at startup; real environment variables take precedence, so set it as an env var/secret in deployed environments. See `backend/.env.example`.
- **Host:** use the Supavisor **session pooler** (`aws-1-eu-west-1.pooler.supabase.com:5432`, user `postgres.<project-ref>`). The direct host `db.<project-ref>.supabase.co` is IPv6-only. Session mode suits this long-running API; Npgsql pools on the client side, capped by `Maximum Pool Size`.
- **Check:** `GET /health` returns `Healthy` when the database is reachable and `503 Unhealthy` otherwise.
- **Credentials stay server-side:** the frontend never receives database credentials or the service role key. Identity uses Supabase Auth (phone, Google, Apple). The API validates the Supabase access token (`Authorization: Bearer ...`) against the project's public signing keys, discovered from `Supabase__Url` (audience `authenticated`), and enforces all authorization. `GET /me` returns the caller's user id.
- **Schema:** 26 tables in `public`, one EF Core migration per module (`Foundation`, `Identity`, `Listings`, `Pricing`, `Bookings`, `Payments`, `Reviews`, `Engagement`, `Moderation`, `Search`, `Storage`), plus `Hardening`, in `GjejVend.Infrastructure/Persistence/Migrations`. Never edit an applied migration; add a new one. Raw SQL inside them adds PostGIS, exclusion constraints, triggers, functions, RLS and Storage buckets. The EF history table lives in `private.__EFMigrationsHistory`.
- **Migrations:** from `backend/`, run `dotnet tool restore` once, then `dotnet ef migrations add <Name> --project src/GjejVend.Infrastructure --startup-project src/GjejVend.Api --output-dir Persistence/Migrations` and `dotnet ef database update --project src/GjejVend.Infrastructure --startup-project src/GjejVend.Api`.
- **Automatic migrations:** when the API starts, `MigrationSeeder` checks the database for new migrations and applies them before accepting requests. A Postgres advisory lock lets only one instance migrate at a time, and the API does not start if a migration fails. This applies to whichever database `ConnectionStrings__Default` points at, including a shared one; set `Database__MigrateOnStartup=false` (`DATABASE_MIGRATE_ON_STARTUP=false` with Docker) to turn it off and migrate by hand.
- **Lists:** every list that can grow takes `Page` (from 1) and `PageSize` (20 by default, at most 200) and returns `items`, `page`, `pageSize` and `total` (`PageRequest`, `PagedResult` and `ToPageAsync` in `Persistence/Paging.cs`). Sort by something unique last, usually the id, so pages never repeat or skip rows. Opening hours, amenities and photos are small fixed sets and come whole.
- **Row Level Security:** RLS is enabled on every `public` table with no policies, and `anon`/`authenticated` have no table or function privileges, so the Data API exposes nothing. Every new table must call `migrationBuilder.ProtectTables(...)`. The API connects as `postgres` and bypasses RLS.
- **Bookings:** create and extend bookings only through `create_booking` / `extend_booking`. They lock the location, check opening hours (in the location timezone), overrides and capacity, and price the booking. An exclusion constraint prevents overlapping bookings of the same space. `pg_cron` expires unpaid pending bookings every minute. Every EF connection opened during an authenticated request sets `app.actor_id` to the caller, so status history and audit logs record who acted. The API also runs a background job every minute that completes overdue `active` bookings and marks `confirmed` bookings never checked in as `no_show`; set `Bookings__CloseOverdue=false` to turn it off for a local run against a shared database.
- **Tests:** `dotnet test` runs the integration tests against a disposable `postgis/postgis:16-3.4` container (Docker required).

`docker compose up -d db` starts only the local Postgres + PostGIS (port 5433); point `ConnectionStrings__Default` at it to work offline.

## Admin roles

The admin area lives at `/admin` (verifications, reports, commission, payouts, audit log, users). The frontend shows it only to users with the `admin` role, and every `api/admin/...` endpoint checks the role again, so other users get `403`.

**First admin.** Grant it once with SQL, in the Supabase SQL editor (or `psql` against the local database), after that person has signed in at least once:

```sql
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin' FROM public.profiles WHERE email = 'first.admin@example.com'
ON CONFLICT DO NOTHING;
```

**Next admins and owners.** An admin opens `/admin/users`, searches by email or name, and uses **Make admin** / **Make owner** or **Remove**. The API (`PUT` / `DELETE api/admin/users/{userId}/roles/{role}`) records the admin in `user_roles.granted_by`, and the `audit_row_change` trigger writes every change to `audit_logs`. Only the `admin` and `provider` roles can be changed, and an admin cannot remove their own admin role.

**Removing an owner** takes their published car parks off the map (back to draft) and blocks the owner pages. They can still check in drivers who already booked. After **Make owner**, each car park has to be submitted for verification again.

**Suspending an account** (`PUT` / `DELETE api/admin/users/{userId}/suspension`) blocks every signed-in request with `401 account_suspended` and takes the person's car parks off the map. Existing bookings are not cancelled or refunded, and a suspended owner cannot check drivers in, so settle their upcoming bookings first. The status change is written to `audit_logs`.

## Booking rules

- A driver can hold at most 3 unpaid bookings, and cannot book the same plate twice for overlapping times at one car park.
- A car park sold by named spaces gives the driver a free space automatically: first one meant for the same vehicle type, never a motorcycle space for a larger vehicle. The space is shown on the ticket and in the owner's arrivals.
- Check-in opens one hour before the booking starts.

## Password reset

`/forgot-password` asks Supabase to email a link, which opens `/reset-password`. Before it works on a deployed site:

- In the Supabase dashboard, under **Authentication > URL Configuration**, add `https://<your-site>/reset-password` to the redirect URLs. Otherwise Supabase sends people to the Site URL and they cannot choose a new password.
- Set up custom SMTP in Supabase. Its built-in email is only meant for testing and sends very few messages per hour.

In the test stack the link arrives in Mailpit (http://localhost:8026).

## Email notifications

New drivers create an account at `/sign-up` (Supabase Auth email sign-up; turn on the Email provider in the Supabase dashboard). The database trigger creates their profile with email notifications on, so they get booking emails without any setup.

The API emails the driver when a booking is confirmed or cancelled, one hour before it starts (the background job, which also adds an in-app notification), and when a refund is issued. Emails respect the profile settings (`notify_email` and `notify_booking`) and use the profile language (Albanian or English). They go out over SMTP, configured with the `Email__*` settings in `backend/.env` (see `backend/.env.example`). Without `Email__Host` they are only written to the log.

- **Local (Mailpit):** the test stack in `dev/test-env/compose.test.yml` starts [Mailpit](https://mailpit.axllent.org) and points the API at it. Every email appears at http://localhost:8026 and none leaves the machine. A backend started outside Docker can use it too with `Email__Host=localhost`, `Email__Port=1026`, `Email__UseSsl=false`.
- **Real delivery (Gmail, free):** turn on 2-Step Verification on the Gmail account, create an App Password, then set `Email__Host=smtp.gmail.com`, `Email__Port=587`, `Email__UseSsl=true`, `Email__UserName` and `Email__From` to the Gmail address, and `Email__Password` to the App Password. Keep the App Password only in `backend/.env` or a deployment secret. With Docker, put the same values in the root `.env` as `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USE_SSL`, `EMAIL_USERNAME`, `EMAIL_PASSWORD` and `EMAIL_FROM` (see `.env.example`); both compose setups read them, and the test stack then sends real email instead of using Mailpit. This is set once by whoever runs the server; users only sign up and book.
