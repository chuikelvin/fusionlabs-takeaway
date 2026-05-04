import { Resolver, Query, Args, Context } from '@nestjs/graphql'
import { UnauthorizedException } from '@nestjs/common'
import { PrismaService } from '../../../prisma/prisma.service'
import { EligibilityService } from '../../../eligibility/eligibility.service'
import { buildOfferFiltersFromIds } from './helpers/offers/filters'
import { OffersInput, OffersResult } from './helpers/offers/types'

@Resolver()
export class OffersResolver {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eligibility: EligibilityService,
  ) {}

  @Query(() => OffersResult)
  async offers(
    @Args('input', { nullable: true }) input: OffersInput = {},
    @Context() ctx: { userId: string },
  ): Promise<OffersResult> {
    if (!ctx.userId) throw new UnauthorizedException('x-user-id header is required')

    const now = new Date()
    const { search, category, percentage, page = 1, limit = 20 } = input

    const entries = await this.eligibility.getCachedEligibility(ctx.userId)

    const cashbackIds = entries.filter((e) => e.offerType === 'Cashback').map((e) => e.offerId)
    const exclusiveIds = entries.filter((e) => e.offerType === 'Exclusive').map((e) => e.offerId)
    const loyaltyIds = entries.filter((e) => e.offerType === 'Loyalty').map((e) => e.offerId)

    const where = buildOfferFiltersFromIds({
      prisma: this.prisma,
      now,
      search,
      category,
      percentage,
      cashbackIds,
      exclusiveIds,
      loyaltyIds,
    })

    const [outlets, total] = await Promise.all([
      this.prisma.outlet.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          Merchant: {
            include: {
              LoyaltyProgram: {
                include: {
                  LoyaltyTiers: {
                    where: { isActive: true, deletedAt: null, Review: { status: 'Approved' } },
                  },
                  MerchantLoyaltyRewards: {
                    where: { isActive: true, Review: { status: 'Approved' } },
                  },
                },
              },
            },
          },
          CashbackConfigurations: {
            where: { isActive: true, deletedAt: null },
            include: {
              CashbackConfigurationTiers: {
                where: { isActive: true, deletedAt: null },
              },
            },
          },
          ExclusiveOffers: {
            where: { isActive: true, deletedAt: null },
          },
        },
      }),
      this.prisma.outlet.count({ where }),
    ])

    return { outlets: outlets as any, total, page, limit }
  }
}
