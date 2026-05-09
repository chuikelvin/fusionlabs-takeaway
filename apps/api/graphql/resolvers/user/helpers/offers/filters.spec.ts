import { buildOfferFiltersFromIds } from './filters'

const now = new Date('2025-01-01T12:00:00Z')

const prisma = {
  cashbackConfiguration: { fields: { netCashbackBudget: 'netCashbackBudget' } },
  exclusiveOffer: { fields: { netOfferBudget: 'netOfferBudget' } },
  loyaltyProgram: { fields: { pointsIssuedLimit: 'pointsIssuedLimit' } },
} as any

describe('buildOfferFiltersFromIds', () => {
  it('returns an empty-result filter when all ID lists are empty', () => {
    const where = buildOfferFiltersFromIds({
      prisma, now,
      cashbackIds: [], exclusiveIds: [], loyaltyIds: [],
    })
    expect(where).toMatchObject({ id: { in: [] } })
  })

  it('includes only a CashbackConfigurations condition when only cashbackIds are provided', () => {
    const where = buildOfferFiltersFromIds({
      prisma, now,
      cashbackIds: ['cb-1'],
      exclusiveIds: [],
      loyaltyIds: [],
    }) as any

    const orBranches = where.OR as any[]
    expect(orBranches).toHaveLength(1)
    expect(orBranches[0]).toHaveProperty('CashbackConfigurations')
    expect(orBranches[0].CashbackConfigurations.some.id).toEqual({ in: ['cb-1'] })
  })

  it('includes only an ExclusiveOffers condition when only exclusiveIds are provided', () => {
    const where = buildOfferFiltersFromIds({
      prisma, now,
      cashbackIds: [],
      exclusiveIds: ['ex-1'],
      loyaltyIds: [],
    }) as any

    const orBranches = where.OR as any[]
    expect(orBranches).toHaveLength(1)
    expect(orBranches[0]).toHaveProperty('ExclusiveOffers')
    expect(orBranches[0].ExclusiveOffers.some.id).toEqual({ in: ['ex-1'] })
  })

  it('includes only a LoyaltyProgram condition when only loyaltyIds are provided', () => {
    const where = buildOfferFiltersFromIds({
      prisma, now,
      cashbackIds: [],
      exclusiveIds: [],
      loyaltyIds: ['lp-1'],
    }) as any

    const orBranches = where.OR as any[]
    expect(orBranches).toHaveLength(1)
    expect(orBranches[0]).toHaveProperty('Merchant.LoyaltyProgram')
    expect(orBranches[0].Merchant.LoyaltyProgram.id).toEqual({ in: ['lp-1'] })
  })

  it('produces three OR branches when all three ID lists are non-empty', () => {
    const where = buildOfferFiltersFromIds({
      prisma, now,
      cashbackIds: ['cb-1'],
      exclusiveIds: ['ex-1'],
      loyaltyIds: ['lp-1'],
    }) as any

    expect(where.OR).toHaveLength(3)
  })

  it('always applies base outlet filters', () => {
    const where = buildOfferFiltersFromIds({
      prisma, now,
      cashbackIds: ['cb-1'],
      exclusiveIds: [],
      loyaltyIds: [],
    }) as any

    expect(where.isActive).toBe(true)
    expect(where.Review).toEqual({ status: 'Approved' })
    expect(where.Merchant.status).toBe('Active')
    expect(where.PaybillOrTills).toBeDefined()
  })

  it('applies category filter to Merchant when provided', () => {
    const where = buildOfferFiltersFromIds({
      prisma, now,
      cashbackIds: ['cb-1'],
      exclusiveIds: [],
      loyaltyIds: [],
      category: 'Fast Food',
    }) as any

    expect(where.Merchant.category).toBe('Fast Food')
  })

  it('wraps OR conditions in AND when search is provided to avoid clause collision', () => {
    const where = buildOfferFiltersFromIds({
      prisma, now,
      cashbackIds: ['cb-1'],
      exclusiveIds: [],
      loyaltyIds: [],
      search: 'pizza',
    }) as any

    expect(where.AND).toBeDefined()
    const [searchClause, offerClause] = where.AND
    expect(searchClause.OR).toEqual([
      { name: { contains: 'pizza', mode: 'insensitive' } },
      { description: { contains: 'pizza', mode: 'insensitive' } },
    ])
    expect(offerClause.OR).toHaveLength(1)
    expect(where.OR).toBeUndefined()
  })

  it('applies percentage filter to cashback tier conditions', () => {
    const where = buildOfferFiltersFromIds({
      prisma, now,
      cashbackIds: ['cb-1'],
      exclusiveIds: [],
      loyaltyIds: [],
      percentage: { min: 5, max: 10 },
    }) as any

    const tierWhere = where.OR[0].CashbackConfigurations.some.CashbackConfigurationTiers.some
    expect(tierWhere.percentage).toMatchObject({ gte: 5, lte: 10 })
  })

  it('applies percentage filter with min only', () => {
    const where = buildOfferFiltersFromIds({
      prisma, now,
      cashbackIds: ['cb-1'],
      exclusiveIds: [],
      loyaltyIds: [],
      percentage: { min: 5 },
    }) as any

    const tierWhere = where.OR[0].CashbackConfigurations.some.CashbackConfigurationTiers.some
    expect(tierWhere.percentage).toMatchObject({ gte: 5 })
    expect(tierWhere.percentage).not.toHaveProperty('lte')
  })

  it('applies percentage filter with max only', () => {
    const where = buildOfferFiltersFromIds({
      prisma, now,
      cashbackIds: ['cb-1'],
      exclusiveIds: [],
      loyaltyIds: [],
      percentage: { max: 10 },
    }) as any

    const tierWhere = where.OR[0].CashbackConfigurations.some.CashbackConfigurationTiers.some
    expect(tierWhere.percentage).toMatchObject({ lte: 10 })
    expect(tierWhere.percentage).not.toHaveProperty('gte')
  })
})
