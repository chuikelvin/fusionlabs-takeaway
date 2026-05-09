import { EligibilityService } from './eligibility.service'

type AnyService = any

const makeService = (prismaData: {
  customerTypes?: { merchantId: string; type: string }[]
  cashbacks?: { id: string; merchantId: string; eligibleCustomerTypes: string[] }[]
  exclusives?: { id: string; merchantId: string | null; eligibleCustomerTypes: string[] }[]
  loyaltyPrograms?: { id: string; merchantId: string | null; LoyaltyTiers: { minCustomerType: string }[] }[]
}) => {
  const prisma = {
    customerType: {
      findMany: jest.fn().mockResolvedValue(prismaData.customerTypes ?? []),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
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
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      upsert: jest.fn().mockResolvedValue({}),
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

const getUpsertedOfferIds = (svc: AnyService): string[] => {
  const upsertCalls = (svc as AnyService).prisma.userOfferEligibility.upsert.mock.calls
  return upsertCalls.map((call: any[]) => call[0].where.userId_offerId_offerType.offerId)
}

describe('EligibilityService', () => {
  describe('isTypeEligible (via computeAndStoreEligibility)', () => {
    it('includes cashback with eligibleCustomerTypes "All" for any user', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Regular' }],
        cashbacks: [{ id: 'cb-1', merchantId: 'merchant-b', eligibleCustomerTypes: ['All'] }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const upsertedIds = getUpsertedOfferIds(svc)
      expect(upsertedIds).toContain('cb-1')
    })

    it('includes cashback with "NonCustomer" when user has no relation with that merchant', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Regular' }],
        cashbacks: [{ id: 'cb-non', merchantId: 'merchant-b', eligibleCustomerTypes: ['NonCustomer'] }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const upsertedIds = getUpsertedOfferIds(svc)
      expect(upsertedIds).toContain('cb-non')
    })

    it('excludes cashback with "NonCustomer" when user is a customer of that merchant', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Regular' }],
        cashbacks: [{ id: 'cb-non', merchantId: 'merchant-a', eligibleCustomerTypes: ['NonCustomer'] }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const upsertedIds = getUpsertedOfferIds(svc)
      expect(upsertedIds).not.toContain('cb-non')
    })

    it('includes cashback when user type matches eligibleCustomerTypes', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Vip' }],
        cashbacks: [{ id: 'cb-vip', merchantId: 'merchant-a', eligibleCustomerTypes: ['Vip'] }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const upsertedIds = getUpsertedOfferIds(svc)
      expect(upsertedIds).toContain('cb-vip')
    })

    it('excludes cashback when user type does not match', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'New' }],
        cashbacks: [{ id: 'cb-vip', merchantId: 'merchant-a', eligibleCustomerTypes: ['Vip'] }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const upsertedIds = getUpsertedOfferIds(svc)
      expect(upsertedIds).not.toContain('cb-vip')
    })

    it('sets needsRefresh=false on customerType records after computation', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Regular' }],
        cashbacks: [{ id: 'cb-1', merchantId: 'merchant-a', eligibleCustomerTypes: ['All'] }],
      })
      await svc.computeAndStoreEligibility('user-1')
      expect((svc as AnyService).prisma.customerType.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', needsRefresh: true },
        data: { needsRefresh: false },
      })
    })
  })

  describe('exclusive offer eligibility', () => {
    describe('null merchantId (global offers)', () => {
      it('includes global exclusive offer with "All" eligibility for any user', async () => {
        const svc = makeService({
          customerTypes: [],
          exclusives: [{ id: 'ex-global', merchantId: null, eligibleCustomerTypes: ['All'] }],
        })
        await svc.computeAndStoreEligibility('user-1')
        const upsertedIds = getUpsertedOfferIds(svc)
        expect(upsertedIds).toContain('ex-global')
      })

      it('includes global exclusive offer with "NonCustomer" eligibility', async () => {
        const svc = makeService({
          customerTypes: [],
          exclusives: [{ id: 'ex-noncust', merchantId: null, eligibleCustomerTypes: ['NonCustomer'] }],
        })
        await svc.computeAndStoreEligibility('user-1')
        const upsertedIds = getUpsertedOfferIds(svc)
        expect(upsertedIds).toContain('ex-noncust')
      })

      it('excludes global exclusive offer targeted at a specific type', async () => {
        const svc = makeService({
          customerTypes: [],
          exclusives: [{ id: 'ex-vip', merchantId: null, eligibleCustomerTypes: ['Vip'] }],
        })
        await svc.computeAndStoreEligibility('user-1')
        const upsertedIds = getUpsertedOfferIds(svc)
        expect(upsertedIds).not.toContain('ex-vip')
      })
    })

    describe('merchant-scoped offers', () => {
      it('includes merchant-scoped exclusive when user type matches', async () => {
        const svc = makeService({
          customerTypes: [{ merchantId: 'merchant-a', type: 'Vip' }],
          exclusives: [{ id: 'ex-vip', merchantId: 'merchant-a', eligibleCustomerTypes: ['Vip'] }],
        })
        await svc.computeAndStoreEligibility('user-1')
        const upsertedIds = getUpsertedOfferIds(svc)
        expect(upsertedIds).toContain('ex-vip')
      })

      it('excludes merchant-scoped exclusive when user type does not match', async () => {
        const svc = makeService({
          customerTypes: [{ merchantId: 'merchant-a', type: 'New' }],
          exclusives: [{ id: 'ex-vip', merchantId: 'merchant-a', eligibleCustomerTypes: ['Vip'] }],
        })
        await svc.computeAndStoreEligibility('user-1')
        const upsertedIds = getUpsertedOfferIds(svc)
        expect(upsertedIds).not.toContain('ex-vip')
      })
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
      const upsertedIds = getUpsertedOfferIds(svc)
      expect(upsertedIds).toContain('lp-1')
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
      const upsertedIds = getUpsertedOfferIds(svc)
      expect(upsertedIds).not.toContain('lp-vip')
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
      const upsertedIds = getUpsertedOfferIds(svc)
      expect(upsertedIds).not.toContain('lp-other')
    })

    it('skips loyalty program with null merchantId', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Regular' }],
        loyaltyPrograms: [{
          id: 'lp-null',
          merchantId: null,
          LoyaltyTiers: [{ minCustomerType: 'New' }],
        }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const upsertedIds = getUpsertedOfferIds(svc)
      expect(upsertedIds).not.toContain('lp-null')
    })

    it('excludes loyalty program when user type is not in ordering map', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'UnknownType' }],
        loyaltyPrograms: [{
          id: 'lp-unknown',
          merchantId: 'merchant-a',
          LoyaltyTiers: [{ minCustomerType: 'New' }],
        }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const upsertedIds = getUpsertedOfferIds(svc)
      expect(upsertedIds).not.toContain('lp-unknown')
    })

    it('excludes loyalty program when tier minCustomerType is not in ordering map', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Regular' }],
        loyaltyPrograms: [{
          id: 'lp-unknown-tier',
          merchantId: 'merchant-a',
          LoyaltyTiers: [{ minCustomerType: 'UnknownTier' }],
        }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const upsertedIds = getUpsertedOfferIds(svc)
      expect(upsertedIds).not.toContain('lp-unknown-tier')
    })

    it('excludes loyalty program when tier is NonCustomer (level 0)', async () => {
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Regular' }],
        loyaltyPrograms: [{
          id: 'lp-noncust',
          merchantId: 'merchant-a',
          LoyaltyTiers: [{ minCustomerType: 'NonCustomer' }],
        }],
      })
      await svc.computeAndStoreEligibility('user-1')
      const upsertedIds = getUpsertedOfferIds(svc)
      expect(upsertedIds).not.toContain('lp-noncust')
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

    it('falls back to compute on cold start (Redis miss + empty DB)', async () => {
      const computedRows = [{ offerId: 'cb-1', offerType: 'Cashback', merchantId: 'merchant-a' }]
      const svc = makeService({
        customerTypes: [{ merchantId: 'merchant-a', type: 'Regular' }],
        cashbacks: [{ id: 'cb-1', merchantId: 'merchant-a', eligibleCustomerTypes: ['All'] }],
      });
      (svc as AnyService).redis.get = jest.fn().mockResolvedValue(null);
      (svc as AnyService).prisma.userOfferEligibility.findMany = jest.fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce(computedRows)

      const result = await svc.getCachedEligibility('user-1')

      expect(result).toEqual(computedRows)
      expect((svc as AnyService).prisma.userOfferEligibility.findMany).toHaveBeenCalledTimes(2)
    })
  })
})
