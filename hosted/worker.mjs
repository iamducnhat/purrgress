import instructions from '../docs/ai/02-plan.system.txt'
import rules from '../docs/ai/TRACKING.txt'
import { createWorker } from './handler.mjs'

export default createWorker({ instructions, rules })
