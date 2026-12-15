# CANopen releases

This fork publishes its own releases with `.github/workflows/canopen-release.yml`. Upstream's
`release.yml` is disabled in the fork's Actions settings and stays unchanged in the repository.

## Versions

A release is a tag `v<upstream version>-canopen.<N>` on a commit of `canopen`. The upstream version
is the one in `package.json` (the upstream release `canopen` contains); N starts at 1 for each upstream
version. `v4.3.3-canopen.2` follows `v4.3.3-canopen.1`, and after upstream 4.3.4 is merged the next
release is `v4.3.4-canopen.1`.

- Never push a tag without `-canopen.`: it would sort above every fork release of that version.
- Never move, delete or reuse a tag. A broken release is followed by the next N.
- `APP_VERSION` and `package.json` stay upstream's in the repository; the workflow writes the tag into
  both in its build checkout, so the installers and the About dialog show it.

## Making a release

- **By hand**: Actions, **CANopen release**, **Run workflow** on `canopen`. Optional notes are shown
  above the list of changes; leave the version empty to get the next N. **Dry run** builds the
  installers without creating a tag or a release.
- **By tag**: `git tag v4.3.3-canopen.2 origin/canopen && git push origin v4.3.3-canopen.2`.
- A pull request that changes the workflow or one of its scripts in `.github/scripts/`
  (`canopen_release.py`, `check_dmg.py`, `canopen_electron_builder.sh`, `canopen_create_dmg.sh`) runs
  it as a dry run.

The workflow refuses a commit that is not on `canopen` (which only takes pull requests whose required
checks passed), a tag that does not match `package.json` or already exists, and notes that fail the
banned-word check. It then builds six installers in parallel: macOS Intel and Apple silicon, Windows
x64 and arm64, Linux x64 and arm64 AppImages, named `OpenPLC_Editor_CANopen_<version>` with
upstream's platform endings (`-ARM.dmg`, `.dmg`, `-ARM64.exe`, `.exe`, `-ARM64.AppImage`,
`.AppImage`), so the update notice picks them. Each macOS job keeps only the disk image of its own architecture, checks it with
`hdiutil verify` and `.github/scripts/check_dmg.py` (trailer, data checksum, every compressed chunk)
and rebuilds it up to three times when damaged; the publish job checks the images again before it
releases them. After all six are built it creates the tag (when started by hand) and the GitHub
Release with `SHA256SUMS.txt`, the fork's commits since the previous release and a link to the
source at the tag.

The installers are unsigned. The macOS app is signed ad hoc and not notarized: users allow it once in
System Settings, Privacy and Security (**Open Anyway**). Windows shows SmartScreen (**More info**,
**Run anyway**). No `latest*.yml` is ever published: editors 4.1.0 to 4.3.2 would install it without
asking.

## Installing beside the upstream editor

The installers build the editor as **OpenPLC Editor (CANopen)**, so it installs and runs beside an
installed upstream OpenPLC Editor. `.github/scripts/canopen_electron_builder.sh` gives electron-builder
the fork's identity on the command line, and `.github/scripts/canopen_create_dmg.sh` (a copy of
`create_dmg.sh`) makes the disk images; `electron-builder.json`, `assets/installer.nsh` and
`create_dmg.sh` stay upstream's. The `OPENPLC_APP_NAME` variable of the workflow also names the app in
the About dialog, the window title and the macOS app menu.

| | Fork editor | Upstream editor |
|---|---|---|
| App id (macOS bundle id, Windows uninstall entry) | `io.github.tonihoohoo.openplceditor.canopen` | `com.autonomylogic.openplceditor` |
| App | `OpenPLC Editor (CANopen)` | `OpenPLC Editor` |
| Windows install folder | `%LOCALAPPDATA%\Programs\openplc-editor-canopen` | `%LOCALAPPDATA%\Programs\OpenPLC Editor` |
| Settings folder | `openplc-editor-canopen` | `open-plc-editor` |

The settings folder holds the recent projects, installed packages and libraries, Arduino cores and
logs. It is in `%APPDATA%` on Windows, `~/Library/Application Support` on macOS and `~/.config` on
Linux. Both editors can be open at once, and the fork's Windows installer waits only for a running
fork editor.

Releases up to v4.4.0-canopen.1 were built as `OpenPLC Editor`, with upstream's app id and settings
folder. Such an install stays after the new one is installed: uninstall it, or install the upstream
editor over it. To keep its settings, copy them once, with no editor open:

- Windows: `xcopy /E /I "%APPDATA%\open-plc-editor" "%APPDATA%\openplc-editor-canopen"`
- macOS: `cp -R ~/Library/Application\ Support/open-plc-editor ~/Library/Application\ Support/openplc-editor-canopen`
- Linux: `cp -R ~/.config/open-plc-editor ~/.config/openplc-editor-canopen`

Local builds (`npm run dev`, `npm run package`) keep upstream's name and settings folder.

## Updates

The update notice reads this fork's releases (`RELEASES_API` in `src/main/modules/updater/index.ts`),
downloads only under its `/releases/download/` (`RELEASE_DOWNLOAD_PREFIX` in `release-assets.ts`) and
links its releases page (`RELEASES_URL` in `update-service.ts`). The runtime **Change version** dialog
lists the runtime fork's tags (`TAGS_URL` in `src/middleware/shared/utils/runtime-versions.ts`). Keep
these four lines when merging an upstream release.

## One-time setup

- Default branch `canopen`, so **Run workflow** finds the workflow.
- Disable `release.yml` in the Actions settings.
- A tag ruleset on `v*`: only the owner and GitHub Actions create tags; updates and deletions blocked.

## After an upstream release

1. Sync `main` and merge it into `canopen` in its own pull request from a `sync/upstream-<version>`
   branch, keeping the four lines above. That branch name makes the CANopen UI tests run on it.
2. Disable any new release or publish workflow upstream added.
3. Release with N back at 1 on the new upstream version.
