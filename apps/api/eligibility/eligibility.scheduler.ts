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

  // Nightly sweep — only process users with needsRefresh=true
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async sweepUsersNeedingRefresh(): Promise<void> {
    const rows = await this.prisma.customerType.findMany({
      where: { needsRefresh: true },
      distinct: ['userId'],
      select: { userId: true },
    })

    if (rows.length === 0) return

    await this.queue.addBulk(
      rows.map(({ userId }) => ({
        name: 'recompute',
        data: { userId },
        opts: { jobId: `sweep:${userId}`, removeOnComplete: true },
      })),
    )
  }
}
