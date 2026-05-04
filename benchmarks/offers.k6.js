import http from 'k6/http'
import { check, sleep } from 'k6'
import { Rate, Trend } from 'k6/metrics'

// ─── Custom Metrics ────────────────────────────────────────────────────────────

const errorRate = new Rate('error_rate')
const offersDuration = new Trend('offers_duration', true)

// ─── Test Configuration ────────────────────────────────────────────────────────

export const options = {
  scenarios: {
    // Ramp up to 100 concurrent users over 30s, hold for 1 minute, ramp down
    load_test: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 100 },
        { duration: '1m', target: 100 },
        { duration: '15s', target: 0 },
      ],
    },
  },
  thresholds: {
    // 95% of requests must complete within 500ms
    offers_duration: ['p(95)<500'],
    // Error rate must stay below 1%
    error_rate: ['rate<0.01'],
    http_req_failed: ['rate<0.01'],
  },
}

// ─── Test Users ────────────────────────────────────────────────────────────────
// Rotate between users to simulate real traffic patterns.
// Add more user IDs here as you seed more test users.

const TEST_USERS = [
  'user-frank',              // 20 merchants — worst-case OR
  'user-alice',              // 18 merchants
  'user-henry',              // 17 merchants
  'user-bob',                // 16 merchants
  'user-grace',              // 14 merchants
  'user-carol',              // 12 merchants
  'user-dave',               // 10 merchants
  'user-eve',                // 7 merchants — shallow OR, baseline
  'user-kelvin-0703719594',  // 3 merchants — real user
]

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000'

// ─── GraphQL Queries ───────────────────────────────────────────────────────────

const OFFERS_QUERY_NO_FILTERS = JSON.stringify({
  query: `
    query Offers {
      offers {
        total
        outlets {
          id
          name
        }
      }
    }
  `,
})

const OFFERS_QUERY_WITH_SEARCH = JSON.stringify({
  query: `
    query Offers($input: OffersInput) {
      offers(input: $input) {
        total
        outlets {
          id
          name
        }
      }
    }
  `,
  variables: { input: { search: 'KFC' } },
})

const OFFERS_QUERY_WITH_CATEGORY = JSON.stringify({
  query: `
    query Offers($input: OffersInput) {
      offers(input: $input) {
        total
        outlets {
          id
          name
        }
      }
    }
  `,
  variables: { input: { category: 'Food' } },
})

const QUERIES = [
  OFFERS_QUERY_NO_FILTERS,
  OFFERS_QUERY_WITH_SEARCH,
  OFFERS_QUERY_WITH_CATEGORY,
]

// ─── Default Function (runs per VU per iteration) ──────────────────────────────

export default function () {
  const userId = TEST_USERS[Math.floor(Math.random() * TEST_USERS.length)]
  const query = QUERIES[Math.floor(Math.random() * QUERIES.length)]

  const res = http.post(
    `${BASE_URL}/graphql`,
    query,
    {
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': userId,
      },
    },
  )

  const success = check(res, {
    'status is 200': (r) => r.status === 200,
    'no GraphQL errors': (r) => {
      try {
        const body = JSON.parse(r.body)
        return !body.errors
      } catch {
        return false
      }
    },
    'offers data present': (r) => {
      try {
        const body = JSON.parse(r.body)
        return body.data?.offers !== undefined
      } catch {
        return false
      }
    },
  })

  errorRate.add(!success)
  offersDuration.add(res.timings.duration)

  sleep(1)
}
