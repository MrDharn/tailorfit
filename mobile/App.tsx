import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StripeProvider } from '@stripe/stripe-react-native';
import { StatusBar } from 'expo-status-bar';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './src/lib/supabase';
import { C } from './src/lib/theme';
import AuthScreen from './src/screens/AuthScreen';
import HomeScreen from './src/screens/HomeScreen';
import ScanIntroScreen from './src/screens/ScanIntroScreen';
import CaptureScreen from './src/screens/CaptureScreen';
import ReviewScreen from './src/screens/ReviewScreen';
import CatalogueScreen from './src/screens/CatalogueScreen';
import StudioScreen from './src/screens/StudioScreen';
import CheckoutScreen from './src/screens/CheckoutScreen';
import ConfirmScreen from './src/screens/ConfirmScreen';
import OrdersScreen from './src/screens/OrdersScreen';

const Stack = createNativeStackNavigator();

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}>
        <ActivityIndicator color={C.primary} />
      </View>
    );
  }

  return (
    // The publishable key is returned by create-order too, but PaymentSheet needs a provider key up front.
    <StripeProvider
      publishableKey={process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY!}
      merchantIdentifier="merchant.com.yourstudio.tailorfit"
      urlScheme="tailorfit"
    >
      <NavigationContainer>
        <StatusBar style="dark" />
        <Stack.Navigator
          screenOptions={{ headerStyle: { backgroundColor: C.bg }, headerTitleStyle: { color: C.ink }, headerTintColor: C.primary, headerShadowVisible: false }}
        >
          {!session ? (
            <Stack.Screen name="Auth" component={AuthScreen} options={{ headerShown: false }} />
          ) : (
            <>
              <Stack.Screen name="Home" component={HomeScreen} options={{ title: 'TailorFit' }} />
              <Stack.Screen name="ScanIntro" component={ScanIntroScreen} options={{ title: 'Body scan' }} />
              <Stack.Screen name="Capture" component={CaptureScreen} options={{ title: 'Photos', headerBackVisible: false }} />
              <Stack.Screen name="Review" component={ReviewScreen} options={{ title: 'Your measurements' }} />
              <Stack.Screen name="Catalogue" component={CatalogueScreen} options={{ title: 'Choose a dress' }} />
              <Stack.Screen name="Studio" component={StudioScreen} options={{ title: 'Design studio' }} />
              <Stack.Screen name="Checkout" component={CheckoutScreen} options={{ title: 'Checkout' }} />
              <Stack.Screen name="Confirm" component={ConfirmScreen} options={{ title: 'Order placed', headerBackVisible: false }} />
              <Stack.Screen name="Orders" component={OrdersScreen} options={{ title: 'My orders' }} />
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </StripeProvider>
  );
}
