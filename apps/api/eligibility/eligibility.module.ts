import { Module } from '@nestjs/common'
import { BullModule } from '@nestjs/bullmq'
import { EligibilityService } from './eligibility.service'
import { EligibilityWorker } from './eligibility.worker'
import { EligibilityScheduler } from './eligibility.scheduler'
import { ELIGIBILITY_QUEUE } from '../queue/queue.module'

@Module({
  imports: [BullModule.registerQueue({ name: ELIGIBILITY_QUEUE })],
  providers: [EligibilityService, EligibilityWorker, EligibilityScheduler],
  exports: [EligibilityService],
})
export class EligibilityModule {}
