# Bugasura Redesign (Mobile App)

Native iOS & Android mobile app for **Bugasura** built with **Expo (React Native + TypeScript)** and **TanStack React Query**.

## Features

- **Secure Sign-In & Setup Guide**: Authenticate directly with your Bugasura API Key (`Basic`) or OAuth Access Token (`Bearer`) stored encrypted via `expo-secure-store`, with step-by-step instructions to find your key at `my.bugasura.io/account/userprofile`—or explore immediately with built-in sample data.
- **Touch-First Kanban Board**: Switch workflow status columns with one tap, filter by Sprint / Assignee / Severity / Type / Assigned to me, search issues, pull-to-refresh, and move issues across statuses without desktop drag-and-drop.
- **Sortable List View**: Browse, sort, and quickly update issue statuses from a mobile-native card feed.
- **Full Issue Editor & Media Player**: Edit summary, description, status, severity, type, sprint, tags, and assignees; view inline image attachments in a fullscreen lightbox and play attached videos natively with `expo-av`; post, edit, and delete comments.
- **Create Issue with Assignee Picker**: Assign teammates (or tap "Assign to me") directly inside the Create Issue screen.
- **Sprints, Requirements & Team**: Manage sprint lifecycle and progress, edit requirements with threaded comments, switch teams/projects, and view member workloads.

## Quick Start

```bash
cd bugasura-redesign
npm install
npx expo start
```

Then:
- Press **`i`** to launch iOS Simulator (macOS + Xcode)
- Press **`a`** to launch Android Emulator (Android Studio)
- Or scan the QR code with **Expo Go** on your iPhone or Android device

## Project Structure

```text
bugasura-redesign/
├── App.tsx                       # Navigation shell, tabs, and modal routes
├── app.json                      # Expo iOS/Android configuration & icons
├── assets/                       # App icon, adaptive icon, splash icon
└── src/
    ├── theme/tokens.ts           # Jira/Bugasura Redesign light color palette
    ├── types/bugasura.ts         # Bugasura API domain types
    ├── lib/
    │   ├── bugasura-api.ts       # Direct HTTPS client for api.bugasura.io
    │   ├── storage.ts            # expo-secure-store credential persistence
    │   ├── sample-data.ts        # Instant demo workspace
    │   └── utils.ts              # Filtering, sorting, HTML stripping, media detection
    ├── context/WorkspaceContext.tsx # React Query cache & optimistic mutations
    ├── components/
    │   ├── UiPrimitives.tsx      # Avatars, badges, empty & loading states
    │   └── AttachmentViewer.tsx  # Image lightbox & native expo-av video player
    └── screens/
        ├── LoginScreen.tsx
        ├── BoardScreen.tsx
        ├── ListScreen.tsx
        ├── IssueDetailScreen.tsx
        ├── CreateIssueScreen.tsx
        ├── SprintsScreen.tsx
        ├── RequirementsScreen.tsx
        └── TeamScreen.tsx
```
