import { Field, InputType, ObjectType, Float, ID } from '@nestjs/graphql'

@InputType()
export class CashbackPercentageInput {
  @Field(() => Float, { nullable: true })
  min?: number

  @Field(() => Float, { nullable: true })
  max?: number
}

@InputType()
export class OffersInput {
  @Field({ nullable: true })
  search?: string

  @Field({ nullable: true })
  category?: string

  @Field(() => CashbackPercentageInput, { nullable: true })
  percentage?: CashbackPercentageInput

  @Field(() => Float, { nullable: true, defaultValue: 1 })
  page?: number

  @Field(() => Float, { nullable: true, defaultValue: 20 })
  limit?: number
}

@ObjectType()
export class ReviewDto {
  @Field(() => ID)
  id!: string

  @Field()
  status!: string
}

@ObjectType()
export class CashbackTierDto {
  @Field(() => ID)
  id!: string

  @Field()
  name!: string

  @Field(() => Float)
  percentage!: number
}

@ObjectType()
export class CashbackConfigurationDto {
  @Field(() => ID)
  id!: string

  @Field()
  name!: string

  @Field({ nullable: true })
  startDate?: Date

  @Field({ nullable: true })
  endDate?: Date

  @Field(() => [String])
  eligibleCustomerTypes!: string[]

  @Field(() => [CashbackTierDto])
  CashbackConfigurationTiers!: CashbackTierDto[]
}

@ObjectType()
export class ExclusiveOfferDto {
  @Field(() => ID)
  id!: string

  @Field()
  name!: string

  @Field()
  description!: string

  @Field()
  startDate!: Date

  @Field()
  endDate!: Date

  @Field(() => [String])
  eligibleCustomerTypes!: string[]
}

@ObjectType()
export class LoyaltyTierDto {
  @Field(() => ID)
  id!: string

  @Field()
  name!: string

  @Field()
  minCustomerType!: string
}

@ObjectType()
export class LoyaltyRewardDto {
  @Field(() => ID)
  id!: string

  @Field()
  name!: string
}

@ObjectType()
export class LoyaltyProgramDto {
  @Field(() => ID)
  id!: string

  @Field()
  name!: string

  @Field(() => [LoyaltyTierDto])
  LoyaltyTiers!: LoyaltyTierDto[]

  @Field(() => [LoyaltyRewardDto])
  MerchantLoyaltyRewards!: LoyaltyRewardDto[]
}

@ObjectType()
export class MerchantDto {
  @Field(() => ID)
  id!: string

  @Field()
  businessName!: string

  @Field()
  category!: string

  @Field(() => LoyaltyProgramDto, { nullable: true })
  LoyaltyProgram?: LoyaltyProgramDto
}

@ObjectType()
export class OutletDto {
  @Field(() => ID)
  id!: string

  @Field()
  name!: string

  @Field({ nullable: true })
  description?: string

  @Field(() => MerchantDto)
  Merchant!: MerchantDto

  @Field(() => [CashbackConfigurationDto])
  CashbackConfigurations!: CashbackConfigurationDto[]

  @Field(() => [ExclusiveOfferDto])
  ExclusiveOffers!: ExclusiveOfferDto[]
}

@ObjectType()
export class OffersResult {
  @Field(() => [OutletDto])
  outlets!: OutletDto[]

  @Field()
  total!: number

  @Field()
  page!: number

  @Field()
  limit!: number
}
