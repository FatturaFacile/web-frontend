import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SEEDER = join(
  'database',
  'seeders',
  'Translations',
  'AiOrchestratorUiFrontendTranslations.php',
);

const CAPABILITIES = [
  'ChatCopilot',
  'DocumentVisionOcr',
  'TextEmbeddingsRag',
  'CodeAndFormulaGeneration',
  'AnomalyClassification',
];
const PROVIDERS = [
  'GoogleGemini',
  'OpenAi',
  'GitHubCopilotModels',
  'AnthropicClaude',
  'LocalOllama',
  'LocalVllm',
];
const MODES = ['CloudAllowed', 'EuChRegionOnly', 'StrictLocalOnPremiseOnly'];
const ISSUES = [
  'model',
  'primaryResidency',
  'primaryRegionalEndpoint',
  'primaryKey',
  'fallbackResidency',
  'fallbackRegionalEndpoint',
  'fallbackKey',
];
const TARGETS = ['primary', 'fallback'];
const CONNECTIVITY_CODES = [
  'unreachable',
  'timeout',
  'unauthorized',
  'model_not_found',
  'http_error',
  'api_key_required',
];

/** The sources of the feature (the specs carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys the code builds from a value of an enumeration. */
function derivedKeys(): string[] {
  return [
    ...CAPABILITIES.flatMap((value) => [
      `AI_ORCH.V.capability.${value}`,
      `AI_ORCH.UI.capability.help.${value}`,
    ]),
    ...PROVIDERS.map((value) => `AI_ORCH.V.provider.${value}`),
    ...MODES.flatMap((value) => [
      `AI_ORCH.V.mode.${value}`,
      `AI_ORCH.UI.sovereignty.help.${value}`,
      `AI_ORCH.UI.sovereignty.level.${value}`,
    ]),
    ...ISSUES.map((value) => `AI_ORCH.UI.issue.${value}`),
    ...TARGETS.map((value) => `AI_ORCH.UI.route.${value}`),
    ...CONNECTIVITY_CODES.map((value) => `AI_ORCH.ERR.${value}`),
  ];
}

/** Keys that only start a family: they are completed by a value at runtime. */
const FAMILY_PREFIXES = [
  'AI_ORCH.V.capability.',
  'AI_ORCH.V.provider.',
  'AI_ORCH.V.mode.',
  'AI_ORCH.UI.capability.help.',
  'AI_ORCH.UI.sovereignty.help.',
  'AI_ORCH.UI.sovereignty.level.',
  'AI_ORCH.UI.issue.',
  'AI_ORCH.UI.route.',
  'AI_ORCH.ERR.',
];

function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../settings/settings.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/AI_ORCH\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter(
    (key) => !FAMILY_PREFIXES.some((prefix) => key + '.' === prefix || key === prefix),
  );
}

function requiredKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

describe('AI control plane translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(60);
    expect(requiredKeys()).toContain('AI_ORCH.NAV');
    expect(requiredKeys()).toContain('AI_ORCH.UI.toast.policySaved');
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  for (const language of SEEDED_LANGUAGES) {
    it.skipIf(!hasSeededDictionaries)(`has every key in the seeded ${language} dictionary`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = requiredKeys().filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );

      expect(missing).toEqual([]);
    });
  }

  const apiRoot = process.env['API_ROOT'] ?? resolve(process.cwd(), '..', 'web-api');
  const seederPath = resolve(apiRoot, SEEDER);

  it.skipIf(!existsSync(seederPath))(
    'has all four locales for every key in the seeder file',
    () => {
      const entries = new Map<string, string[]>();
      for (const line of readFileSync(seederPath, 'utf8').split(/\r?\n/)) {
        const match = /^\s*'([A-Za-z0-9_.]+)' => \[(.*)\],\s*$/.exec(line);
        if (match) {
          entries.set(
            match[1],
            match[2].split(/',\s*'/).map((text) => text.replace(/^'|'$/g, '')),
          );
        }
      }

      const incomplete = [...entries]
        .filter(([, texts]) => texts.length !== 4 || texts.some((text) => text.trim() === ''))
        .map(([key]) => key);
      const missing = requiredKeys().filter((key) => !entries.has(key));

      expect(incomplete).toEqual([]);
      expect(missing).toEqual([]);
    },
  );
});
