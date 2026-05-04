import http from 'k6/http'
import { check, sleep } from 'k6'
import { Trend, Rate } from 'k6/metrics'

// ─────────────────────────────────────────────────────────────
// Custom Metrics
// ─────────────────────────────────────────────────────────────

const baselineDuration = new Trend('baseline_duration', true)
const mediumDuration = new Trend('medium_duration', true)
const heavyDuration = new Trend('heavy_duration', true)
const worstDuration = new Trend('worst_duration', true)

const errorRate = new Rate('error_rate')

// ─────────────────────────────────────────────────────────────
// Config
// ─────────────────────────────────────────────────────────────

export const options = {
  scenarios: {
    baseline: {
      executor: 'constant-vus',
      vus: 25,
      duration: '1m',
      exec: 'baseline',
    },

    medium: {
      executor: 'constant-vus',
      vus: 25,
      duration: '1m',
      exec: 'medium',
      startTime: '1m10s',
    },

    heavy: {
      executor: 'constant-vus',
      vus: 25,
      duration: '1m',
      exec: 'heavy',
      startTime: '2m20s',
    },

    worst: {
      executor: 'constant-vus',
      vus: 25,
      duration: '1m',
      exec: 'worst',
      startTime: '3m30s',
    },
  },

  thresholds: {
    error_rate: ['rate<0.01'],
    http_req_failed: ['rate<0.01'],

    baseline_duration: ['p(95)<100'],
    medium_duration: ['p(95)<150'],
    heavy_duration: ['p(95)<300'],
    worst_duration: ['p(95)<600'],
  },
}

// ─────────────────────────────────────────────────────────────
// User Complexity Tiers
// ─────────────────────────────────────────────────────────────

const USERS = {
  baseline: [
    'user-kelvin-0703719594', // 3 merchants
  ],

  medium: [
    'user-alice', // ~10 merchants
    'user-grace', // ~10 merchants
  ],

  heavy: [
    'user-henry', // ~17 merchants
  ],

  worst: [
    'user-frank', // 20+ merchants
  ],
}

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000'

// ─────────────────────────────────────────────────────────────
// GraphQL Query
// ─────────────────────────────────────────────────────────────

const OFFERS_QUERY = JSON.stringify({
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
  variables: {
    input: {
      search: "KFC"
    },
  },
})

// ─────────────────────────────────────────────────────────────
// Shared Request Function
// ─────────────────────────────────────────────────────────────

function executeOffersRequest(userId, metric) {
  const res = http.post(
    `${BASE_URL}/graphql`,
    OFFERS_QUERY,
    {
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': userId,
      },
    }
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

    'payload not empty': (r) => r.body.length > 100,
  })

  errorRate.add(!success)
  metric.add(res.timings.duration)

  sleep(0.2)
}

// ─────────────────────────────────────────────────────────────
// Scenario Executors
// ─────────────────────────────────────────────────────────────

export function baseline() {
  const user = USERS.baseline[0]
  executeOffersRequest(user, baselineDuration)
}

export function medium() {
  const user =
    USERS.medium[Math.floor(Math.random() * USERS.medium.length)]

  executeOffersRequest(user, mediumDuration)
}

export function heavy() {
  const user = USERS.heavy[0]
  executeOffersRequest(user, heavyDuration)
}

export function worst() {
  const user = USERS.worst[0]
  executeOffersRequest(user, worstDuration)
}