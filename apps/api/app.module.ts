import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { GraphQLModule } from '@nestjs/graphql'
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo'
import { ScheduleModule } from '@nestjs/schedule'
import { join } from 'path'
import { PrismaModule } from './prisma/prisma.module'
import { OffersModule } from './graphql/resolvers/user/offers.module'
import { RedisModule } from './redis/redis.module'
import { QueueModule } from './queue/queue.module'
import { EligibilityModule } from './eligibility/eligibility.module'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: join(process.cwd(), 'schema.gql'),
      sortSchema: true,
      context: ({ req }: { req: { headers: Record<string, string> } }) => ({
        userId: req.headers['x-user-id'],
      }),
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    RedisModule,
    QueueModule,
    EligibilityModule,
    OffersModule,
  ],
})
export class AppModule {}
