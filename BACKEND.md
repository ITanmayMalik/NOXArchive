# Replacing the backend

The Android app talks to its backend through the contracts below. Firebase is one
implementation of them. To switch, write new implementations and change the bindings and
factories in `app/src/main/kotlin/com/tldr/workspace/core/backend/Backend.kt`.

| Contract | What it does | Firebase class today |
|---|---|---|
| `AuthRepository`, `AuthenticatorChallenge`, `AuthenticatorEnrollment` | Sign-in, verification, two-factor | `FirebaseAuthRepository` |
| `RemoteWorkspace` | Stores one account's workspace document and attachments | `FirestoreWorkspaceSync` |
| `AccountPlanRepository` | The account's plan | `FirebaseAccountPlanRepository` |
| `ChatRepository` | Project chats, direct messages, members, invitations | `FirebaseChatRepository` |
| `SharedWorkRepository` | Work shared with members | `FirebaseSharedWorkRepository` |
| `ProjectAccessRepository` | Closing shared projects | `FirebaseProjectAccessRepository` |
| `UsernameRepository` | Unique usernames | `FirebaseUsernameRepository` |
| `ProfilePhotoRepository` | Profile photo | `FirebaseProfilePhotoRepository` |
| `CalendarSubscription` | Publishing subscribable calendars | `FirebaseCalendarSubscription` |
| `RepositorySource` | A project's GitHub activity | none yet (`UnconnectedRepositorySource`) |

Projects, work items, epics, custom types, documents and spreadsheets all live in the
workspace document, so a new `RemoteWorkspace` carries them without further changes.

## Still tied to Firebase

These need attention during a switch:

- `AuthModel` and `WorkspaceModel` recognise Firebase exception types to choose error messages.
- `Backends.userId()` reads the Firebase user.
- `FirebaseChatRepository` uses the Firebase project-access and plan classes directly, so
  replace those three together.
- `build.gradle.kts` and `google-services.json` pull in the Firebase SDK.
- The website has no equivalent seam. Its Firebase code is mainly in `web/dist/features/cloud/`,
  `web/dist/features/social/social-service.js` and `web/dist/features/calendar-transfer.js`.
