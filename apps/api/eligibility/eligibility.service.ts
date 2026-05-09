import { Inject, Injectable } from '@nestjs/common'
import { Redis } from 'ioredis'
import { PrismaService } from '../prisma/prisma.service'
import { REDIS_CLIENT } from '../redis/redis.module'
import { ORDERED_CUSTOMER_TYPES } from '../graphql/resolvers/user/helpers/offers/filters'

const CACHE_TTL_SECONDS = 3600
const cacheKey = (userId: string) => `eligibility:${userId}`

export interface EligibilityEntry {
  offerId: string
  offerType: string
  merchantId: string
}

@Injectable()
export class EligibilityService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async computeAndStoreEligibility(userId: string): Promise<void> {
    const customerTypes = await this.prisma.customerType.findMany({
      where: { userId },
      select: { merchantId: true, type: true },
    })

    const userMerchantIds = customerTypes.map((ct) => ct.merchantId)
    const typeByMerchant = new Map(customerTypes.map((ct) => [ct.merchantId, ct.type]))

    const [cashbacks, exclusives, loyaltyPrograms] = await Promise.all([
      this.prisma.cashbackConfiguration.findMany({
        where: { isActive: true, deletedAt: null },
        select: { id: true, merchantId: true, eligibleCustomerTypes: true },
      }),
      this.prisma.exclusiveOffer.findMany({
        where: { isActive: true, deletedAt: null },
        select: { id: true, merchantId: true, eligibleCustomerTypes: true },
      }),
      this.prisma.loyaltyProgram.findMany({
        where: { isActive: true, merchantId: { in: userMerchantIds } },
        select: {
          id: true,
          merchantId: true,
          LoyaltyTiers: {
            where: { isActive: true, deletedAt: null },
            select: { minCustomerType: true },
          },
        },
      }),
    ])

    const eligible: Array<{ offerId: string; offerType: string; merchantId: string }> = []

    for (const cb of cashbacks) {
      if (this.isTypeEligible(cb.eligibleCustomerTypes, cb.merchantId, userMerchantIds, typeByMerchant)) {
        eligible.push({ offerId: cb.id, offerType: 'Cashback', merchantId: cb.merchantId })
      }
    }

    for (const ex of exclusives) {
      const isEligible =
        ex.merchantId === null
          ? ex.eligibleCustomerTypes.includes('All') || ex.eligibleCustomerTypes.includes('NonCustomer')
          : this.isTypeEligible(ex.eligibleCustomerTypes, ex.merchantId, userMerchantIds, typeByMerchant)
      if (isEligible) {
        eligible.push({ offerId: ex.id, offerType: 'Exclusive', merchantId: ex.merchantId ?? '' })
      }
    }

    for (const lp of loyaltyPrograms) {
      if (!lp.merchantId) continue
      const userType = typeByMerchant.get(lp.merchantId)
      if (!userType) continue
      const userLevel = ORDERED_CUSTOMER_TYPES[userType] ?? 0
      const hasEligibleTier = lp.LoyaltyTiers.some(
        (tier) => {
          const tierLevel = ORDERED_CUSTOMER_TYPES[tier.minCustomerType] ?? 0
          return tierLevel > 0 && tierLevel <= userLevel
        },
      )
      if (hasEligibleTier) {
        eligible.push({ offerId: lp.id, offerType: 'Loyalty', merchantId: lp.merchantId })
      }
    }

    const deleteWhere = eligible.length > 0
      ? {
          userId,
          NOT: {
            OR: eligible.map((e) => ({
              offerId: e.offerId,
              offerType: e.offerType,
            })),
          },
        }
      : { userId }

    await this.prisma.$transaction([
      this.prisma.userOfferEligibility.deleteMany({ where: deleteWhere }),
      ...eligible.map((e) =>
        this.prisma.userOfferEligibility.upsert({
          where: {
            userId_offerId_offerType: {
              userId,
              offerId: e.offerId,
              offerType: e.offerType,
            },
          },
          update: {
            merchantId: e.merchantId,
          },
          create: {
            id: `${userId}:${e.offerId}:${e.offerType}`,
            userId,
            offerId: e.offerId,
            offerType: e.offerType,
            merchantId: e.merchantId,
          },
        }),
      ),
      this.prisma.customerType.updateMany({
        where: { userId, needsRefresh: true },
        data: { needsRefresh: false },
      }),
    ])

    await this.redis.set(cacheKey(userId), JSON.stringify(eligible), 'EX', CACHE_TTL_SECONDS)
  }

  async getCachedEligibility(userId: string): Promise<EligibilityEntry[]> {
    // 1. Redis
    const cached = await this.redis.get(cacheKey(userId))
    if (cached) return JSON.parse(cached) as EligibilityEntry[]

    // 2. DB
    const rows = await this.prisma.userOfferEligibility.findMany({
      where: { userId },
      select: { offerId: true, offerType: true, merchantId: true },
    })
    if (rows.length > 0) {
      await this.redis.set(cacheKey(userId), JSON.stringify(rows), 'EX', CACHE_TTL_SECONDS)
      return rows
    }

    // 3. Cold start — compute, persist, and cache
    await this.computeAndStoreEligibility(userId)
    const fresh = await this.prisma.userOfferEligibility.findMany({
      where: { userId },
      select: { offerId: true, offerType: true, merchantId: true },
    })
    return fresh
  }

  private isTypeEligible(
    eligibleTypes: string[],
    merchantId: string,
    userMerchantIds: string[],
    typeByMerchant: Map<string, string>,
  ): boolean {
    if (eligibleTypes.includes('All')) return true
    if (eligibleTypes.includes('NonCustomer') && !userMerchantIds.includes(merchantId)) return true
    const userType = typeByMerchant.get(merchantId)
    return !!userType && eligibleTypes.includes(userType)
  }
}
