import { Injectable } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'
import { InjectQueue } from '@nestjs/bullmq'
import { Queue } from 'bullmq'
import { PrismaService } from '../prisma/prisma.service'
import { ELIGIBILITY_QUEUE } from '../queue/queue.module'
import { EligibilityJobPayload } from './eligibility.worker'

@Injectable()
export class EligibilityScheduler {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(ELIGIBILITY_QUEUE) private readonly queue: Queue<EligibilityJobPayload>,
  ) {}

  // Nightly sweep — catches any users missed by event-driven invalidation
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async sweepAllUsers(): Promise<void> {
    const rows = await this.prisma.customerType.findMany({
      distinct: ['userId'],
      select: { userId: true },
    })

    await this.queue.addBulk(
      rows.map(({ userId }) => ({
        name: 'recompute',
        data: { userId },
        opts: { jobId: `sweep:${userId}`, removeOnComplete: true },
      })),
    )
  }
}
