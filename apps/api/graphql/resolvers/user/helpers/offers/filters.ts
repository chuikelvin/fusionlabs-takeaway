import { Prisma } from '@prisma/client'
import { PrismaService } from '../../../../../prisma/prisma.service'

export const ORDERED_CUSTOMER_TYPES: Record<string, number> = {
  NonCustomer: 0,
  New: 1,
  Infrequent: 2,
  Occasional: 3,
  Regular: 4,
  Vip: 5,
}

export interface CashbackPercentageFilters {
  min?: number
  max?: number
}

export interface BuildOfferFiltersArgs {
  prisma: PrismaService
  now: Date
  search?: string | null
  category?: string | null
  percentage?: CashbackPercentageFilters | null
  cashbackEligibility: NonNullable<Prisma.CashbackConfigurationWhereInput['OR']>
  exclusiveOfferEligibility: NonNullable<Prisma.ExclusiveOfferWhereInput['OR']>
  loyaltyProgramEligibility: NonNullable<Prisma.LoyaltyProgramWhereInput['OR']>
}

function buildPercentageFilters(
  percentage: CashbackPercentageFilters,
): Prisma.CashbackConfigurationTierWhereInput {
  const filters: Prisma.CashbackConfigurationTierWhereInput = {}
  if (percentage.min !== undefined) {
    filters.percentage = { ...((filters.percentage as object) ?? {}), gte: percentage.min }
  }
  if (percentage.max !== undefined) {
    filters.percentage = { ...((filters.percentage as object) ?? {}), lte: percentage.max }
  }
  return filters
}

const buildCashbackConditions = (
  now: Date,
  prisma: PrismaService,
  percentage: CashbackPercentageFilters | null | undefined,
  eligibilityConditions: NonNullable<Prisma.CashbackConfigurationWhereInput['OR']>,
): Prisma.CashbackConfigurationWhereInput => ({
  isActive: true,
  deletedAt: null,
  usedCashbackBudget: { lt: prisma.cashbackConfiguration.fields.netCashbackBudget },
  Review: { status: 'Approved' },
  AND: [
    {
      OR: [
        { AND: [{ startDate: null }, { endDate: null }] },
        { AND: [{ startDate: { lte: now } }, { endDate: { gte: now } }] },
      ],
    },
    { OR: eligibilityConditions },
  ],
  CashbackConfigurationTiers: {
    some: {
      deletedAt: null,
      isActive: true,
      Review: { status: 'Approved' },
      ...(percentage && buildPercentageFilters(percentage)),
    },
  },
})

const buildExclusiveOfferConditions = (
  now: Date,
  prisma: PrismaService,
  eligibilityConditions: NonNullable<Prisma.ExclusiveOfferWhereInput['OR']>,
): Prisma.ExclusiveOfferWhereInput => ({
  isActive: true,
  startDate: { lte: now },
  endDate: { gte: now },
  usedOfferBudget: { lt: prisma.exclusiveOffer.fields.netOfferBudget },
  OR: eligibilityConditions,
  Review: { status: 'Approved' },
})

const buildLoyaltyConditions = (
  prisma: PrismaService,
  eligibilityConditions: NonNullable<Prisma.LoyaltyProgramWhereInput['OR']>,
): Prisma.LoyaltyProgramWhereInput => ({
  isActive: true,
  OR: eligibilityConditions,
  pointsUsedInPeriod: { lt: prisma.loyaltyProgram.fields.pointsIssuedLimit },
  Review: { status: 'Approved' },
  LoyaltyTiers: {
    some: { isActive: true, deletedAt: null, Review: { status: 'Approved' } },
  },
  MerchantLoyaltyRewards: {
    some: { isActive: true, Review: { status: 'Approved' } },
  },
})

