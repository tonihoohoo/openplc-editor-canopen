import { pickInstaller, RELEASE_DOWNLOAD_PREFIX, type ReleaseAsset } from '../release-assets'

/** The installer names the CANopen release workflow publishes. */
const ASSETS: ReleaseAsset[] = [
  'OpenPLC_Editor_CANopen_4.4.1-canopen.2-ARM64.AppImage',
  'OpenPLC_Editor_CANopen_4.4.1-canopen.2.AppImage',
  'OpenPLC_Editor_CANopen_4.4.1-canopen.2-ARM64.exe',
  'OpenPLC_Editor_CANopen_4.4.1-canopen.2.exe',
  'OpenPLC_Editor_CANopen_4.4.1-canopen.2-ARM.dmg',
  'OpenPLC_Editor_CANopen_4.4.1-canopen.2.dmg',
].map((name) => ({ name, url: `${RELEASE_DOWNLOAD_PREFIX}v4.4.1-canopen.2/${name}`, size: 1, digest: undefined }))

describe('pickInstaller with the fork installer names', () => {
  it.each([
    ['win32', 'x64', 'OpenPLC_Editor_CANopen_4.4.1-canopen.2.exe'],
    ['win32', 'arm64', 'OpenPLC_Editor_CANopen_4.4.1-canopen.2-ARM64.exe'],
    ['darwin', 'x64', 'OpenPLC_Editor_CANopen_4.4.1-canopen.2.dmg'],
    ['darwin', 'arm64', 'OpenPLC_Editor_CANopen_4.4.1-canopen.2-ARM.dmg'],
    ['linux', 'x64', 'OpenPLC_Editor_CANopen_4.4.1-canopen.2.AppImage'],
    ['linux', 'arm64', 'OpenPLC_Editor_CANopen_4.4.1-canopen.2-ARM64.AppImage'],
  ] as const)('%s %s gets %s', (platform, arch, name) => {
    expect(pickInstaller(ASSETS, platform, arch)?.name).toBe(name)
  })
})
