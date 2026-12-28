// The app's entry point. Android can start this bundle without drawing a screen, to refresh the
// home-screen widget, and expo-router loads the files under src/app only when it draws one. So the
// task is defined here: from the layout it did not exist when the app was closed. Error reporting
// comes first, so that such a run is reported too.
import './src/lib/sentry';

import './src/widgets/publisher';

import 'expo-router/entry';
