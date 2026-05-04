import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const now = new Date()
const in3Months = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000)

// 20 merchants across food, retail, fuel, entertainment
const MERCHANT_DEFS = [
  { slug: 'kfc',        name: 'KFC',            category: 'Food' },
  { slug: 'carrefour',  name: 'Carrefour',       category: 'Retail' },
  { slug: 'shell',      name: 'Shell',           category: 'Fuel' },
  { slug: 'java',       name: 'Java House',      category: 'Food' },
  { slug: 'naivas',     name: 'Naivas',          category: 'Retail' },
  { slug: 'subway',     name: 'Subway',          category: 'Food' },
  { slug: 'mcdonalds',  name: "McDonald's",      category: 'Food' },
  { slug: 'quickmart',  name: 'Quickmart',       category: 'Retail' },
  { slug: 'total',      name: 'Total Energies',  category: 'Fuel' },
  { slug: 'rubis',      name: 'Rubis Energy',    category: 'Fuel' },
  { slug: 'starbucks',  name: 'Starbucks Kenya', category: 'Food' },
  { slug: 'pizzahut',   name: 'Pizza Hut',       category: 'Food' },
  { slug: 'burgerking', name: 'Burger King',     category: 'Food' },
  { slug: 'artcaffe',   name: 'Artcaffe',        category: 'Food' },
  { slug: 'chickeninn', name: 'Chicken Inn',     category: 'Food' },
  { slug: 'chandarana', name: 'Chandarana',      category: 'Retail' },
  { slug: 'cinemax',    name: 'Cinemax',         category: 'Entertainment' },
  { slug: 'kenol',      name: 'Kenol Kobil',     category: 'Fuel' },
  { slug: 'uchumi',     name: 'Uchumi',          category: 'Retail' },
  { slug: 'zucchini',   name: 'Zucchini',        category: 'Retail' },
]

// Per-merchant offer eligibility config — varied intentionally so different
// user/type combinations hit different OR branches in the resolver.
const OFFER_CONFIG: Array<{
  cashbackTypes: string[]
  exclusiveTypes: string[]
  loyaltyTierTypes: string[]
}> = [
  { cashbackTypes: ['All'],                  exclusiveTypes: ['Vip'],               loyaltyTierTypes: ['New', 'Regular', 'Vip'] },
  { cashbackTypes: ['Regular', 'Vip'],       exclusiveTypes: ['NonCustomer'],       loyaltyTierTypes: ['Regular', 'Vip'] },
  { cashbackTypes: ['All'],                  exclusiveTypes: ['New', 'NonCustomer'], loyaltyTierTypes: ['New', 'Regular', 'Vip'] },
  { cashbackTypes: ['All'],                  exclusiveTypes: ['New', 'NonCustomer'], loyaltyTierTypes: ['New', 'Regular', 'Vip'] },
  { cashbackTypes: ['Regular', 'Vip'],       exclusiveTypes: ['NonCustomer'],       loyaltyTierTypes: ['Regular', 'Vip'] },
  { cashbackTypes: ['All'],                  exclusiveTypes: ['New', 'NonCustomer'], loyaltyTierTypes: ['New', 'Regular', 'Vip'] },
  { cashbackTypes: ['All'],                  exclusiveTypes: ['Vip'],               loyaltyTierTypes: ['New', 'Regular', 'Vip'] },
  { cashbackTypes: ['Regular', 'Vip'],       exclusiveTypes: ['New', 'NonCustomer'], loyaltyTierTypes: ['Regular', 'Vip'] },
  { cashbackTypes: ['All'],                  exclusiveTypes: ['NonCustomer'],       loyaltyTierTypes: ['New', 'Regular'] },
  { cashbackTypes: ['All'],                  exclusiveTypes: ['New', 'NonCustomer'], loyaltyTierTypes: ['New', 'Regular', 'Vip'] },
  { cashbackTypes: ['Vip'],                  exclusiveTypes: ['New'],               loyaltyTierTypes: ['Vip'] },
  { cashbackTypes: ['All'],                  exclusiveTypes: ['NonCustomer'],       loyaltyTierTypes: ['New', 'Regular', 'Vip'] },
  { cashbackTypes: ['All'],                  exclusiveTypes: ['New', 'NonCustomer'], loyaltyTierTypes: ['New', 'Regular', 'Vip'] },
  { cashbackTypes: ['Regular', 'Vip'],       exclusiveTypes: ['Vip'],               loyaltyTierTypes: ['Regular', 'Vip'] },
  { cashbackTypes: ['All'],                  exclusiveTypes: ['New', 'NonCustomer'], loyaltyTierTypes: ['New', 'Regular'] },
  { cashbackTypes: ['Regular', 'Vip'],       exclusiveTypes: ['New'],               loyaltyTierTypes: ['Regular', 'Vip'] },
  { cashbackTypes: ['New', 'Regular', 'Vip'], exclusiveTypes: ['NonCustomer'],      loyaltyTierTypes: ['New', 'Regular', 'Vip'] },
  { cashbackTypes: ['All'],                  exclusiveTypes: ['New', 'NonCustomer'], loyaltyTierTypes: ['New', 'Regular'] },
  { cashbackTypes: ['Regular', 'Vip'],       exclusiveTypes: ['NonCustomer'],       loyaltyTierTypes: ['Regular', 'Vip'] },
  { cashbackTypes: ['All'],                  exclusiveTypes: ['New', 'NonCustomer'], loyaltyTierTypes: ['New', 'Regular', 'Vip'] },
]

