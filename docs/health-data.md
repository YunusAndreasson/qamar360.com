# Health data: every type, and why it is read or not

Checked on 27 December 2026 against Apple's complete HealthKit lists (iOS 27.3) and Google's Health
Connect records. The rules that use these are in [health-sources.md](health-sources.md).

A type is read when it helps answer one of the tab's three questions, and is shown or decides
something. Otherwise it isn't asked for: every extra line on Apple's permission sheet costs trust, and
App Review (5.1.1) wants no more than is used.

## Read from Apple Health

| Question | Decides the word | Shown beside it |
| --- | --- | --- |
| Heart | `restingHeartRate` | `heartRate` in sleep, `heartRateVariabilitySDNN`, or `heartRateVariabilityRMSSD` (iOS 27) from devices that record that instead, `bloodPressureSystolic` and `bloodPressureDiastolic`, `walkingHeartRateAverage`, `heartRateRecoveryOneMinute` |
| Sleep | `sleepAnalysis` | `respiratoryRate`, `appleSleepingWristTemperature`, `appleSleepingBreathingDisturbances`, `timeInDaylight` |
| Fitness | `stepCount`, `appleExerciseTime`, workouts (`HKWorkoutType`), `physicalEffort` for the hard minutes | `vo2Max`, strength workouts, `distanceWalkingRunning`, `flightsClimbed`, `pushCount`, `activeEnergyBurned`, `dietaryEnergyConsumed`, `walkingSpeed`, `appleWalkingSteadiness`, `bodyMass` |

**Apple's own alerts** stand in for the answer for 30 days, on the question they are about:
`highHeartRateEvent`, `lowHeartRateEvent`, `irregularHeartRhythmEvent` and `hypertensionEvent` (Heart),
`sleepApneaEvent` (Sleep), `lowCardioFitnessEvent` and `appleWalkingSteadinessEvent` (Fitness).

**About the reader:** `dateOfBirth`, `biologicalSex`, and `wheelchairUse`, because steps can't judge
someone who doesn't walk.

## Not read from Apple Health

