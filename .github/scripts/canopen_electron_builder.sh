#!/usr/bin/env bash
# Runs electron-builder with this fork's app identity, so the fork editor installs and runs beside
# the upstream editor (docs/canopen-releases.md). Arguments are passed on, e.g. --win --x64.
set -euo pipefail

name="${OPENPLC_APP_NAME:?OPENPLC_APP_NAME is not set}"

exec npx electron-builder "$@" --publish never \
  -c.appId=io.github.tonihoohoo.openplceditor.canopen \
  "-c.productName=$name" \
  "-c.mac.extendInfo.CFBundleName=$name" \
  "-c.mac.extendInfo.CFBundleDisplayName=$name" \
  -c.extraMetadata.name=openplc-editor-canopen \
  '-c.win.artifactName=OpenPLC_Editor_CANopen_${version}.${ext}' \
  '-c.linux.artifactName=OpenPLC_Editor_CANopen_${version}.${ext}'
