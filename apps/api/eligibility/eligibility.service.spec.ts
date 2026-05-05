import { EligibilityService } from './eligibility.service'

type AnyService = any

// Minimal stubs â€” we test pure logic, not DB/Redis wiring
const makeService = (prismaData: {
  customerTypes?: { merchantId: string; type: string }[]
  cashbacks?: { id: string; merchantId: string; eligibleCustomerTypes: string[] }[]
  exclusives?: { id: string; merchantId: string | null; eligibleCustomerTypes: string[] }[]
  loyaltyPrograms?: { id: string; merchantId: string | null; LoyaltyTiers: { minCustomerType: string }[] }[]
}) => {
  const prisma = {
    customerType: { findMany: jest.fn().mockResolvedValue(prismaData.customerTypes ?? []) },
    cashbackConfiguration: {
      findMany: jest.fn().mockResolvedValue(prismaData.cashbacks ?? []),
      fields: { netCashbackBudget: 'netCashbackBudget' },
    },
    exclusiveOffer: {
      findMany: jest.fn().mockResolvedValue(prismaData.exclusives ?? []),
      fields: { netOfferBudget: 'netOfferBudget' },
    },
    loyaltyProgram: {
      findMany: jest.fn().mockResolvedValue(prismaData.loyaltyPrograms ?? []),
      fields: { pointsIssuedLimit: 'pointsIssuedLimit' },
    },
    userOfferEligibility: {
      deleteMany: jest.fn().mockResolvedValue({}),
      createMany: jest.fn().mockResolvedValue({}),
      findMany: jest.fn().mockResolvedValue([]),
    },
    $transaction: jest.fn().mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops)),
  } as any

  const redis = {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue('OK'),
  } as any

  return new EligibilityService(prisma, redis)
}