| Types | Why not |
| --- | --- |
| `oxygenSaturation`, `peripheralPerfusionIndex` | Inexact on a wrist, and any word on it would be a medical one |
| `atrialFibrillationBurden`, electrocardiograms (`HKElectrocardiogramType`), heartbeat series (`HKDataTypeIdentifierHeartbeatSeries`) | For people with a diagnosis and their doctor. An irregular rhythm already comes through as an alert |
| `bloodGlucose`, `insulinDelivery`, `inhalerUsage`, `forcedExpiratoryVolume1`, `forcedVitalCapacity`, `peakExpiratoryFlowRate`, `electrodermalActivity`, `numberOfTimesFallen`, medications (`HKMedicationDoseEvent`), clinical records (`HKClinicalType`), health documents (`CDA`) | Care of an illness, which this tab stays out of |
| `bodyTemperature`, `basalBodyTemperature`, symptoms | Entered by hand and rarely. Wrist temperature in sleep covers it |
| `menstrualFlow`, `intermenstrualBleeding`, `infrequentMenstrualCycles`, `irregularMenstrualCycles`, `persistentIntermenstrualBleeding`, `prolongedMenstrualPeriods`, `bleedingDuringPregnancy`, `bleedingAfterPregnancy`, `bleedingAfterMenopause`, `cervicalMucusQuality`, `ovulationTestResult`, `progesteroneTestResult`, `sexualActivity`, `contraceptive`, `pregnancy`, `pregnancyTestResult`, `lactation`, `menopausalState` | Among the most private things a phone holds. A cycle can move resting heart rate and temperature a little, inside the usual range the answer already allows. Worth asking for only if the app one day follows days exempt from fasting, and then as its own choice |
| `height`, `bodyMassIndex`, `leanBodyMass`, `bodyFatPercentage`, `waistCircumference`, `hipCircumference` | Judge a body's shape, not its fitness. Weight is shown without a verdict |
| `appleStandHour`, `appleStandTime`, `appleMoveTime`, `basalEnergyBurned`, `nikeFuel`, activity summaries (`HKActivitySummaryType`), `activityMoveMode` | Say again what steps and exercise say. No agreed amount of standing to hold them to |
| `workoutEffortScore`, `estimatedWorkoutEffortScore`, workout zones (`HKWorkoutZoneGroup`), workout routes (`HKWorkoutRouteTypeIdentifier`) | Detail of one workout. How hard it was is taken from `physicalEffort`; a route is a location |
| `distanceCycling`, `distanceSwimming`, `distanceWheelchair`, `distanceDownhillSnowSports`, `distanceCrossCountrySkiing`, `distancePaddleSports`, `distanceRowing`, `distanceSkatingSports`, `swimmingStrokeCount`, `runningSpeed`, `runningPower`, `runningStrideLength`, `runningGroundContactTime`, `runningVerticalOscillation`, `cyclingSpeed`, `cyclingPower`, `cyclingCadence`, `cyclingFunctionalThresholdPower`, `crossCountrySkiingSpeed`, `paddleSportsSpeed`, `rowingSpeed`, `underwaterDepth`, `waterTemperature` | Sport by sport. The time spent on each is already counted as exercise |
| `sixMinuteWalkTestDistance`, `stairAscentSpeed`, `stairDescentSpeed`, `walkingStepLength`, `walkingAsymmetryPercentage`, `walkingDoubleSupportPercentage` | How someone recovers from an injury or operation. Walking speed and steadiness carry it for everyone else |
| `dietaryWater`, `dietaryCaffeine`, and the other nutrients: `dietaryBiotin`, `dietaryCalcium`, `dietaryCarbohydrates`, `dietaryChloride`, `dietaryCholesterol`, `dietaryChromium`, `dietaryCopper`, `dietaryFatMonounsaturated`, `dietaryFatPolyunsaturated`, `dietaryFatSaturated`, `dietaryFatTotal`, `dietaryFiber`, `dietaryFolate`, `dietaryIodine`, `dietaryIron`, `dietaryMagnesium`, `dietaryManganese`, `dietaryMolybdenum`, `dietaryNiacin`, `dietaryPantothenicAcid`, `dietaryPhosphorus`, `dietaryPotassium`, `dietaryProtein`, `dietaryRiboflavin`, `dietarySelenium`, `dietarySodium`, `dietarySugar`, `dietaryThiamin`, `dietaryVitaminA`, `dietaryVitaminB12`, `dietaryVitaminB6`, `dietaryVitaminC`, `dietaryVitaminD`, `dietaryVitaminE`, `dietaryVitaminK`, `dietaryZinc`, and food and blood pressure as `HKCorrelationType` | Logged by hand by few people, so a gap looks like a fast. Caffeine is the first to add if sleep is ever explained as well as judged |
| `bloodAlcoholContent`, `numberOfAlcoholicBeverages` | No place in this app |
| `mindfulSession`, `HKStateOfMind`, `HKPHQ9Assessment`, `HKGAD7Assessment` | The mind, which is not one of the three questions, and not one to answer in a word |
| `environmentalAudioExposure`, `environmentalSoundReduction`, `headphoneAudioExposure`, `environmentalAudioExposureEvent`, `headphoneAudioExposureEvent`, `audioExposureEvent`, `HKAudiogramSampleType`, `HKVisionPrescriptionTypeIdentifier`, `handwashingEvent`, `toothbrushingEvent`, `uvExposure` | Hearing, sight and hygiene |
| `bloodType`, `fitzpatrickSkinType`, `referenceSex` (new in iOS 27.3, not described by Apple yet) | No figure here depends on them. If `referenceSex` turns out to be the one meant for norms, it replaces `biologicalSex` |

**Not offered to other apps at all:** Apple's Sleep Score, the Vitals ranges, Training Load and the
name of a cardio fitness level.

## Android

Not built: the tab has no health data there. Health Connect would give the same three answers.

| Health Connect | |
| --- | --- |
| Needed for the answers | `SleepSessionRecord`, `RestingHeartRateRecord`, `HeartRateRecord`, `StepsRecord`, `ExerciseSessionRecord`, `ActivityIntensityRecord` |
| Worth showing | `HeartRateVariabilityRmssdRecord`, `Vo2MaxRecord`, `RespiratoryRateRecord`, `SkinTemperatureRecord`, `BloodPressureRecord`, `DistanceRecord`, `FloorsClimbedRecord`, `WheelchairPushesRecord`, `ActiveCaloriesBurnedRecord`, `WeightRecord`, `NutritionRecord` (energy) |
| Left out, for the reasons above | `OxygenSaturationRecord`, `BloodGlucoseRecord`, `BodyTemperatureRecord`, `BasalBodyTemperatureRecord`, `BasalMetabolicRateRecord`, `TotalCaloriesBurnedRecord`, `BodyFatRecord`, `BodyWaterMassRecord`, `BoneMassRecord`, `LeanBodyMassRecord`, `HeightRecord`, `HydrationRecord`, `MindfulnessSessionRecord`, `CervicalMucusRecord`, `IntermenstrualBleedingRecord`, `MenstruationFlowRecord`, `MenstruationPeriodRecord`, `OvulationTestRecord`, `SexualActivityRecord`, `CyclingPedalingCadenceRecord`, `StepsCadenceRecord`, `SpeedRecord`, `PowerRecord`, `ElevationGainedRecord`, `PlannedExerciseSessionRecord` |

It has no alerts, no daylight, no walking steadiness and no breathing disturbances.
