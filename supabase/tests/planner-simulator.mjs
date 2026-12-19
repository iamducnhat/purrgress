// Used only in QA on a disposable localhost database. There is no provider
// endpoint override in the shipping app. Every unexpected URL is a test error.
export const responseFixture = () => ({
  tasks: [
    {
      title: 'Extract the main concepts',
      description: 'List the main claims and the passages that support them.',
      output: 'Concept outline',
      check: 'Each claim points back to the book.',
      person: 0,
      goal: 1,
      period: 1,
      milestone: 0,
      needs: [],
      parts: [],
      priority: 'P1',
      effortMinutes: 40,
    },
    {
      title: 'Write notes with a worked example',
      description: 'Explain the claims in your own words and illustrate them.',
      output: 'Reading notes',
      check: 'The notes explain the key ideas and include an example.',
      person: 0,
      goal: 1,
      period: 1,
      milestone: 0,
      needs: [1],
      parts: [],
      priority: 'P1',
      effortMinutes: 60,
    },
  ],
  evidence: [{ criterion: 1, tasks: [1, 2] }],
  assumptions: [],
})
export function modelMessage(data) {
  return {
    status: 'completed',
    output: [
      {
        type: 'message',
        role: 'assistant',
        content: [{ type: 'output_text', text: JSON.stringify(data) }],
      },
    ],
  }
}
export async function simulated(url, params) {
  if (url === 'http://127.0.0.1:4788/rest/v1/rpc/tracker_v1') return fetch(url, params)
  if (url !== 'https://api.openai.com/v1/responses') throw new Error('Not a QA URL')
  return Response.json(modelMessage(responseFixture()))
}
