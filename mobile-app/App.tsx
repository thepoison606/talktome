import { useEffect } from 'react';
import { ActivityIndicator, BackHandler, Linking, Platform, SafeAreaView, StyleSheet, Text, View, useColorScheme } from 'react-native';
import {
  ScreenStack,
  ScreenStackItem,
  type StackAnimationTypes,
  type StackPresentationTypes,
} from 'react-native-screens';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

import { session, useSessionStore } from './src/session/store';
import {
  cameraTallyColor,
  TALLY_FRAME_OVERHANG,
  tallyFrameStrokeRadius,
  tallyFrameStrokeWidth,
} from './src/protocol';
import { useAndroidSafeArea } from './src/ui/androidSafeArea';
import { LoginScreen } from './src/ui/LoginScreen';
import { OperatorScreen } from './src/ui/OperatorScreen';
import { PausedScreen } from './src/ui/PausedScreen';
import { ProductionPickerScreen } from './src/ui/ProductionPickerScreen';
import { ProfilePickerScreen } from './src/ui/ProfilePickerScreen';
import { closeSessionSheet, useSessionSheetOpen } from './src/ui/sessionSheetState';
import { SessionSheet } from './src/ui/SettingsScreen';
import { settingsPalette, settingsScheme } from './src/ui/settingsTheme';
import { colors } from './src/ui/theme';
import { requestKeyboardFocus } from './src/keyboard/focus';

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}

export function AppContent() {
  const safeArea = useAndroidSafeArea();
  const hydrated = useSessionStore((state) => state.hydrated);
  const identity = useSessionStore((state) => state.identity);
  const operatorReady = useSessionStore((state) => state.operatorReady);
  const status = useSessionStore((state) => state.status);
  const paused = useSessionStore((state) => state.paused);
  const addingProfile = useSessionStore((state) => state.addingProfile);
  const profiles = useSessionStore((state) => state.profiles);
  const tallyColor = useSessionStore((state) => cameraTallyColor(state.cameraTally));
  const scheme = useColorScheme();

  useEffect(() => {
    void session.hydrate();
  }, []);

  useEffect(() => {
    const handleUrl = (url: string | null) => {
      if (url) {
        session.handleTalkUrl(url);
      }
    };
    const subscription = Linking.addEventListener('url', (event) => handleUrl(event.url));
    void Linking.getInitialURL().then(handleUrl);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (identity) {
      void activateKeepAwakeAsync('talktome-session');
      return () => {
        void deactivateKeepAwake('talktome-session');
      };
    }
    return undefined;
  }, [identity]);

  let screen: Screen;
  if (!hydrated) {
    screen = 'loading';
  } else if (status === 'connecting' && !identity && !operatorReady && !addingProfile) {
    screen = profiles.length > 0 ? 'profiles' : 'loading';
  } else if (identity && operatorReady) {
    screen = 'operator';
  } else if (identity && status === 'choose-production') {
    screen = 'production';
  } else if (identity) {
    screen = 'loading';
  } else if (paused) {
    screen = 'paused';
  } else if (addingProfile || profiles.length === 0) {
    screen = 'login';
  } else {
    screen = 'profiles';
  }
  // On iOS, Add profile is pushed over Profiles with native swipe-back navigation.
  const loginOverProfiles = screen === 'login' && profiles.length > 0;
  // iOS presents the session sheet in the stack; Android uses the overlay below.
  const sheetOpen = useSessionSheetOpen((state) => state.open) && screen === 'operator';
  const sheetDismissGestureEnabled = useSessionSheetOpen(state => state.dismissGestureEnabled);
  const sheetColor = settingsPalette(settingsScheme(scheme)).sheet;
  const rootScreen = loginOverProfiles ? 'profiles' : screen;

  useEffect(() => {
    if (screen !== 'operator') {
      closeSessionSheet();
    }
  }, [screen]);

  useEffect(() => {
    if (Platform.OS === 'ios' && screen === 'operator') requestKeyboardFocus();
  }, [screen]);

  // Android back pops Add profile to Profiles, like back inside the session sheet.
  useEffect(() => {
    if (!loginOverProfiles) {
      return undefined;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      session.cancelAddProfile();
      return true;
    });
    return () => subscription.remove();
  }, [loginOverProfiles]);

  return (
    <View style={styles.root}>
      <SafeAreaView style={[styles.safe, safeArea]}>
        <StatusBar style="light" />
        {Platform.OS === 'android' ? (
          // Native pushed screens can lose Pressable events on Android/Fabric
          // (including Add profile, #199). Keep Android pages in ordinary RN
          // views, as with the session sheet; BackHandler above handles Back.
          <View style={styles.stack}>
            <AppScreen key={screen} screen={screen} />
          </View>
        ) : (
          <ScreenStack style={styles.stack}>
            {/* Keep the native root mounted while connection state swaps its content. */}
            <ScreenStackItem
              key="root"
              screenId="root"
              headerConfig={HIDDEN_HEADER}
              stackAnimation="none"
              gestureEnabled={false}
              onAppear={() => { if (screen === 'operator') requestKeyboardFocus(); }}
              contentStyle={styles.page}
            >
              <AppScreen key={rootScreen} screen={rootScreen} />
            </ScreenStackItem>
            {loginOverProfiles ? (
              <ScreenStackItem
                key="login"
                screenId="login"
                headerConfig={HIDDEN_HEADER}
                stackAnimation="default"
                gestureEnabled
                fullScreenSwipeEnabled
                hideKeyboardOnSwipe
                onDismissed={() => session.cancelAddProfile()}
                contentStyle={styles.page}
              >
                <AppScreen screen="login" />
              </ScreenStackItem>
            ) : null}
            {sheetOpen ? (
              <ScreenStackItem
                key="sheet"
                screenId="sheet"
                headerConfig={HIDDEN_HEADER}
                {...sheetPresentation()}
                gestureEnabled={sheetDismissGestureEnabled}
                preventNativeDismiss={!sheetDismissGestureEnabled}
                fullScreenSwipeEnabled={false}
                onDismissed={closeSessionSheet}
                contentStyle={Platform.OS === 'ios' && Platform.isPad ? null : { backgroundColor: sheetColor }}
              >
                <SessionSheet onClose={closeSessionSheet} />
              </ScreenStackItem>
            ) : null}
          </ScreenStack>
        )}
        {sheetOpen && Platform.OS === 'android' ? (
          // Android: a plain overlay. Taps did not reach the settings inside a native
          // react-native-screens modal on several phones (thepoison606/talktome#186).
          <View
            style={[
              styles.androidSheet,
              {
                top: safeArea.paddingTop ?? 0,
                bottom: safeArea.paddingBottom ?? 0,
                left: safeArea.paddingLeft ?? 0,
                right: safeArea.paddingRight ?? 0,
                backgroundColor: sheetColor,
              },
            ]}
          >
            <SessionSheet onClose={closeSessionSheet} />
          </View>
        ) : null}
      </SafeAreaView>
      {identity && operatorReady && tallyColor ? <TallyScreenFrame color={tallyColor} /> : null}
    </View>
  );
}

