import { Module } from '@nestjs/common'
import { GraphQLModule } from '@nestjs/graphql'
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo'
import { join } from 'path'
import { PrismaModule } from './prisma/prisma.module'
import { OffersModule } from './graphql/resolvers/user/offers.module'

@Module({
  imports: [
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: join(process.cwd(), 'schema.gql'),
      sortSchema: true,
      context: ({ req }: { req: { headers: Record<string, string> } }) => ({
        userId: req.headers['x-user-id'],
      }),
    }),
    PrismaModule,
    OffersModule,
  ],
})
export class AppModule {}
