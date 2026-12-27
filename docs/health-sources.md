# Health: what it says, and what it rests on

The Health tab puts the phone's own readings on an Islamic day: Maghrib to Maghrib, every day
aligned on its Fajr. This page lists every claim it makes, so a wording can be checked against its
text. **A qualified scholar has not reviewed it yet.** References were checked in a hadith dataset,
not against a printed edition.

## Texts

| Where | What the app says | Text |
| --- | --- | --- |
| About sheet | Sleep for rest, the night as a covering, the day for livelihood | Qurʾān 78:9–11, in the app's own words |
| Month and day | The last third of the night | al-Bukhārī 1145, Muslim 758 |
| Month and day | A fast runs from true dawn to nightfall | Qurʾān 2:187 |
| Sleep | A rest around midday is a qaylūlah | al-Bukhārī 940 |

No benefit to health is claimed for any deed, and no reading is called good or bad.

## Times

Worked out from the sun on the phone (`src/lib/ephemeris.ts`, `src/lib/islamic-day.ts`), for the
city chosen in Settings or the one the time zone is named after.

- **Maghrib and sunrise:** the sun's upper edge on the horizon, with standard refraction.
- **Fajr:** the sun 15°, 18°, 18.5° or 19.5° below the horizon, 18° unless changed.
- **High latitudes:** where the sun never gets that low, or above 48° when it gives an earlier dawn
  than the night can hold, Fajr is a share of the night (the angle ÷ 60). Where the sun doesn't rise
  or set at all, the day is read at 45°. The About sheet says so when it applies.
- **The last third:** of the time from Maghrib to Fajr.

They are shown to five minutes as estimates, beside a line to follow the local masjid's timetable.

## Rules the code keeps

- **A sensor never records a deed.** Gold on a night needs the user's own tick and a measured wake
  at that time (`keptWakes`), and the tests hold it to that.
- **Suḥūr is never drawn past Fajr.**
- No score, streak, target or count of interruptions. No rings or degrees: those mean deeds.
- "Nothing recorded" is never shown as zero, and never called a refusal: Apple doesn't say which.
- Time in bed is not sleep. A night comes from one source, never two added together.
- Waking gaps under ten minutes aren't drawn.
- Nothing read from Apple Health is stored, uploaded, or put in an analytics or crash event.
