# Tally

Tally edits a multicam video podcast inside Premiere Pro. It switches cameras by who is speaking, cuts the dead air, writes the subtitles and renders captioned reels. You get a finished timeline on your original files, and every cut is still yours to change.

This repository holds the downloads. The current build is on the [releases page](../../releases/latest).

## Install (Mac)

1. Download `Tally-0.2.0-mac.zip` from the latest release and unzip it.
2. Double-click **Install Tally**. If macOS asks, right-click it and choose Open.
3. Restart Premiere Pro and open Window, UXP Plugins, Tally.
4. Select the clips of one recording and press **Edit the selected clips**.

## Requirements

- An Apple silicon Mac
- Premiere Pro 25.6 or newer
- `ffmpeg` and `uv`, both from Homebrew
- One video file per camera and one audio track per speaker

The first edit downloads the speech model, about 1.6 GB, once. Your footage never leaves your computer.

Tally 0.2 is an early-access build. It is not signed with an Apple developer certificate yet, which is why macOS asks before opening the installer.
