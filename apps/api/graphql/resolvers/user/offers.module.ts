import { Module } from '@nestjs/common'
import { OffersResolver } from './offers'
import { EligibilityModule } from '../../../eligibility/eligibility.module'

@Module({
  imports: [EligibilityModule],
  providers: [OffersResolver],
})
export class OffersModule {}
