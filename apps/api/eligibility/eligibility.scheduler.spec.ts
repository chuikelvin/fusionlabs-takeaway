import { EligibilityScheduler } from './eligibility.scheduler'
import { ELIGIBILITY_QUEUE } from '../queue/queue.module'

type AnyScheduler = any

describe('EligibilityScheduler', () => {
  const makeScheduler = (customerTypes: { userId: string }[]) => {
    const prisma = {
      customerType: {
        findMany: jest.fn().mockResolvedValue(customerTypes),
      },
    } as any

    const queue = {
      addBulk: jest.fn().mockResolvedValue(undefined),
    } as any

    return { scheduler: new EligibilityScheduler(prisma, queue), prisma, queue }
  }

  describe('sweepUsersNeedingRefresh', () => {
    it('adds bulk jobs when there are users needing refresh', async () => {
      const { scheduler, queue } = makeScheduler([
        { userId: 'user-1' },
        { userId: 'user-2' },
      ])

      await scheduler.sweepUsersNeedingRefresh()

      expect(queue.addBulk).toHaveBeenCalledWith([
        { name: 'recompute', data: { userId: 'user-1' }, opts: { jobId: 'sweep:user-1', removeOnComplete: true } },
        { name: 'recompute', data: { userId: 'user-2' }, opts: { jobId: 'sweep:user-2', removeOnComplete: true } },
      ])
    })

    it('skips when no users need refresh', async () => {
      const { scheduler, queue } = makeScheduler([])

      await scheduler.sweepUsersNeedingRefresh()

      expect(queue.addBulk).not.toHaveBeenCalled()
    })

    it('queries distinct userIds with needsRefresh=true', async () => {
      const { scheduler, prisma } = makeScheduler([{ userId: 'user-1' }])

      await scheduler.sweepUsersNeedingRefresh()

      expect(prisma.customerType.findMany).toHaveBeenCalledWith({
        where: { needsRefresh: true },
        distinct: ['userId'],
        select: { userId: true },
      })
    })
  })
})
