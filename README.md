# FusionLabs Takeaway — API

NestJS + GraphQL + Prisma backend service.

## Prerequisites

- [Docker](https://www.docker.com/) (for PostgreSQL and Redis)
- [Node.js](https://nodejs.org/) v18+
- [npm](https://www.npmjs.com/) v9+

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Start services (PostgreSQL + Redis)

```bash
docker compose up -d
```

### 3. Configure environment variables

```bash
cp .env.example .env
```

The default `.env` values work with the Docker services above:

```env
DATABASE_URL=postgresql://fusionlabs:fusionlabs@localhost:5432/fusionlabs?schema=public
REDIS_HOST=localhost
REDIS_PORT=6379
```

| Variable       | Required | Default | Description                          |
|----------------|----------|---------|--------------------------------------|
| `DATABASE_URL` | Yes      | —       | PostgreSQL connection string         |
| `REDIS_HOST`   | Yes      | —       | Redis host                           |
| `REDIS_PORT`   | Yes      | —       | Redis port                           |
| `PORT`         | No       | `3000`  | Port the HTTP server listens on      |

### 4. Set up the database

Run Prisma migrations to create the schema:

```bash
npx prisma migrate deploy
```

Seed the database with test data:

```bash
npx prisma db seed
```

### 5. Generate the Prisma client

```bash
npx prisma generate
```

## Running the app

```bash
# Development (watch mode)
npm run start:dev

# Production build + run
npm run build
npm run start:prod

# Debug mode
npm run start:debug
```

The GraphQL playground is available at `http://localhost:3000/graphql`.

## GraphQL Authentication

Requests that require user context must include the following header:

```
{
  "x-user-id": "user-kelvin-0703719594"
}
```

(VIP at KFC, Regular at Carrefour, New at Shell; NonCustomer elsewhere. Other seeded users: `user-frank`, `user-alice`, `user-bob`, `user-carol`, `user-dave`, `user-eve`, `user-grace`, `user-henry`.)

### Example Query

```graphql
query GetOffers {
  offers(input: { page: 1, limit: 10 }) {
    outlets {
      id
      name
      description
      Merchant {
        businessName
        category
        LoyaltyProgram {
          name
          LoyaltyTiers {
            name
            minCustomerType
          }
        }
      }
      CashbackConfigurations {
        name
        eligibleCustomerTypes
        CashbackConfigurationTiers {
          name
          percentage
        }
      }
      ExclusiveOffers {
        name
        description
        startDate
        endDate
      }
    }
    total
    page
    limit
  }
}
```

Optional filters: `search`, `category`, `percentage` (`min`/`max`).

## Redis

A Redis instance is required for caching eligibility results. Configured via `.env`:

```env
REDIS_HOST=localhost
REDIS_PORT=6379
```

## Testing

```bash
# Run all tests
npm test

# Watch mode
npm run test:watch

# Coverage report
npm run test:cov
```

## Project Structure

```
apps/
  api/
    eligibility/         # Eligibility service, worker, scheduler
    graphql/resolvers/
      user/
        offers.ts        # Offers GraphQL resolver
        helpers/offers/  # Filter builders, type definitions
    prisma/              # Prisma module and service
    redis/               # Redis client module
    queue/               # BullMQ queue module
    main.ts              # Application entry point
    app.module.ts        # Root module
prisma/
  schema.prisma          # Database schema (13 models)
  migrations/            # SQL migration history
  seed.ts                # Database seeder
scripts/                 # Utility scripts (benchmark, simulation)
benchmarks/              # k6 benchmark scripts
```

## Performance Optimisation

The primary `offers` resolver was refactored to avoid building complex
query-time eligibility filters. Instead, eligibility is pre-computed and stored.

### Architecture

```
┌──────────────┐     ┌─────────────┐     ┌──────────────┐
│  Eligibility │────▶│    Redis    │◀────│   Offers     │
│  Scheduler   │     │   (cache)   │     │   Resolver   │
│ (nightly)    │     └──────┬──────┘     └──────┬───────┘
└──────┬───────┘            │                    │
       │              ┌──────▼──────┐      ┌─────▼───────┐
       │              │   UserOffer │      │   Prisma /  │
       └──────────────│ Eligibility │──────│ PostgreSQL  │
                      │   (table)   │      └─────────────┘
                      └─────────────┘
```

### Key changes

1. **Pre-computed eligibility table** — New `UserOfferEligibility` model stores
   which offers a user can see, computed ahead of time rather than at query time.

2. **EligibilityService** — Computes and persists offer eligibility for a user
   based on their `CustomerType` records. Handles cashback, exclusive, and
   loyalty program eligibility with correct type hierarchy matching.

3. **Redis caching** — Three-tier fallback: Redis → DB → recompute.
   Cache is written after every computation with a 1-hour TTL.

4. **Background processing** — BullMQ worker processes eligibility jobs
   asynchronously. A nightly cron scheduler sweeps users flagged with
   `needsRefresh=true` and enqueues recomputation jobs.

5. **needsRefresh flag** — `CustomerType` model tracks when a user's eligibility
   needs to be recalculated. The flag is cleared after computation.

6. **Refactored resolver** — The `offers` resolver no longer builds complex
   eligibility OR filters at query time. It fetches pre-computed entries and
   constructs a simplified filter by offer ID.

7. **Upsert + delete strategy** — Stale eligibility entries are removed and
   current ones upserted in a single transaction per user.

### Benchmarking

A k6 benchmark (`benchmarks/offers.js`) compares the optimised resolver
against the original query-time approach. Run with:

```bash
node scripts/benchmark.mjs
```

### Testing

All business logic has **100% test coverage** (statements, branches, functions,
lines). Run with:

```bash
npm run test:cov
```

Tests cover:
- Eligibility computation for all offer types and customer type variants
- Redis → DB → recompute fallback chain
- Cron scheduler job enqueueing
- Worker job processing
- Offer filter construction (search, category, percentage)
- Resolver authentication and pagination
- Prisma service initialisation
- Edge cases (unknown customer types, NonCustomer tiers, null merchant IDs)

## Key Scripts

| Script              | Description                          |
|---------------------|--------------------------------------|
| `npm run build`     | Compile TypeScript to `dist/`        |
| `npm run start:dev` | Start with hot-reload                |
| `npm run start:prod`| Run compiled production build        |
| `npm test`          | Run Jest test suite                  |
| `npm run test:cov`  | Run tests with coverage report       |