describe('EligibilityService', () => {
  describe('isTypeEligible (via computeAndStoreEligibility)', () => {
    it('includes cashback with eligibleCustomerTypes "All" for any user', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Regular' }],
        cashbacks: [{ id: 'cb-1', merchantId: 'merchant-b', eligibleCustomerTypes: ['All'] }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const created = (svc as AnyService).prisma.userOfferEligibility.createMany.mock.calls[0][0].data
      expect(created.some((e: any) => e.offerId === 'cb-1')).toBe(true)
    })

    it('includes cashback with "NonCustomer" when user has no relation with that merchant', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Regular' }],
        cashbacks: [{ id: 'cb-non', merchantId: 'merchant-b', eligibleCustomerTypes: ['NonCustomer'] }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const created = (svc as AnyService).prisma.userOfferEligibility.createMany.mock.calls[0][0].data
      expect(created.some((e: any) => e.offerId === 'cb-non')).toBe(true)
    })

    it('excludes cashback with "NonCustomer" when user is a customer of that merchant', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Regular' }],
        cashbacks: [{ id: 'cb-non', merchantId: 'merchant-a', eligibleCustomerTypes: ['NonCustomer'] }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const created = (svc as AnyService).prisma.userOfferEligibility.createMany.mock.calls[0][0].data
      expect(created.some((e: any) => e.offerId === 'cb-non')).toBe(false)
    })

    it('includes cashback when user type matches eligibleCustomerTypes', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Vip' }],
        cashbacks: [{ id: 'cb-vip', merchantId: 'merchant-a', eligibleCustomerTypes: ['Vip'] }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const created = (svc as AnyService).prisma.userOfferEligibility.createMany.mock.calls[0][0].data
      expect(created.some((e: any) => e.offerId === 'cb-vip')).toBe(true)
    })

    it('excludes cashback when user type does not match', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'New' }],
        cashbacks: [{ id: 'cb-vip', merchantId: 'merchant-a', eligibleCustomerTypes: ['Vip'] }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const created = (svc as AnyService).prisma.userOfferEligibility.createMany.mock.calls[0][0].data
      expect(created.some((e: any) => e.offerId === 'cb-vip')).toBe(false)
    })
  })

  describe('exclusive offer eligibility â€” null merchantId (global offers)', () => {
    it('includes global exclusive offer with "All" eligibility for any user', async () => {
      const svc = makeService({
        customerTypes: [],
        exclusives: [{ id: 'ex-global', merchantId: null, eligibleCustomerTypes: ['All'] }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const created = (svc as AnyService).prisma.userOfferEligibility.createMany.mock.calls[0][0].data
      expect(created.some((e: any) => e.offerId === 'ex-global')).toBe(true)
    })

    it('includes global exclusive offer with "NonCustomer" eligibility', async () => {
      const svc = makeService({
        customerTypes: [],
        exclusives: [{ id: 'ex-noncust', merchantId: null, eligibleCustomerTypes: ['NonCustomer'] }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const created = (svc as AnyService).prisma.userOfferEligibility.createMany.mock.calls[0][0].data
      expect(created.some((e: any) => e.offerId === 'ex-noncust')).toBe(true)
    })

    it('excludes global exclusive offer targeted at a specific type', async () => {
      const svc = makeService({
        customerTypes: [],
        exclusives: [{ id: 'ex-vip', merchantId: null, eligibleCustomerTypes: ['Vip'] }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const created = (svc as AnyService).prisma.userOfferEligibility.createMany.mock.calls[0][0].data
      expect(created.some((e: any) => e.offerId === 'ex-vip')).toBe(false)
    })
  })

  describe('loyalty program eligibility', () => {
    it('includes loyalty program when user level meets tier minCustomerType', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Regular' }],
        loyaltyPrograms: [{
          id: 'lp-1',
          merchantId: 'merchant-a',
          LoyaltyTiers: [{ minCustomerType: 'New' }],
        }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const created = (svc as AnyService).prisma.userOfferEligibility.createMany.mock.calls[0][0].data
      expect(created.some((e: any) => e.offerId === 'lp-1')).toBe(true)
    })

    it('excludes loyalty program when all tiers require higher type than user has', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'New' }],
        loyaltyPrograms: [{
          id: 'lp-vip',
          merchantId: 'merchant-a',
          LoyaltyTiers: [{ minCustomerType: 'Vip' }],
        }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const created = (svc as AnyService).prisma.userOfferEligibility.createMany.mock.calls[0][0].data
      expect(created.some((e: any) => e.offerId === 'lp-vip')).toBe(false)
    })

    it('excludes loyalty programs for merchants the user has no relationship with', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Regular' }],
        loyaltyPrograms: [{
          id: 'lp-other',
          merchantId: 'merchant-b',
          LoyaltyTiers: [{ minCustomerType: 'New' }],
        }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const created = (svc as AnyService).prisma.userOfferEligibility.createMany.mock.calls[0][0].data
      expect(created.some((e: any) => e.offerId === 'lp-other')).toBe(false)
    })
  })

  describe('getCachedEligibility fallback chain', () => {
    it('returns Redis data on cache hit without touching the DB', async () => {
      const cached = [{ offerId: 'cb-1', offerType: 'Cashback', merchantId: 'merchant-a' }]
      const svc = makeService({});
      (svc as AnyService).redis.get = jest.fn().mockResolvedValue(JSON.stringify(cached))

      const result = await svc.getCachedEligibility('user-1')

      expect(result).toEqual(cached)
      expect((svc as AnyService).prisma.userOfferEligibility.findMany).not.toHaveBeenCalled()
    })

    it('falls back to DB on Redis miss and warms the cache', async () => {
      const dbRows = [{ offerId: 'cb-2', offerType: 'Cashback', merchantId: 'merchant-b' }]
      const svc = makeService({});
      (svc as AnyService).redis.get = jest.fn().mockResolvedValue(null);
      (svc as AnyService).prisma.userOfferEligibility.findMany = jest.fn().mockResolvedValue(dbRows)

      const result = await svc.getCachedEligibility('user-1')

      expect(result).toEqual(dbRows)
      expect((svc as AnyService).redis.set).toHaveBeenCalledWith(
        'eligibility:user-1',
        JSON.stringify(dbRows),
        'EX',
        3600,
      )
    })
  })
})
