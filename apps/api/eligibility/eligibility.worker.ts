import { Processor, WorkerHost } from '@nestjs/bullmq'
import { Job } from 'bullmq'
import { EligibilityService } from './eligibility.service'
import { ELIGIBILITY_QUEUE } from '../queue/queue.module'

export interface EligibilityJobPayload {
  userId: string
}

@Processor(ELIGIBILITY_QUEUE)
export class EligibilityWorker extends WorkerHost {
  constructor(private readonly eligibilityService: EligibilityService) {
    super()
  }

  async process(job: Job<EligibilityJobPayload>): Promise<void> {
    await this.eligibilityService.computeAndStoreEligibility(job.data.userId)
  }
}
