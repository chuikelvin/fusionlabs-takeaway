/**
 * Simulates a customer type upgrade and enqueues a BullMQ eligibility
 * recompute job. Use this to manually verify the invalidation flow end to end.
 *
 * Usage:
 *   npx ts-node --compiler-options '{"module":"CommonJS"}' scripts/simulate-customer-upgrade.ts
 *
 * Optional env overrides:
 *   USER_ID=<id>         default: user-kelvin-0703719594
 *   MERCHANT_ID=<id>     default: merchant-kfc
 *   NEW_TYPE=<type>      default: Regular  (New | Regular | Vip)
 */

import { PrismaClient } from '@prisma/client'
import { Queue } from 'bullmq'

const USER_ID    = process.env.USER_ID     ?? 'user-kelvin-0703719594'
const MERCHANT_ID = process.env.MERCHANT_ID ?? 'merchant-kfc'
const NEW_TYPE   = process.env.NEW_TYPE    ?? 'Regular'

const ELIGIBILITY_QUEUE = 'eligibility'

async function main() {
  const prisma = new PrismaClient()
  const queue  = new Queue(ELIGIBILITY_QUEUE, {
    connection: {
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
    },
  })

  try {
    // 1. Show current type
    const before = await prisma.customerType.findFirst({
      where: { userId: USER_ID, merchantId: MERCHANT_ID },
      select: { id: true, type: true },
    })

    if (!before) {
      console.error(`No CustomerType found for userId=${USER_ID} merchantId=${MERCHANT_ID}`)
      process.exit(1)
    }

    console.log(`Before: userId=${USER_ID} merchantId=${MERCHANT_ID} type=${before.type}`)

    // 2. Apply the upgrade
    await prisma.customerType.update({
      where: { id: before.id },
      data: { type: NEW_TYPE },
    })

    console.log(`After:  userId=${USER_ID} merchantId=${MERCHANT_ID} type=${NEW_TYPE}`)

    // 3. Enqueue recompute job
    await queue.add(
      'recompute',
      { userId: USER_ID },
      { jobId: `manual:${USER_ID}`, removeOnComplete: true },
    )

    console.log(`Job enqueued on queue "${ELIGIBILITY_QUEUE}" for userId=${USER_ID}`)
    console.log('The worker will recompute eligibility and refresh the Redis cache.')
  } finally {
    await prisma.$disconnect()
    await queue.close()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
