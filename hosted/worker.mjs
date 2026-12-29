import instructions from '../docs/ai/02-plan.system.txt'
import rules from '../docs/ai/TRACKING.txt'
import { createWorker } from './handler.mjs'

// Self-hosting needs no paid integration. Optional adapters are selected by
// a separate server entry point, never by a request or a browser setting.
export default createWorker({ instructions, rules })
