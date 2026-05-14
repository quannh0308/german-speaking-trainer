# Testing

## Framework

- **Vitest 4.x** — test runner and assertion library
- **@testing-library/react** — React component testing
- **@testing-library/jest-dom** — DOM matchers
- **jsdom** — browser environment simulation

## Configuration

Root `vitest.config.ts`:
```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['packages/*/src/**/*.test.ts'],
  },
});
```

## Running Tests

```bash
# Run all tests
npx vitest run

# Watch mode
npx vitest

# Specific package
npx vitest run packages/backend
npx vitest run packages/cli
npx vitest run packages/frontend

# Single file
npx vitest run packages/backend/src/services/__tests__/scoring-engine.test.ts

# With coverage
npx vitest run --coverage

# Verbose output
npx vitest run --reporter=verbose
```

## Test File Conventions

- Test files: `*.test.ts` (colocated in `__tests__/` directories)
- Pattern: `packages/{pkg}/src/**/__tests__/*.test.ts`
- Exception: `packages/cli/src/utils/hash.test.ts` (colocated directly)

## Test Coverage by Package

### `packages/backend` (~30 test files)

| Area | Tests |
|------|-------|
| Handlers | content-list, content-get, content-generate, session-create, session-recording, session-analyze, scores-summary, scores-content, translate, tts, exercises-generate, exercises-get, exercises-submit, sync-worker |
| Services | scoring-engine, content-generator, audio-generator, image-generator, dual-write, score-aggregator, translation-generator |
| Utils | cors, sanitize |

### `packages/cli` (~12 test files)

| Area | Tests |
|------|-------|
| Commands | sync-push, sync-pull, import-content-validate |
| Importers | dw-importer, bundestag-importer, youtube-importer, index |
| Utils | local-store, media-download, audio-extract, transcription, thumbnail, import-store, prompt |
| Integration | sync-cycle |

### `packages/frontend` (~8 test files)

| Area | Tests |
|------|-------|
| Services | mock-api, session-recovery |
| Hooks | useKeyboardShortcuts, useSessionStateMachine |
| Components | Onboarding, SpeakingPlayer |
| Pages | SpeakingPlayer (integration) |

## Testing Local Dev Mode

The mock API (`packages/frontend/src/services/mock-api.ts`) simulates all backend endpoints:
- Reads content from `data/content/*.json`
- Returns deterministic scores (~80%) for recording analysis
- Simulates async Transcribe pattern (immediate completion after 1 poll)
- Bypasses auth (always returns mock user)

To test local mode specifically:
```bash
cd packages/frontend
VITE_API_MODE=local npx vitest run
```

## Testing Session State Machine

The `useSessionStateMachine` hook has dedicated tests covering:
- State transitions (idle → playing → paused → recording → scoring)
- Segment advancement
- Error recovery
- Session completion

```bash
npx vitest run packages/frontend/src/hooks/useSessionStateMachine.test.ts
```

## Mocking Patterns

### AWS SDK Mocking
```typescript
import { vi } from 'vitest';

vi.mock('@aws-sdk/client-dynamodb', () => ({
  DynamoDBClient: vi.fn(() => ({ send: vi.fn() })),
}));

vi.mock('@aws-sdk/lib-dynamodb', () => ({
  DynamoDBDocumentClient: { from: vi.fn(() => ({ send: mockSend })) },
  GetCommand: vi.fn(),
  PutCommand: vi.fn(),
  QueryCommand: vi.fn(),
}));
```

### Bedrock/Transcribe Mocking
```typescript
vi.mock('@aws-sdk/client-bedrock-runtime', () => ({
  BedrockRuntimeClient: vi.fn(() => ({ send: mockSend })),
  InvokeModelCommand: vi.fn(),
}));
```

### Environment Variables
```typescript
beforeEach(() => {
  process.env.CONTENT_TABLE_NAME = 'test-content';
  process.env.MEDIA_BUCKET = 'test-media';
});
```

## Writing New Tests

1. Create `__tests__/` directory next to the source file
2. Name the test file `{source-name}.test.ts`
3. Use `describe`/`it` blocks with clear descriptions
4. Mock external dependencies (AWS SDK, file system)
5. Test both success and error paths

Example:
```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('myHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 200 with valid input', async () => {
    // arrange, act, assert
  });

  it('returns 400 for invalid input', async () => {
    // ...
  });
});
```

## Unit vs Integration Tests

- **Unit tests**: Mock all external dependencies. Test single functions/handlers in isolation. Located in `__tests__/` directories.
- **Integration tests**: `packages/cli/src/__tests__/sync-cycle.test.ts` tests the full sync push/pull cycle with mocked AWS clients.

## Known Limitations

- CLI package tests mock `ora` (spinner) and `commander` which can be fragile with version updates
- Frontend tests require jsdom environment (configured globally)
- No end-to-end tests yet (would require deployed infrastructure)
- Transcribe/Polly responses are fully mocked — no contract testing against real AWS
- Dark mode tests rely on `matchMedia` mock (jsdom doesn't support it natively)
- Session recovery tests use fake timers for checkpoint intervals
