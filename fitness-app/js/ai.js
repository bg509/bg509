// Food photo -> nutrition estimate, using Claude's vision.
// The key is stored only in this browser (localStorage) and sent only to Anthropic.
const SDK_URL = 'https://esm.sh/@anthropic-ai/sdk';
const MODEL = 'claude-opus-5-5';

const MEAL_SCHEMA = {
  type: 'object',
  properties: {
    is_food: { type: 'boolean' },
    meal_name: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          grams: { type: 'number' },
          kcal: { type: 'number' },
          protein_g: { type: 'number' },
          carbs_g: { type: 'number' },
          fat_g: { type: 'number' },
        },
        required: ['name', 'grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g'],
        additionalProperties: false,
      },
    },
    confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
    tip: { type: 'string' },
  },
  required: ['is_food', 'meal_name', 'items', 'confidence', 'tip'],
  additionalProperties: false,
};

const SYSTEM = `You estimate nutrition from a photo of food for someone on a lean bulk (gaining muscle).
Identify each distinct food, estimate its portion in grams from visual cues (plate size, utensils, hands, packaging), and give calories and macros for that portion.
If you can read a nutrition label or brand, use it. When unsure about portion, assume a typical serving rather than a small one.
meal_name: a short fun name for the meal, 2-4 words.
tip: one short sentence on how this meal could better support muscle gain (more protein, add carbs before training, etc.). Keep it encouraging.
If the photo shows no food or drink, set is_food to false and leave items empty.`;

let clientPromise = null;
let clientKey = null;

async function getClient(apiKey) {
  if (!clientPromise || clientKey !== apiKey) {
    clientKey = apiKey;
    clientPromise = import(SDK_URL).then(({ default: Anthropic }) =>
      // Personal app: your own key lives in your own browser. Don't publish a build with a key baked in.
      new Anthropic({ apiKey, dangerouslyAllowBrowser: true }));
  }
  return clientPromise;
}

export async function analyzeMeal(apiKey, base64Jpeg, note = '') {
  const client = await getClient(apiKey);
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: SYSTEM,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: MEAL_SCHEMA } },
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64Jpeg } },
        { type: 'text', text: note ? `Extra info from me: ${note}` : 'What did I eat?' },
      ],
    }],
  });

  if (response.stop_reason === 'refusal') throw new Error('The AI declined to analyze this photo. Add the meal manually.');
  if (response.stop_reason === 'max_tokens') throw new Error('The AI response was cut off. Try again.');
  const text = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
  const data = JSON.parse(text);
  const sum = k => Math.round(data.items.reduce((s, i) => s + (Number(i[k]) || 0), 0));
  return {
    ...data,
    kcal: sum('kcal'), protein: sum('protein_g'), carbs: sum('carbs_g'), fat: sum('fat_g'),
  };
}

export function friendlyError(err) {
  const status = err?.status;
  if (status === 401) return 'Your API key was rejected. Check it in Me > Settings.';
  if (status === 429) return 'Too many requests right now. Wait a minute and try again.';
  if (status === 400 && /credit/i.test(err.message || '')) return 'Your Anthropic account is out of credits.';
  if (err?.name === 'TypeError' && /fetch|import/i.test(err.message || '')) return 'No connection to the AI. Check your internet, or add the meal manually.';
  return err?.message || 'Something went wrong.';
}
