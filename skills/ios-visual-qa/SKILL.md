---
name: iOS Visual QA
description: Capture, compose and inspect visual evidence from an iOS simulator - screenshots, recorded video, frame contact sheets - and compare against design references before claiming a UI change works.
---

# iOS Visual QA

## When to use

Any change that alters what the user sees: SwiftUI layout, animations, dark mode, iPad layout, typography, localization. Run this before reporting a UI change as done.

## Workflow

1. Boot exactly one simulator and install the current build. Confirm the app launched (screenshot or UI snapshot) before driving it.
2. Drive the exact flow under test - by UI automation when the project has it, otherwise with simulator UI tools. Keep one flow per capture.
3. Capture:
   - Still states: `xcrun simctl io <udid> screenshot <file>`.
   - Motion: record a short video (`xcrun simctl io <udid> recordVideo` or the XcodeBuildMCP `record_sim_video` tool) and stop it when the flow ends.
4. Reduce before inspecting. A video is unreadable frame by frame: extract frames with ffmpeg and tile them into one contact sheet, then read that sheet.
5. Inspect the composed image and compare with the design reference (the project's `docs/design/references/`, Figma exports, or the previous baseline).
6. Fix, rebuild, recapture. One issue per iteration keeps the diff reviewable.
7. Repeat on the second form factor (iPad), both appearances (dark/light), and Dynamic Type sizes when the change affects them.
8. Store the evidence where the project keeps it (`docs/qa/<date>/` by default) with a short README: what was tested, device, runtime, build, verdict.

## Commands

Frames from video:

```sh
ffmpeg -v error -i capture.mov -vf 'fps=2,scale=326:-2,tile=4x2' -frames:v 1 sheet.jpg
```

Trim one moment and zoom:

```sh
ffmpeg -v error -i capture.mov -vf 'trim=start=8.5:end=9.5,setpts=PTS-STARTPTS,fps=24,scale=165:-2,tile=8x3' -frames:v 1 zoom.png
```

Compose a comparison sheet (ImageMagick):

```sh
magick montage iphone-{work,inbox,chat}-{dark,light}.png -tile 4x2 -geometry '250x535+3+3' -background '#999' review.jpg
```

Check sizes before tiling:

```sh
magick identify -format '%f %wx%h\n' *.png
```

## Proof

- A screenshot or contact sheet for every claimed state, plus the device, runtime and build hash.
- For motion, the video path and the sheet extracted from it.
- Say explicitly which states were not captured (e.g. iPad landscape, VoiceOver) instead of implying full coverage.

## Pitfalls

- A launched app is not a rendering app: verify a real frame.
- Simulator screenshots can differ from device rendering (fonts, blur, materials). Note that limit in the report.
- Do not tile frames at full resolution - downscale first or the sheet is unreadable and huge.
- Clean up recorded videos and temporary frames unless they are part of the evidence.
