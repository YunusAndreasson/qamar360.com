import ExpoModulesCore
import Foundation
import HealthKit

internal final class HealthQueryException: GenericException<String> {
  override var reason: String {
    "Apple Health could not be read: \(param)"
  }
}

/// Read-only access to Apple Health. Every time crossing the bridge is epoch milliseconds.
///
/// A read that was refused looks exactly like one with no data: HealthKit hides which it was, so
/// nothing here reports a refusal, and no caller may claim one.
public final class QamarHealthModule: Module {
  private lazy var store = HKHealthStore()

  public func definition() -> ModuleDefinition {
    Name("QamarHealth")

    Function("isAvailable") { () -> Bool in
      HKHealthStore.isHealthDataAvailable()
    }

    /// Whether the system sheet has yet to be shown for everything this app reads.
    AsyncFunction("shouldRequest") { (promise: Promise) in
      self.store.getRequestStatusForAuthorization(toShare: [], read: Self.readTypes) { status, error in
        if let error {
          promise.reject(HealthQueryException(error.localizedDescription))
          return
        }
        promise.resolve(status == .shouldRequest)
      }
    }

    /// Raises the system sheet. Resolves once it is answered, whatever the answer was.
    AsyncFunction("request") { (promise: Promise) in
      self.store.requestAuthorization(toShare: [], read: Self.readTypes) { _, error in
        if let error {
          promise.reject(HealthQueryException(error.localizedDescription))
          return
        }
        promise.resolve(nil)
      }
    }.runOnQueue(.main)

    /// Every sleep sample touching the window, as recorded: overlapping sources are left for the
    /// caller to choose between.
    AsyncFunction("sleep") { (from: Double, to: Double, promise: Promise) in
      self.samples([HKCategoryType(.sleepAnalysis)], from: from, to: to, promise) { sample in
        guard let sample = sample as? HKCategorySample, let stage = Self.stage(sample.value) else { return nil }
        return Self.span(sample).merging(
          ["stage": stage, "source": sample.sourceRevision.source.bundleIdentifier]
        ) { _, new in new }
      }
    }

    /// Totals of a cumulative quantity in even buckets counted from `from`. HealthKit itself
    /// settles a watch and a phone that counted the same steps. Empty buckets are left out.
    AsyncFunction("totals") { (metric: String, from: Double, to: Double, minutes: Int, promise: Promise) in
      guard let (type, unit) = Self.cumulative(metric) else {
        promise.reject(HealthQueryException("unknown metric \(metric)"))
        return
      }
      self.collect(
        type, options: .cumulativeSum, from: from, to: to, every: DateComponents(minute: max(1, minutes)), promise
      ) { statistics in
        statistics.sumQuantity().map { ["value": $0.doubleValue(for: unit)] }
      }
    }

    /// The average of a measured quantity, day by day. Days without one are left out.
    AsyncFunction("daily") { (metric: String, from: Double, to: Double, promise: Promise) in
      self.average(metric, from: from, to: to, every: DateComponents(day: 1), promise)
    }

    /// The same in even buckets counted from `from`, for a quantity measured through the night.
    AsyncFunction("averages") { (metric: String, from: Double, to: Double, minutes: Int, promise: Promise) in
      self.average(metric, from: from, to: to, every: DateComponents(minute: max(1, minutes)), promise)
    }

    /// When Apple's own features warned the reader about one thing. One at a time: a type not asked
    /// about yet empties the whole query it is in, and must not hide an alert of another kind.
    AsyncFunction("alerts") { (about: String, from: Double, to: Double, promise: Promise) in
      let types = Self.alertTypes.filter { $0.about == about }.map(\.type)
      guard !types.isEmpty else {
        promise.resolve([[String: Any]]())
        return
      }
      self.samples(types, from: from, to: to, promise, read: Self.span)
    }

    /// Workouts from any app or device, as long as each was active for.
    AsyncFunction("workouts") { (from: Double, to: Double, promise: Promise) in
      self.samples([HKObjectType.workoutType()], from: from, to: to, promise) { sample in
        guard let workout = sample as? HKWorkout else { return nil }
        let start = Self.milliseconds(workout.startDate)
        return ["start": start, "end": start + workout.duration * 1000, "kind": Self.kind(workout.workoutActivityType)]
      }
    }

    /// The stretches of hard effort: six times what the body uses at rest, or more.
    AsyncFunction("vigorous") { (from: Double, to: Double, promise: Promise) in
      let hard = HKQuery.predicateForQuantitySamples(
        with: .greaterThanOrEqualTo, quantity: HKQuantity(unit: Self.effort, doubleValue: 6))
      self.samples([HKQuantityType(.physicalEffort)], from: from, to: to, where: hard, promise, read: Self.span)
    }

    /// Nights' breathing disturbances, by Apple's own line between elevated and not.
    AsyncFunction("disturbances") { (from: Double, to: Double, promise: Promise) in
      guard #available(iOS 18.0, *) else {
        promise.resolve([[String: Any]]())
        return
      }
      self.samples([HKQuantityType(.appleSleepingBreathingDisturbances)], from: from, to: to, promise) { sample in
        guard let sample = sample as? HKQuantitySample,
          let level = HKAppleSleepingBreathingDisturbancesClassification(classifying: sample.quantity)
        else { return nil }
        return ["start": Self.milliseconds(sample.startDate), "elevated": level == .elevated]
      }
    }

