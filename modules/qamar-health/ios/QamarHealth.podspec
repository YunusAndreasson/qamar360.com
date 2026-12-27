Pod::Spec.new do |s|
  s.name           = 'QamarHealth'
  s.version        = '1.0.0'
  s.summary        = 'Reads sleep, steps, heart and energy from Apple Health'
  s.description    = 'Read-only HealthKit queries for the Health tab. Nothing is written, stored or sent.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '17.0' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'HealthKit'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
