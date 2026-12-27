# Health: what it says, and what it rests on

The Health tab answers three questions in a few words: how is my heart, my sleep, my fitness. This
page lists the rule behind every word and every claim it makes, so a wording can be checked against
its source. The rules are in `src/lib/health-verdict.ts`. Every kind of data there is, and why each is
read or not, is in [health-data.md](health-data.md).

It is a guide to habits, not a medical check. **A qualified scholar has not reviewed the texts yet**
(references were checked in a hadith dataset, not against a printed edition), **and no doctor has
reviewed the rules.**

## The three answers

"Ours" marks a choice of our own; everything else is from the source beside it.

**Health alert** stands in for any of the three answers for 30 days after one of Apple's own features
sent the reader an alert on that question, with its date. That there was none is never said.

**Heart**, the last 7 days' middle resting heart rate, beside the 28 days before.

| Word | When | Source |
| --- | --- | --- |
| High / Low | 100 bpm or more / under 40 | The usual adult range is 60 to 100, lower in people who train: [AHA](https://www.heart.org/en/healthy-living/exercise-and-physical-activity/fitness-basics/target-heart-rates) |
| Higher / Lower than usual | Outside the reader's own usual | An ordinary week moves by about 3: [Quer 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7001906). At least 5 either way is ours |
| On the high side | 90 or more, however steady | 95% of adults rest between about 50 and 82 (Quer); risk rises over 80: [Zhang 2016](https://pubmed.ncbi.nlm.nih.gov/26598376/). 90, and 40 for Low, are ours: **a doctor should look at both** |
| Steady | Anything else | |

**Sleep**, the average of the last 7 days that have any, naps included, to the quarter-hour.

| Word | When | Source |
| --- | --- | --- |
| Enough | 7 to 9 h | [National Sleep Foundation](https://www.thensf.org/sleep-duration), [AASM](https://pmc.ncbi.nlm.nih.gov/articles/PMC4434546/) |
| Enough, but irregular | The same, with bedtimes that vary by over 90 min across two weeks | [MESA](https://pmc.ncbi.nlm.nih.gov/articles/PMC7237955) |
| A little short | 6 to 7 h; 5 to 7 from age 65 | National Sleep Foundation |
| Short | Less than that | National Sleep Foundation |
| Long | Over 9 h | National Sleep Foundation |

**Fitness**, the last 28 closed days.

| Word | When | Source |
| --- | --- | --- |
| Active | 7,000 steps a day, or 150 min of exercise a week, a hard minute (6 METs or more) counting as two. Either is enough | [Ding 2025](https://pubmed.ncbi.nlm.nih.gov/40713949/), [WHO](https://www.ncbi.nlm.nih.gov/books/NBK566048/) |
| Somewhat active | Less than that | |
| Not very active | Under 4,000 steps and under 60 min, with a watch | Ours |
| Few steps counted | Under 4,000 steps on a phone alone, which misses the walks it stays home from | Ours |

- **The reader's usual** is the middle of the 28 days before the week, give or take their own swing.
  It needs 14 of them. iOS 27 lets a reader share only the last 30 days, so it can't ask for more.
- **Not enough** is said as how far it has got: "3 of 4 nights". It takes 4 days of heart rate, 4
  nights, or 10 days of steps or of wearing a watch.
- **Not recorded is not zero.** Exercise is averaged over the days the watch was worn, which its heart
  readings show. Where they aren't shared, what was recorded can make someone Active and never less.
- **Exercise from anywhere.** Only an Apple Watch counts exercise minutes. A workout from another
  watch or app counts for its length on a day that has fewer; strength and gentle ones don't.
- **A reader who uses a wheelchair** is judged on exercise alone and never told to walk.
- **Compared as shown.** Every figure is rounded before it is judged, so no word contradicts it.
- **Days.** Sleep goes by the Islamic day, and a sleep across Maghrib belongs whole to the day it ends
  in. Heart rate, steps and exercise go by the civil day, as the phone totals them.
- **Shown, never deciding:** heart rate in sleep, heart rate variability, walking heart rate, recovery
  after exercise, blood pressure, deep and REM sleep, breathing and its disturbances, wrist temperature,
  daylight, strength training (two days a week are advised, WHO), flights, walking speed and
  steadiness, weight, and cardio fitness
  (beside people of the same age and sex: [FRIEND 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4919021)).
  Watches measure them too roughly or too seldom, or no norm for them holds outside a laboratory
  ([watch accuracy](https://pmc.ncbi.nlm.nih.gov/articles/PMC11478500),
  [sleep stages](https://pubmed.ncbi.nlm.nih.gov/39460013/)).
- **Passed on, never judged:** blood pressure is the reader's own readings with no word on them.
  Elevated breathing disturbances and walking steadiness are Apple's words, not ours, and an alert
  is reported by its subject and date and never by the name of an illness.
- **A night broken for prayer** is added up as one sleep and the gap isn't counted against it. In a
  small study, Fajr's wake made no difference to sleep of the same length:
  [BaHammam 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3277040).
- **Ramaḍān** shortens sleep from about 7.2 to 6.4 h ([Faris 2020](https://pubmed.ncbi.nlm.nih.gov/31832984/))
  and takes some steps off a day ([Farooq 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8530011)).
  It is named as the reason and the word stands; bedtimes aren't judged in it. Resting heart rate
  doesn't change on average ([2021 review](https://pubmed.ncbi.nlm.nih.gov/34167865/)).
- **Night work:** three hours or more is the day's main sleep at whatever hour.
- **Under 18** gets the figures and no words, where an age is shared: the norms are adults'.
- **Worth trying** appears only when sleep or steps fall short, and only one: about 100 steps a
  minute makes a ten-minute walk about 1,000 ([Tudor-Locke 2018](https://pubmed.ncbi.nlm.nih.gov/29858465/)).

### Wording

Say which way and how far: "higher than usual", "a little short". Never "good" of a heart, "healthy",
"abnormal", an illness's name, or an instruction to change a treatment. A pointer to a doctor names
no illness. This keeps the tab on the wellness side of the
[FDA's January 2026 guidance](https://www.fda.gov/media/90652/download) and outside the EU's definition
of a medical device. Our reading, not legal advice.

## Texts

| Where | What the app says | Text |
| --- | --- | --- |
| About sheet | Sleep for rest, the night as a covering, the day for livelihood | Qurʾān 78:9–11, in the app's own words |
| Month and day | The last third of the night | al-Bukhārī 1145, Muslim 758 |
| Month and day | A fast runs from true dawn to nightfall | Qurʾān 2:187 |
| Sleep | A rest around midday is a qaylūlah | al-Bukhārī 940 |

No benefit to health is claimed for any deed.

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
- No score out of a hundred, streak or count of interruptions. No rings or degrees: those mean deeds.
- No red, and no word from a single day: being told a night was bad makes the day after it worse
  ([Gavriloff 2018](https://pubmed.ncbi.nlm.nih.gov/29989248/)).
- "Nothing recorded" is never shown as zero, and never called a refusal: Apple doesn't say which.
- Time in bed is not sleep. A night comes from one source, never two added together.
- Waking gaps under ten minutes aren't drawn.
- Nothing read from Apple Health is stored, uploaded, or put in an analytics or crash event.
