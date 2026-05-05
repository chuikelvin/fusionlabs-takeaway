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