type Screen = 'loading' | 'operator' | 'production' | 'paused' | 'login' | 'profiles';

/** iPhone: native page sheet (swipe down closes). iPad: transparent, so the sheet can close on a tap outside. */
function sheetPresentation(): { stackPresentation: StackPresentationTypes; stackAnimation: StackAnimationTypes } {
  if (Platform.OS === 'ios') {
    return Platform.isPad
      ? { stackPresentation: 'transparentModal', stackAnimation: 'fade' }
      : { stackPresentation: 'pageSheet', stackAnimation: 'default' };
  }
  return { stackPresentation: 'modal', stackAnimation: 'slide_from_bottom' };
}

const HIDDEN_HEADER = { hidden: true };

function AppScreen({ screen }: { screen: Screen }) {
  switch (screen) {
    case 'operator':
      return <OperatorScreen />;
    case 'production':
      return <ProductionPickerScreen />;
    case 'paused':
      return <PausedScreen />;
    case 'login':
      return <LoginScreen />;
    case 'profiles':
      return <ProfilePickerScreen />;
    default:
      return <LoadingScreen />;
  }
}

function LoadingScreen() {
  const statusMessage = useSessionStore((state) => state.statusMessage);
  return (
    <View style={styles.loading} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.accent} />
      <Text style={styles.loadingText}>{statusMessage || 'Loading…'}</Text>
    </View>
  );
}

/**
 * One bordered view, no assets. The inner cut is the same curve as a plain
 * 16px / radius-28 border. The view hangs past every screen edge and the container
 * clips it, so its rounded outer corner is never visible: the outer edge is square
 * and painted to the corner of a theoretical square screen.
 */
function TallyScreenFrame({ color }: { color: string }) {
  return (
    <View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={styles.tallyFrame}
    >
      <View
        style={[
          styles.tallyStroke,
          { borderColor: color },
          Platform.OS === 'ios' ? styles.tallyStrokeContinuous : null,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bgBottom,
  },
  safe: {
    flex: 1,
    backgroundColor: colors.bgBottom,
  },
  stack: {
    flex: 1,
  },
  androidSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 30,
  },
  page: {
    backgroundColor: colors.bgBottom,
  },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: colors.muted,
    textAlign: 'center',
  },
  tallyFrame: {
    ...StyleSheet.absoluteFill,
    zIndex: 40,
    overflow: 'hidden',
  },
  tallyStroke: {
    position: 'absolute',
    top: -TALLY_FRAME_OVERHANG,
    left: -TALLY_FRAME_OVERHANG,
    right: -TALLY_FRAME_OVERHANG,
    bottom: -TALLY_FRAME_OVERHANG,
    borderWidth: tallyFrameStrokeWidth(),
    borderRadius: tallyFrameStrokeRadius(),
  },
  tallyStrokeContinuous: {
    borderCurve: 'continuous',
  },
});
