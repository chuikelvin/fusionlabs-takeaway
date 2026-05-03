import { Resolver, Query, Args, Context } from '@nestjs/graphql'
import { PrismaService } from '../../../prisma/prisma.service'
import {
  buildOfferEligibilityConditions,
  buildOfferFilters,
} from './helpers/offers/filters'
import { OffersInput, OffersResult } from './helpers/offers/types'

@Resolver()
export class OffersResolver {
  constructor(private readonly prisma: PrismaService) {}

  @Query(() => OffersResult)
  async offers(
    @Args('input', { nullable: true }) input: OffersInput = {},
    @Context() ctx: { userId: string },
  ): Promise<OffersResult> {
    const now = new Date()
    const { search, category, percentage } = input

    // Step 1: Fetch the authenticated user's customer types and build eligibility conditions
    const { cashbackEligibility, exclusiveOfferEligibility, loyaltyProgramEligibility } =
      await buildOfferEligibilityConditions({
        prisma: this.prisma,
        authSession: { userId: ctx.userId },
      })

    // Step 2: Build the full where clause and execute the query
    const where = buildOfferFilters({
      prisma: this.prisma,
      now,
      search,
      category,
      percentage,
      cashbackEligibility,
      exclusiveOfferEligibility,
      loyaltyProgramEligibility,
    })

    const [outlets, total] = await Promise.all([
      this.prisma.outlet.findMany({
        where,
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

    return { outlets: outlets as any, total }
  }
}
