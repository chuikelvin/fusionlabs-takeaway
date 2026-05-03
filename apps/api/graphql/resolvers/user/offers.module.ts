import { Module } from '@nestjs/common'
import { OffersResolver } from './offers'

@Module({
  providers: [OffersResolver],
})
export class OffersModule {}
