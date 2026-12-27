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
      let type = HKCategoryType(.sleepAnalysis)
      let window = HKQuery.predicateForSamples(withStart: Self.date(from), end: Self.date(to), options: [])
      let order = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)
      let query = HKSampleQuery(
        sampleType: type, predicate: window, limit: HKObjectQueryNoLimit, sortDescriptors: [order]
      ) { _, samples, error in
        if let error {
          promise.reject(HealthQueryException(error.localizedDescription))
          return
        }
        let rows: [[String: Any]] = (samples as? [HKCategorySample] ?? []).compactMap { sample in
          guard let stage = Self.stage(sample.value) else { return nil }
          return [
            "start": sample.startDate.timeIntervalSince1970 * 1000,
            "end": sample.endDate.timeIntervalSince1970 * 1000,
            "stage": stage,
            "source": sample.sourceRevision.source.bundleIdentifier,
          ]
        }
        promise.resolve(rows)
      }
      self.store.execute(query)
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
      guard let (type, unit) = Self.discrete(metric) else {
        promise.reject(HealthQueryException("unknown metric \(metric)"))
        return
      }
      self.collect(
        type, options: .discreteAverage, from: from, to: to, every: DateComponents(day: 1), promise
      ) { statistics in
        statistics.averageQuantity().map { ["value": $0.doubleValue(for: unit)] }
      }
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
        promise.reject(HealthQueryException(error.localizedDescription))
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

  private static func stage(_ value: Int) -> String? {
    switch HKCategoryValueSleepAnalysis(rawValue: value) {
    case .asleepUnspecified, .asleepCore, .asleepDeep, .asleepREM: return "asleep"
    case .awake: return "awake"
    case .inBed: return "inBed"
    default: return nil
    }
  }

  private static func cumulative(_ metric: String) -> (HKQuantityType, HKUnit)? {
    switch metric {
    case "steps": return (HKQuantityType(.stepCount), .count())
    case "distance": return (HKQuantityType(.distanceWalkingRunning), .meter())
    case "burned": return (HKQuantityType(.activeEnergyBurned), .kilocalorie())
    case "eaten": return (HKQuantityType(.dietaryEnergyConsumed), .kilocalorie())
    default: return nil
    }
  }

  private static func discrete(_ metric: String) -> (HKQuantityType, HKUnit)? {
    switch metric {
    case "restingHeartRate":
      return (HKQuantityType(.restingHeartRate), HKUnit.count().unitDivided(by: .minute()))
    case "vo2Max":
      return (HKQuantityType(.vo2Max), HKUnit(from: "ml/kg*min"))
    default: return nil
    }
  }

  private static let readTypes: Set<HKObjectType> = [
    HKCategoryType(.sleepAnalysis),
    HKQuantityType(.stepCount),
    HKQuantityType(.distanceWalkingRunning),
    HKQuantityType(.activeEnergyBurned),
    HKQuantityType(.dietaryEnergyConsumed),
    HKQuantityType(.restingHeartRate),
    HKQuantityType(.vo2Max),
  ]
}
