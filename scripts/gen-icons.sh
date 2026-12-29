#!/usr/bin/env bash
# Regenerate the app's PNG icon assets from the source SVGs in assets/logo.
# Requires rsvg-convert (librsvg) and ImageMagick 7. Run from repo root:
#   bash scripts/gen-icons.sh
set -euo pipefail

LOGO="assets/logo"
IMG="assets/images"
# The brand night-sky black — the same value as the splash's dark background, the adaptive icon's
# background colour and `Colors.dark.background` (theme-contract.test.ts pins the last two), so the
# home-screen icon, the splash and the first frame of the app are one continuous colour.
BG="#060910"

# App icon (iOS light appearance) — flattened onto the brand black (iOS icons must have no alpha).
rsvg-convert -w 1024 -h 1024 "$LOGO/qamar-icon.svg" \
  | magick - -background "$BG" -flatten -alpha off "PNG24:$IMG/icon.png"

# Icon Composer owns the iOS appearances. Use the source outline for its foreground.
cp "$LOGO/qamar-mark.svg" "$IMG/Qamar360.icon/Assets/Q.svg"

# Play applies the corner mask and shadow to the opaque 32-bit square.
mkdir -p store-assets/play
magick "$IMG/icon.png" -resize 512x512 -strip -colorspace sRGB PNG32:store-assets/play/icon-512.png

# Android adaptive foreground and themed (monochrome) layers — the mark scaled into the layer's
# safe zone so circular masks preserve the tail. Expo supplies the background colour.
rsvg-convert -w 1024 -h 1024 "$LOGO/qamar-adaptive.svg" -o "$IMG/android-icon-foreground.png"
cp "$IMG/android-icon-foreground.png" "$IMG/android-icon-monochrome.png"

# Android's splash wears the same mark: the white one above on the dark ground, and this one in the
# brand black on the light. iOS launches on the plain ground.
magick "$IMG/android-icon-foreground.png" -fill "$BG" -colorize 100 "PNG32:$IMG/splash-icon-light.png"

# Status-bar notification icon (expo-notifications plugin). Android reads only the alpha
# channel and tints it with the plugin's `color`; docs want a 96×96 all-white transparent PNG —
# which qamar-mono already is. Unscaled: a status-bar glyph has no mask to clear.
rsvg-convert -w 96 -h 96 "$LOGO/qamar-mono.svg" -o "$IMG/notification-icon.png"

echo "Regenerated icons in $IMG"

# Moon phases attached to lunar update notifications on iOS — drawn from the app's own phase
# geometry rather than the logo SVGs, so they live in their own generator.
node scripts/gen-moons.mjs
