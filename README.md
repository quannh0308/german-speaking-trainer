# German Speaking Trainer

A web application for learning German through speaking practice, modeled after EnglishCentral. The app presents German video/audio content organized by topic, allows users to follow along with speakers, records their speech, compares pronunciation against a standard, and provides scoring with AI-powered feedback.

## Features

- **Content browsing** — Browse speaking content by topic (political, science, daily life) and difficulty level (beginner, intermediate, advanced)
- **Speaking practice with recording** — Follow along with German speakers segment-by-segment and record your own pronunciation
- **Pronunciation scoring** — AI-powered speech analysis with per-word and per-segment scoring
- **Inline translation and TTS** — Click any German word or phrase to hear its pronunciation and see its English translation
- **Follow-up exercises** — AI-generated vocabulary, fill-in-the-blank, and listening comprehension exercises after each session
- **Dual data storage** — All data stored both locally (Git-backed) and remotely (AWS), enabling easy redeployment across AWS accounts

## Prerequisites

- **Node.js 20+** (see `.nvmrc`)
- **npm** (comes with Node.js)
- **Git LFS** — `brew install git-lfs`
- **AWS CLI** — Required for deployment (`brew install awscli`)
- **AWS CDK CLI** — `npm install -g aws-cdk`

## Getting Started

```bash
# Clone the repository
git clone <repo-url>
cd GermanLearningApp

# Initialize Git LFS
git lfs install

# Install dependencies
npm install

# Verify setup (run tests)
npx vitest run
```

## Project Structure

```
GermanLearningApp/
├── packages/
│   ├── frontend/          # React SPA (Vite + TypeScript + Tailwind)
│   ├── backend/           # AWS Lambda functions (Node.js)
│   ├── infrastructure/    # AWS CDK stacks (TypeScript)
│   ├── cli/               # Data sync and content import CLI tools
│   └── shared/            # Shared TypeScript types and constants
├── data/                  # Local data store (Git-tracked, LFS for media)
│   ├── content/           # Content metadata and media files
│   ├── recordings/        # Learner speech recordings
│   ├── tts-cache/         # Cached TTS audio files
│   ├── scores/            # Session and weekly score data
│   ├── exercises/         # Generated exercises and results
│   ├── translations/      # Translation cache
│   └── config/            # User preferences and licensing config
├── package.json           # Monorepo root (npm workspaces)
├── tsconfig.json          # Root TypeScript configuration
├── vitest.config.ts       # Test framework configuration
└── .gitattributes         # Git LFS tracking rules
```

## License

Private / Personal Use