// 8 test users with varying merchant coverage — heavier users stress the OR
// explosion (more CustomerType rows = larger OR array in buildOfferFilters).
// merchantIdx references MERCHANT_DEFS by position.
const TEST_USERS: Array<{ id: string; label: string; entries: Array<[number, string]> }> = [
  {
    id: 'user-frank',
    label: 'Frank — all 20 merchants (worst-case OR)',
    entries: Array.from({ length: 20 }, (_, i) => [i, ['New', 'Regular', 'Vip', 'Regular'][i % 4]]),
  },
  {
    id: 'user-alice',
    label: 'Alice — 18 merchants',
    entries: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 19].map((idx, i) => [
      idx,
      ['Vip', 'Regular', 'New', 'Vip', 'Regular', 'New', 'Vip', 'Regular', 'New', 'Vip', 'Regular', 'New', 'Vip', 'Regular', 'New', 'Regular', 'Vip', 'New'][i],
    ]),
  },
  {
    id: 'user-henry',
    label: 'Henry — 17 merchants',
    entries: [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18].map((idx, i) => [
      idx,
      ['Regular', 'Vip', 'New', 'Regular', 'Vip', 'New', 'Regular', 'Vip', 'New', 'Regular', 'Vip', 'New', 'Regular', 'Vip', 'New', 'Regular', 'Vip'][i],
    ]),
  },
  {
    id: 'user-bob',
    label: 'Bob — 16 merchants',
    entries: [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 17, 19].map((idx, i) => [
      idx,
      ['Vip', 'New', 'Regular', 'Vip', 'New', 'Regular', 'Vip', 'New', 'Regular', 'Vip', 'New', 'Regular', 'Vip', 'New', 'Regular', 'Vip'][i],
    ]),
  },
  {
    id: 'user-grace',
    label: 'Grace — 14 merchants',
    entries: [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 16, 17, 18].map((idx, i) => [
      idx,
      ['New', 'Vip', 'Regular', 'New', 'Vip', 'Regular', 'New', 'Vip', 'Regular', 'New', 'Vip', 'Regular', 'New', 'Vip'][i],
    ]),
  },
  {
    id: 'user-carol',
    label: 'Carol — 12 merchants',
    entries: [0, 3, 4, 5, 7, 9, 11, 13, 15, 16, 18, 19].map((idx, i) => [
      idx,
      ['Regular', 'New', 'Vip', 'Regular', 'New', 'Vip', 'Regular', 'New', 'Vip', 'Regular', 'New', 'Vip'][i],
    ]),
  },
  {
    id: 'user-dave',
    label: 'Dave — 10 merchants',
    entries: [0, 2, 5, 7, 8, 11, 13, 15, 17, 19].map((idx, i) => [
      idx,
      ['Vip', 'Regular', 'New', 'Vip', 'Regular', 'New', 'Vip', 'Regular', 'New', 'Vip'][i],
    ]),
  },
  {
    id: 'user-eve',
    label: 'Eve — 7 merchants (light user, shallow OR)',
    entries: [0, 4, 8, 11, 14, 17, 19].map((idx, i) => [
      idx,
      ['New', 'Regular', 'Vip', 'New', 'Regular', 'Vip', 'New'][i],
    ]),
  },
]

