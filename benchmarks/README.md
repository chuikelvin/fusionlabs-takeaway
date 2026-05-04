# Benchmarks

## Prerequisites

Install k6: https://k6.io/docs/get-started/installation/

On Windows via Chocolatey:
```
choco install k6
```

## Running the benchmark

Make sure the API is running first:
```
npm run start:dev
```

Run the benchmark:
```
k6 run benchmarks/offers.k6.js
```

Against a non-local environment:
```
BASE_URL=https://api.staging.example.com k6 run benchmarks/offers.k6.js
```

## Test users

Nine users seeded with varying merchant coverage to stress different depths
of the eligibility lookup:

| User | Merchants | Purpose |
|---|---|---|
| user-frank | 20 | Worst-case — maximum eligibility rows |
| user-alice | 18 | Heavy user |
| user-henry | 17 | Heavy user |
| user-bob | 16 | Heavy user |
| user-grace | 14 | Medium user |
| user-carol | 12 | Medium user |
| user-dave | 10 | Medium user |
| user-eve | 7 | Light user — baseline |
| user-kelvin-0703719594 | 3 | Real user — manual testing baseline |

## Thresholds

| Metric | Threshold |
|---|---|
| p95 response time | < 500ms |
| Error rate | < 1% |

## Load profile

Ramps from 0 → 100 VUs over 30s, holds for 1 minute, then ramps down.
For distributed load at higher VU counts, run multiple k6 instances against
the same `BASE_URL` and aggregate with k6 Cloud or Grafana.

## What to record

Run this before implementing the optimization, then again after.
Compare these numbers:

| Metric | Before | After |
|--------|--------|-------|
| p95 response time | | |
| p99 response time | | |
| avg response time | | |
| error rate | | |
| requests/sec | | |

## Enabling Prisma query logging

Add this to `prisma.service.ts` to count DB queries per request during development:

```typescript
this.$on('query', (e) => {
  console.log('Query:', e.query)
})
```
