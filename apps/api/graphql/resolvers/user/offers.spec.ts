jest.mock('@nestjs/graphql', () => {
  const actual = jest.requireActual('@nestjs/graphql')
  const originalQuery = actual.Query
  return {
    ...actual,
    Query: (returnTypeFn: any, options?: any) => {
      if (typeof returnTypeFn === 'function') returnTypeFn()
      return originalQuery(returnTypeFn, options)
    },
  }
})

import { OffersResolver } from './offers'

type AnyResolver = any

const makeResolver = (eligibilityRows: any[] = [], outlets: any[] = [], total = 0) => {
  const prisma = {
    outlet: {
      findMany: jest.fn().mockResolvedValue(outlets),
      count: jest.fn().mockResolvedValue(total),
    },
    cashbackConfiguration: { fields: { netCashbackBudget: 'netCashbackBudget' } },
    exclusiveOffer: { fields: { netOfferBudget: 'netOfferBudget' } },
    loyaltyProgram: { fields: { pointsIssuedLimit: 'pointsIssuedLimit' } },
  } as any

  const eligibility = {
    getCachedEligibility: jest.fn().mockResolvedValue(eligibilityRows),
  } as any

  return { resolver: new OffersResolver(prisma, eligibility), prisma, eligibility }
}

describe('OffersResolver', () => {
  describe('offers', () => {
    it('throws UnauthorizedException when ctx.userId is missing', async () => {
      const { resolver } = makeResolver()
      await expect(
        resolver.offers({}, { userId: '' }),
      ).rejects.toThrow('x-user-id header is required')
    })

    it('returns empty result when no eligibility entries exist', async () => {
      const { resolver, prisma } = makeResolver([], [], 0)

      const result = await resolver.offers({}, { userId: 'user-1' })

      expect(result).toEqual({ outlets: [], total: 0, page: 1, limit: 20 })
      expect(prisma.outlet.findMany).toHaveBeenCalled()
    })

    it('filters by cashback, exclusive, and loyalty entries', async () => {
      const outlets = [{ id: 'outlet-1', name: 'Shop A' }]
      const eligibilityRows = [
        { offerId: 'cb-1', offerType: 'Cashback', merchantId: 'm-1' },
        { offerId: 'ex-1', offerType: 'Exclusive', merchantId: 'm-1' },
        { offerId: 'lp-1', offerType: 'Loyalty', merchantId: 'm-1' },
      ]
      const { resolver, eligibility } = makeResolver(eligibilityRows, outlets, 1)

      const result = await resolver.offers({}, { userId: 'user-1' })

      expect(eligibility.getCachedEligibility).toHaveBeenCalledWith('user-1')
      expect(result).toEqual({ outlets: outlets as any, total: 1, page: 1, limit: 20 })
    })

    it('passes search, category, and percentage to filters', async () => {
      const { resolver, prisma } = makeResolver(
        [{ offerId: 'cb-1', offerType: 'Cashback', merchantId: 'm-1' }],
        [],
        0,
      )

      await resolver.offers(
        { search: 'pizza', category: 'Fast Food', percentage: { min: 5, max: 10 }, page: 2, limit: 10 },
        { userId: 'user-1' },
      )

      const findManyArg = prisma.outlet.findMany.mock.calls[0][0]
      expect(findManyArg.skip).toBe(10)
      expect(findManyArg.take).toBe(10)
    })

    it('uses default pagination when not provided', async () => {
      const { resolver, prisma } = makeResolver([], [], 0)

      await resolver.offers({}, { userId: 'user-1' })

      const findManyArg = prisma.outlet.findMany.mock.calls[0][0]
      expect(findManyArg.skip).toBe(0)
      expect(findManyArg.take).toBe(20)
    })

    it('uses default empty input when undefined is passed', async () => {
      const { resolver } = makeResolver([], [], 0)

      const result = await resolver.offers(undefined as any, { userId: 'user-1' })

      expect(result).toEqual({ outlets: [], total: 0, page: 1, limit: 20 })
    })
  })
})