async function main() {
  console.log('Clearing existing data...')
  // Delete in dependency order — children before parents, referencing before referenced.
  await prisma.customerType.deleteMany()
  await prisma.cashbackConfigurationTier.deleteMany()
  await prisma.loyaltyTier.deleteMany()
  await prisma.merchantLoyaltyReward.deleteMany()
  await prisma.cashbackConfiguration.deleteMany()
  await prisma.exclusiveOffer.deleteMany()
  await prisma.loyaltyProgram.deleteMany()
  await prisma.paybillOrTill.deleteMany()
  await prisma.outlet.deleteMany()
  await prisma.merchant.deleteMany()
  await prisma.review.deleteMany()

  console.log('Seeding...')

  // ─── Reviews pool ─────────────────────────────────────────────────────────
  // Each offer/outlet/tier/reward needs one review. Count:
  //   20 merchants × (2 outlets + 2 paybills + 1 cashback + 1 cashback-tier +
  //                    1 exclusive + 1 loyalty + 1 reward) = 180
  //   + loyalty tiers (1–3 per program, 49 total) = 229 total → create 250.
  const reviews = await Promise.all(
    Array.from({ length: 250 }, (_, i) =>
      prisma.review.create({ data: { id: `review-${i + 1}`, status: 'Approved' } }),
    ),
  )
  let r = 0
  const nextReview = () => reviews[r++].id

  // ─── Merchants ────────────────────────────────────────────────────────────
  const merchants = await Promise.all(
    MERCHANT_DEFS.map((m) =>
      prisma.merchant.create({
        data: { id: `merchant-${m.slug}`, businessName: m.name, status: 'Active', category: m.category },
      }),
    ),
  )

  // ─── Per-merchant data ────────────────────────────────────────────────────
  for (let i = 0; i < merchants.length; i++) {
    const merchant = merchants[i]
    const { slug, name } = MERCHANT_DEFS[i]
    const cfg = OFFER_CONFIG[i]

    const [outletA, outletB] = await Promise.all([
      prisma.outlet.create({
        data: {
          id: `outlet-${slug}-a`,
          name: `${name} Branch A`,
          description: `${name} main branch`,
          isActive: true,
          merchantId: merchant.id,
          reviewId: nextReview(),
        },
      }),
      prisma.outlet.create({
        data: {
          id: `outlet-${slug}-b`,
          name: `${name} Branch B`,
          description: `${name} secondary branch`,
          isActive: true,
          merchantId: merchant.id,
          reviewId: nextReview(),
        },
      }),
    ])

    await Promise.all([
      prisma.paybillOrTill.create({
        data: { id: `till-${slug}-a`, isActive: true, outletId: outletA.id, reviewId: nextReview() },
      }),
      prisma.paybillOrTill.create({
        data: { id: `till-${slug}-b`, isActive: true, outletId: outletB.id, reviewId: nextReview() },
      }),
    ])

    const cashback = await prisma.cashbackConfiguration.create({
      data: {
        id: `cashback-${slug}`,
        name: `${name} Cashback`,
        isActive: true,
        startDate: now,
        endDate: in3Months,
        eligibleCustomerTypes: cfg.cashbackTypes,
        netCashbackBudget: 100000,
        usedCashbackBudget: 0,
        merchantId: merchant.id,
        reviewId: nextReview(),
        Outlets: { connect: [{ id: outletA.id }, { id: outletB.id }] },
      },
    })

    await prisma.cashbackConfigurationTier.create({
      data: {
        id: `cashback-tier-${slug}`,
        name: 'Standard',
        isActive: true,
        percentage: 3 + (i % 5),
        cashbackConfigurationId: cashback.id,
        reviewId: nextReview(),
      },
    })

    await prisma.exclusiveOffer.create({
      data: {
        id: `exclusive-${slug}`,
        name: `${name} Special Offer`,
        description: `Exclusive offer from ${name}`,
        isActive: true,
        startDate: now,
        endDate: in3Months,
        eligibleCustomerTypes: cfg.exclusiveTypes,
        netOfferBudget: 50000,
        usedOfferBudget: 0,
        merchantId: merchant.id,
        reviewId: nextReview(),
        Outlets: { connect: [{ id: outletA.id }, { id: outletB.id }] },
      },
    })

    const loyalty = await prisma.loyaltyProgram.create({
      data: {
        id: `loyalty-${slug}`,
        name: `${name} Rewards`,
        isActive: true,
        merchantId: merchant.id,
        pointsIssuedLimit: 1000000,
        pointsUsedInPeriod: 0,
        reviewId: nextReview(),
      },
    })

    await Promise.all(
      cfg.loyaltyTierTypes.map((tierType, j) =>
        prisma.loyaltyTier.create({
          data: {
            id: `tier-${slug}-${j}`,
            name: tierType,
            isActive: true,
            minCustomerType: tierType,
            loyaltyProgramId: loyalty.id,
            reviewId: nextReview(),
          },
        }),
      ),
    )

    await prisma.merchantLoyaltyReward.create({
      data: {
        id: `reward-${slug}`,
        name: `${name} Reward`,
        isActive: true,
        loyaltyProgramId: loyalty.id,
        reviewId: nextReview(),
      },
    })
  }

  // ─── Test users ───────────────────────────────────────────────────────────
  for (const user of TEST_USERS) {
    await Promise.all(
      user.entries.map(([merchantIdx, type], j) =>
        prisma.customerType.create({
          data: {
            id: `ct-${user.id}-${j}`,
            userId: user.id,
            merchantId: merchants[merchantIdx].id,
            type,
          },
        }),
      ),
    )
    console.log(`Seeded: ${user.label}`)
  }

  // ─── Kelvin Chui — real user for manual app testing ──────────────────────
  // VIP at KFC, Regular at Carrefour, New at Shell.
  // No relationship with the other 17 merchants → treated as NonCustomer there.
  const kelvinId = 'user-kelvin-0703719594'
  await Promise.all([
    prisma.customerType.create({
      data: { id: 'ct-kelvin-kfc',       userId: kelvinId, merchantId: 'merchant-kfc',       type: 'Vip' },
    }),
    prisma.customerType.create({
      data: { id: 'ct-kelvin-carrefour', userId: kelvinId, merchantId: 'merchant-carrefour', type: 'Regular' },
    }),
    prisma.customerType.create({
      data: { id: 'ct-kelvin-shell',     userId: kelvinId, merchantId: 'merchant-shell',     type: 'New' },
    }),
  ])

  console.log('\nSeed complete.')
  console.log(`Reviews used: ${r} / 250`)
  console.log('\nKelvin Chui (user-kelvin-0703719594):')
  console.log('  VIP @ KFC · Regular @ Carrefour · New @ Shell · NonCustomer elsewhere')
  console.log('\nLoad-test user IDs for k6:')
  TEST_USERS.forEach((u) => console.log(`  ${u.id}  (${u.label.split('—')[1].trim()})`))
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
