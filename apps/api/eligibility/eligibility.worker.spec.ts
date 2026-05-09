import { EligibilityWorker } from './eligibility.worker'

describe('EligibilityWorker', () => {
  it('calls computeAndStoreEligibility with userId from job data', async () => {
    const eligibilityService = {
      computeAndStoreEligibility: jest.fn().mockResolvedValue(undefined),
    } as any

    const worker = new EligibilityWorker(eligibilityService)
    const job = { data: { userId: 'user-1' } } as any

    await worker.process(job)

    expect(eligibilityService.computeAndStoreEligibility).toHaveBeenCalledWith('user-1')
  })
})