export const buildOfferFilters = ({
  prisma,
  now,
  search,
  category,
  percentage,
  cashbackEligibility,
  exclusiveOfferEligibility,
  loyaltyProgramEligibility,
}: BuildOfferFiltersArgs): Prisma.OutletWhereInput => ({
  isActive: true,
  Review: { status: 'Approved' },
  Merchant: {
    status: 'Active',
    ...(category && { category }),
    ...(search && {
      businessName: { contains: search, mode: 'insensitive' },
    }),
  },
  PaybillOrTills: {
    some: { isActive: true, deletedAt: null, Review: { status: 'Approved' } },
  },
  ...(search && {
    OR: [
      { name: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
    ],
  }),
  OR: [
    // Cashback offers with nested conditions
    {
      CashbackConfigurations: {
        some: buildCashbackConditions(now, prisma, percentage, cashbackEligibility),
      },
    },
    // Exclusive offers with nested conditions
    {
      ExclusiveOffers: {
        some: buildExclusiveOfferConditions(now, prisma, exclusiveOfferEligibility),
      },
    },
    // Loyalty programs with nested conditions
    {
      Merchant: {
        LoyaltyProgram: {
          ...buildLoyaltyConditions(prisma, loyaltyProgramEligibility),
        },
      },
    },
  ],
})

export interface BuildOfferFiltersFromIdsArgs {
  prisma: PrismaService
  now: Date
  search?: string | null
  category?: string | null
  percentage?: CashbackPercentageFilters | null
  cashbackIds: string[]
  exclusiveIds: string[]
  loyaltyIds: string[]
}

export const buildOfferFiltersFromIds = ({
  prisma,
  now,
  search,
  category,
  percentage,
  cashbackIds,
  exclusiveIds,
  loyaltyIds,
}: BuildOfferFiltersFromIdsArgs): Prisma.OutletWhereInput => {
  const offerTypeConditions: Prisma.OutletWhereInput[] = [
    ...(cashbackIds.length > 0
      ? [{
          CashbackConfigurations: {
            some: {
              id: { in: cashbackIds },
              isActive: true,
              deletedAt: null,
              usedCashbackBudget: { lt: prisma.cashbackConfiguration.fields.netCashbackBudget },
              Review: { status: 'Approved' },
              AND: [
                {
                  OR: [
                    { AND: [{ startDate: null }, { endDate: null }] },
                    { AND: [{ startDate: { lte: now } }, { endDate: { gte: now } }] },
                  ],
                },
              ],
              CashbackConfigurationTiers: {
                some: {
                  deletedAt: null,
                  isActive: true,
                  Review: { status: 'Approved' },
                  ...(percentage && buildPercentageFilters(percentage)),
                },
              },
            },
          },
        }]
      : []),
    ...(exclusiveIds.length > 0
      ? [{
          ExclusiveOffers: {
            some: {
              id: { in: exclusiveIds },
              isActive: true,
              startDate: { lte: now },
              endDate: { gte: now },
              usedOfferBudget: { lt: prisma.exclusiveOffer.fields.netOfferBudget },
              Review: { status: 'Approved' },
            },
          },
        }]
      : []),
    ...(loyaltyIds.length > 0
      ? [{
          Merchant: {
            LoyaltyProgram: {
              id: { in: loyaltyIds },
              isActive: true,
              pointsUsedInPeriod: { lt: prisma.loyaltyProgram.fields.pointsIssuedLimit },
              Review: { status: 'Approved' },
              LoyaltyTiers: {
                some: { isActive: true, deletedAt: null, Review: { status: 'Approved' } },
              },
              MerchantLoyaltyRewards: {
                some: { isActive: true, Review: { status: 'Approved' } },
              },
            },
          },
        }]
      : []),
  ]

  const baseWhere: Prisma.OutletWhereInput = {
    isActive: true,
    Review: { status: 'Approved' },
    Merchant: {
      status: 'Active',
      ...(category && { category }),
      ...(search && { businessName: { contains: search, mode: 'insensitive' } }),
    },
    PaybillOrTills: {
      some: { isActive: true, deletedAt: null, Review: { status: 'Approved' } },
    },
  }

  if (offerTypeConditions.length === 0) return { ...baseWhere, id: { in: [] } }

  if (search) {
    return {
      ...baseWhere,
      AND: [
        {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
          ],
        },
        { OR: offerTypeConditions },
      ],
    }
  }

  return { ...baseWhere, OR: offerTypeConditions }
}

export const buildOfferEligibilityConditions = async ({
  prisma,
  authSession,
}: {
  prisma: PrismaService
  authSession: { userId: string }
}): Promise<{
  cashbackEligibility: NonNullable<Prisma.CashbackConfigurationWhereInput['OR']>
  exclusiveOfferEligibility: NonNullable<Prisma.ExclusiveOfferWhereInput['OR']>
  loyaltyProgramEligibility: NonNullable<Prisma.LoyaltyProgramWhereInput['OR']>
}> => {
  const userMerchantTypes = await prisma.customerType.findMany({
    where: { userId: authSession.userId },
    select: { merchantId: true, type: true },
  })

  const userMerchantIds = userMerchantTypes.map((ct) => ct.merchantId)

  const cashbackEligibility: NonNullable<Prisma.CashbackConfigurationWhereInput['OR']> = [
    { eligibleCustomerTypes: { has: 'All' } },
    { eligibleCustomerTypes: { has: 'NonCustomer' }, merchantId: { notIn: userMerchantIds } },
    ...userMerchantTypes.map(({ merchantId, type }) => ({
      merchantId,
      eligibleCustomerTypes: { has: type },
    })),
  ]

  const exclusiveOfferEligibility: NonNullable<Prisma.ExclusiveOfferWhereInput['OR']> = [
    { eligibleCustomerTypes: { has: 'All' } },
    { eligibleCustomerTypes: { has: 'NonCustomer' }, merchantId: { notIn: userMerchantIds } },
    ...userMerchantTypes.map(({ merchantId, type }) => ({
      merchantId,
      eligibleCustomerTypes: { has: type },
    })),
  ]

  const loyaltyProgramEligibility: NonNullable<Prisma.LoyaltyProgramWhereInput['OR']> =
    userMerchantTypes.map(({ merchantId, type }) => {
      const userLevel = ORDERED_CUSTOMER_TYPES[type] ?? 0
      const eligibleTierTypes = Object.entries(ORDERED_CUSTOMER_TYPES)
        .filter(([, level]) => level <= userLevel && level > 0)
        .map(([tierType]) => tierType)

      return {
        merchantId,
        LoyaltyTiers: {
          some: {
            isActive: true,
            deletedAt: null,
            minCustomerType: { in: eligibleTierTypes },
            Review: { status: 'Approved' },
          },
        },
      }
    })

  return { cashbackEligibility, exclusiveOfferEligibility, loyaltyProgramEligibility }
}
