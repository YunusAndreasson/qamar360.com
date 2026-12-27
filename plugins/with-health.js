// Config plugin: Apple Health, read only.
//
// The entitlement lets the app ask; the share text is what the system sheet says. The app writes
// nothing to Health and asks for no such permission, so the update text is never shown: App Store
// Connect wants the key from any app that calls HealthKit's one authorization method.
//
// The App ID needs the HealthKit capability and the provisioning profile has to be made after it is
// switched on, or signing fails at the end of an otherwise good build.
const { withEntitlementsPlist, withInfoPlist } = require('expo/config-plugins');

const WHY =
  'Qamar360 reads your sleep, steps, distance, energy, resting heart rate and cardio fitness to show them in your Hijri month. They are read on this phone and never saved or uploaded.';

module.exports = function withHealth(config) {
  config = withEntitlementsPlist(config, (cfg) => {
    cfg.modResults['com.apple.developer.healthkit'] = true;
    return cfg;
  });
  return withInfoPlist(config, (cfg) => {
    cfg.modResults.NSHealthShareUsageDescription = WHY;
    cfg.modResults.NSHealthUpdateUsageDescription = 'Qamar360 does not write to Apple Health.';
    return cfg;
  });
};