    /// How steadily the reader walks, by Apple's own three levels.
    AsyncFunction("steadiness") { (from: Double, to: Double, promise: Promise) in
      self.samples([HKQuantityType(.appleWalkingSteadiness)], from: from, to: to, promise) { sample in
        guard let sample = sample as? HKQuantitySample,
          let level = try? HKAppleWalkingSteadinessClassification(for: sample.quantity)
        else { return nil }
        let word = level == .ok ? "ok" : level == .low ? "low" : "veryLow"
        return ["start": Self.milliseconds(sample.startDate), "level": word]
      }
    }

    /// Age, sex and wheelchair use, for the figures whose meaning depends on them. The date of birth itself never
    /// leaves this function. Each is missing when it isn't set or isn't shared.
    Function("person") { () -> [String: Any] in
      var person: [String: Any] = [:]
      let calendar = Calendar(identifier: .gregorian)
      if let parts = try? self.store.dateOfBirthComponents(), let born = calendar.date(from: parts),
        let age = calendar.dateComponents([.year], from: born, to: Date()).year {
        person["age"] = age
      }
      switch try? self.store.biologicalSex().biologicalSex {
      case .female?: person["sex"] = "female"
      case .male?: person["sex"] = "male"
      default: break
      }
      if let use = try? self.store.wheelchairUse().wheelchairUse, use == .yes {
        person["wheelchair"] = true
      }
      return person
    }
  }

  private func average(
    _ metric: String, from: Double, to: Double, every interval: DateComponents, _ promise: Promise
  ) {
    // Unknown to this version of iOS, so there is nothing of it here.
    guard let (type, unit) = Self.discrete(metric) else {
      promise.resolve([[String: Double]]())
      return
    }
    collect(type, options: .discreteAverage, from: from, to: to, every: interval, promise) { statistics in
      statistics.averageQuantity().map { ["value": $0.doubleValue(for: unit)] }
    }
  }

  /// Every sample of `types` touching the window, oldest first, as `read` puts it.
  private func samples(
    _ types: [HKSampleType],
    from: Double,
    to: Double,
    where also: NSPredicate? = nil,
    _ promise: Promise,
    read: @escaping (HKSample) -> [String: Any]?
  ) {
    let window = HKQuery.predicateForSamples(withStart: Self.date(from), end: Self.date(to), options: [])
    let predicate = also.map { NSCompoundPredicate(andPredicateWithSubpredicates: [window, $0]) } ?? window
    let query = HKSampleQuery(
      queryDescriptors: types.map { HKQueryDescriptor(sampleType: $0, predicate: predicate) },
      limit: HKObjectQueryNoLimit
    ) { _, samples, error in
      if let error {
        Self.settle(error, promise)
        return
      }
      promise.resolve((samples ?? []).sorted { $0.startDate < $1.startDate }.compactMap(read))
    }
    store.execute(query)
  }

  private static func span(_ sample: HKSample) -> [String: Any] {
    ["start": milliseconds(sample.startDate), "end": milliseconds(sample.endDate)]
  }

  /// A type the system sheet hasn't asked about yet, which is every type added since the reader last
  /// answered it, has nothing to show. That is not a failure, and must not take the rest down with it.
  private static func settle(_ error: Error, _ promise: Promise) {
    let code = (error as? HKError)?.code
    if code == .errorAuthorizationNotDetermined || code == .errorNoData {
      promise.resolve([[String: Any]]())
    } else {
      promise.reject(HealthQueryException(error.localizedDescription))
    }
  }

  private func collect(
    _ type: HKQuantityType,
    options: HKStatisticsOptions,
    from: Double,
    to: Double,
    every interval: DateComponents,
    _ promise: Promise,
    read: @escaping (HKStatistics) -> [String: Double]?
  ) {
    let start = Self.date(from)
    let end = Self.date(to)
    let query = HKStatisticsCollectionQuery(
      quantityType: type,
      quantitySamplePredicate: HKQuery.predicateForSamples(withStart: start, end: end, options: []),
      options: options,
      anchorDate: start,
      intervalComponents: interval
    )
    query.initialResultsHandler = { _, collection, error in
      if let error {
        Self.settle(error, promise)
        return
      }
      var rows: [[String: Double]] = []
      collection?.enumerateStatistics(from: start, to: end) { statistics, _ in
        guard statistics.startDate < end, var row = read(statistics) else { return }
        row["start"] = statistics.startDate.timeIntervalSince1970 * 1000
        rows.append(row)
      }
      promise.resolve(rows)
    }
    store.execute(query)
  }

  private static func date(_ milliseconds: Double) -> Date {
    Date(timeIntervalSince1970: milliseconds / 1000)
  }

  private static func milliseconds(_ date: Date) -> Double {
    date.timeIntervalSince1970 * 1000
  }

  /// `strength` works the muscles; `gentle` is slower than a brisk walk, or is one and is in the steps.
  private static func kind(_ activity: HKWorkoutActivityType) -> String {
    switch activity {
    case .traditionalStrengthTraining, .functionalStrengthTraining, .coreTraining: return "strength"
    case .walking, .yoga, .taiChi, .flexibility, .mindAndBody, .pilates, .preparationAndRecovery, .cooldown, .transition,
      .archery, .bowling, .curling, .fishing, .golf:
      return "gentle"
    default: return "other"
    }
  }

  private static func stage(_ value: Int) -> String? {
    switch HKCategoryValueSleepAnalysis(rawValue: value) {
    case .asleepUnspecified, .asleepCore: return "asleep"
    case .asleepDeep: return "deep"
    case .asleepREM: return "rem"
    case .awake: return "awake"
    case .inBed: return "inBed"
    default: return nil
    }
  }

  private static let beats = HKUnit.count().unitDivided(by: .minute())
  private static let kilogram = HKUnit.gramUnit(with: .kilo)
  /// METs: energy for each kilogram and hour, about 1 at rest.
  private static let effort = HKUnit.kilocalorie().unitDivided(by: kilogram.unitMultiplied(by: .hour()))

  private static func cumulative(_ metric: String) -> (HKQuantityType, HKUnit)? {
    switch metric {
    case "steps": return (HKQuantityType(.stepCount), .count())
    case "distance": return (HKQuantityType(.distanceWalkingRunning), .meter())
    case "burned": return (HKQuantityType(.activeEnergyBurned), .kilocalorie())
    case "eaten": return (HKQuantityType(.dietaryEnergyConsumed), .kilocalorie())
    case "exercise": return (HKQuantityType(.appleExerciseTime), .minute())
    case "daylight": return (HKQuantityType(.timeInDaylight), .minute())
    case "flights": return (HKQuantityType(.flightsClimbed), .count())
    case "pushes": return (HKQuantityType(.pushCount), .count())
    default: return nil
    }
  }

  private static func discrete(_ metric: String) -> (HKQuantityType, HKUnit)? {
    switch metric {
    case "restingHeartRate": return (HKQuantityType(.restingHeartRate), beats)
    case "heartRate": return (HKQuantityType(.heartRate), beats)
    case "variability": return (HKQuantityType(.heartRateVariabilitySDNN), .secondUnit(with: .milli))
    case "walkingHeartRate": return (HKQuantityType(.walkingHeartRateAverage), beats)
    case "recovery": return (HKQuantityType(.heartRateRecoveryOneMinute), beats)
    case "breathing": return (HKQuantityType(.respiratoryRate), beats)
    case "wristTemperature": return (HKQuantityType(.appleSleepingWristTemperature), .degreeCelsius())
    case "vo2Max": return (HKQuantityType(.vo2Max), HKUnit(from: "ml/kg*min"))
    case "walkingSpeed": return (HKQuantityType(.walkingSpeed), HKUnit.meter().unitDivided(by: .second()))
    case "systolic": return (HKQuantityType(.bloodPressureSystolic), .millimeterOfMercury())
    case "diastolic": return (HKQuantityType(.bloodPressureDiastolic), .millimeterOfMercury())
    case "weight": return (HKQuantityType(.bodyMass), kilogram)
    case "variabilityRmssd": return rmssd.map { ($0, .secondUnit(with: .milli)) }
    default: return nil
    }
  }

  /// By name, because the SDK this is built with may be older than the phone it runs on.
  private static let rmssd: HKQuantityType? = {
    guard #available(iOS 27.0, *) else { return nil }
    return HKObjectType.quantityType(
      forIdentifier: HKQuantityTypeIdentifier(rawValue: "HKQuantityTypeIdentifierHeartRateVariabilityRMSSD"))
  }()

  private static let alertTypes: [(type: HKSampleType, about: String)] = {
    var types: [(type: HKSampleType, about: String)] = [
      (HKCategoryType(.highHeartRateEvent), "heart"),
      (HKCategoryType(.lowHeartRateEvent), "heart"),
      (HKCategoryType(.irregularHeartRhythmEvent), "heart"),
      (HKCategoryType(.lowCardioFitnessEvent), "cardio fitness"),
      (HKCategoryType(.appleWalkingSteadinessEvent), "walking steadiness"),
    ]
    if #available(iOS 18.0, *) {
      types.append((HKCategoryType(.sleepApneaEvent), "breathing"))
    }
    if #available(iOS 26.2, *),
      let pressure = HKObjectType.categoryType(
        forIdentifier: HKCategoryTypeIdentifier(rawValue: "HKCategoryTypeIdentifierHypertensionEvent")) {
      types.append((pressure, "blood pressure"))
    }
    return types
  }()

  /// Every type here is shown or decides something. The ones left out, and why: `docs/health-data.md`.
  private static let readTypes: Set<HKObjectType> = {
    var types: Set<HKObjectType> = [
      HKCategoryType(.sleepAnalysis),
      HKObjectType.workoutType(),
      HKQuantityType(.stepCount),
      HKQuantityType(.distanceWalkingRunning),
      HKQuantityType(.flightsClimbed),
      HKQuantityType(.pushCount),
      HKQuantityType(.activeEnergyBurned),
      HKQuantityType(.dietaryEnergyConsumed),
      HKQuantityType(.appleExerciseTime),
      HKQuantityType(.physicalEffort),
      HKQuantityType(.timeInDaylight),
      HKQuantityType(.restingHeartRate),
      HKQuantityType(.heartRate),
      HKQuantityType(.heartRateVariabilitySDNN),
      HKQuantityType(.walkingHeartRateAverage),
      HKQuantityType(.heartRateRecoveryOneMinute),
      HKQuantityType(.bloodPressureSystolic),
      HKQuantityType(.bloodPressureDiastolic),
      HKQuantityType(.respiratoryRate),
      HKQuantityType(.appleSleepingWristTemperature),
      HKQuantityType(.vo2Max),
      HKQuantityType(.walkingSpeed),
      HKQuantityType(.appleWalkingSteadiness),
      HKQuantityType(.bodyMass),
      HKCharacteristicType(.dateOfBirth),
      HKCharacteristicType(.biologicalSex),
      HKCharacteristicType(.wheelchairUse),
    ]
    types.formUnion(alertTypes.map(\.type))
    if let rmssd { types.insert(rmssd) }
    if #available(iOS 18.0, *) { types.insert(HKQuantityType(.appleSleepingBreathingDisturbances)) }
    return types
  }()
}
