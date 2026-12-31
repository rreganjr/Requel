//
// guide-ai.mjs — a stand-in for an AI model, for the user guide's screenshots (#683).
//
// guide-screenshots.mjs starts it. It is a small server with the API that Ollama and OpenAI have, and
// it gives the same answers every time, so the pages that need a model look the same on every run and
// nothing is sent anywhere. It knows one document, below. To anything else it answers "nothing found".
//
import { createServer } from 'node:http';

/** The document the script imports into the sample project. */
export const DOCUMENT = {
  title: 'Change notifications',
  text: `# Change notifications

People stop following a project when they have to look for what changed.

Requel sends each follower one summary a day of what changed in the items they follow. A change that raises an issue which must be resolved is sent right away.

A follower is a stakeholder who wants to hear about changes to an item.

To follow an item, a project user opens it and chooses Follow. The system lists it under the items they follow.
`,
};

const candidate = (type, name, text, sourceExcerpt, more = {}) => ({
  type, name, text, sourceExcerpt, storyType: null, primaryActor: null, steps: [], actors: [], goals: [], ...more,
});

const FOUND = {
  warnings: [],
  candidates: [
    // The sample project has this goal, so it is shown as an update.
    candidate('Goal', 'Notification of Project Changes',
      'Each follower gets one summary a day of what changed in the items they follow.',
      'Requel sends each follower one summary a day of what changed in the items they follow.'),
    candidate('Goal', 'Tell people at once about blocking issues',
      'A change that raises an issue which must be resolved is sent right away, not in the daily summary.',
      'A change that raises an issue which must be resolved is sent right away.'),
    candidate('Actor', 'Follower', 'A stakeholder who wants to hear about changes to an item.',
      'A follower is a stakeholder who wants to hear about changes to an item.'),
    candidate('UseCase', 'Follow an item', 'A project user follows an item, to hear when it changes.',
      'To follow an item, a project user opens it and chooses Follow.', {
        primaryActor: 'Project User',
        goals: ['Notification of Project Changes'],
        steps: [
          { actorRole: 'PRIMARY', name: 'opens the item' },
          { actorRole: 'PRIMARY', name: 'chooses Follow' },
          { actorRole: 'SYSTEM', name: 'lists the item under the ones they follow' },
        ],
      }),
    // Its words aren't in the document, so the review flags it.
    candidate('GlossaryTerm', 'Digest', 'The daily summary of changes that a follower gets.',
      'The daily summary is called the digest.'),
  ],
};

const NOTHING = { summary: 'Nothing to report.', findings: [], candidates: [], warnings: [] };

/** Starts the server on `port` and resolves once it listens. */
export function startGuideAi(port) {
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const answer = body.includes('storyType') && body.includes(DOCUMENT.title) ? FOUND : NOTHING;
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({
      id: 'guide', object: 'chat.completion', created: 0, model: 'guide',
      choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(answer) } }],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    }));
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => resolve(server));
  });
}
