# Fork-only features

Everything the DarkCodeYG fork adds to upstream M³ lives in this folder (but
for what has to run in the main process), so that a new upstream version can be
merged without conflicts. Upstream files only hold short calls into it: find
them all with `git grep -n "src/fork" -- src ':!src/fork'`.

| Feature                                          | Files                                                                                                                                           |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Talk title and speaker on the media window       | `TalkTitleCard.vue`, `TalkTitleRestoreButton.vue`, `AnnouncementTitleMenuItem.vue`, `talk-title.ts`, `shown-talk-title.ts`, `section-config.ts` |
| Clock, countdown and notices before the meeting  | `PreMeetingDisplay.vue`, `pre-meeting.ts`, `notice-size.ts`                                                                                     |
| Bethel speaker's visit (service talk section)    | `service-talk.ts`                                                                                                                               |
| Subtitles for videos that upstream has none for  | `local-subtitles.ts`, `subtitles.ts`, `subtitle-files.ts`, `subtitle-cues.ts`, `published-subtitles.ts`, `src-electron/main/subtitles.ts`       |
| Media language of a Mandarin congregation        | `meeting-language.ts`                                                                                                                           |
| JW logo drawn with an outdated icon font         | `stale-icon-font.ts`                                                                                                                            |
| Settings, their types and translations           | `settings.ts`, `types.ts`, `i18n/`                                                                                                              |
| What the windows send to and get from each other | `main-window.ts`, `media-window.ts`                                                                                                             |

Rules of thumb:

- Add code here, and one call to it in the upstream file.
- Translations go in `i18n/*.json`, never in upstream's `src/i18n`.
- Settings keep the names the fork has always used: profiles have them saved.
