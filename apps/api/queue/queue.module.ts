import { Module } from '@nestjs/common'
import { BullModule } from '@nestjs/bullmq'

export const ELIGIBILITY_QUEUE = 'eligibility'

@Module({
  imports: [
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST ?? 'localhost',
        port: Number(process.env.REDIS_PORT ?? 6379),
      },
    }),
    BullModule.registerQueue({ name: ELIGIBILITY_QUEUE }),
  ],
  exports: [BullModule],
})
export class QueueModule {}
