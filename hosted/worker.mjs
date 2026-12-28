import { WorkerEntrypoint } from 'cloudflare:workers'
import instructions from '../docs/ai/02-plan.system.txt'
import rules from '../docs/ai/TRACKING.txt'
import { createWorker } from './handler.mjs'
import { commerceSummary } from './finance.mjs'

// No public route. Only the owner dashboard binds to this named entrypoint.
export class Revenue extends WorkerEntrypoint {
  async summary() {
    return commerceSummary(this.env)
  }
}

export default createWorker({ instructions, rules })
