import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, View } from 'react-native';

import { useAuth } from '../context/AuthContext';
import HomeScreen        from '../screens/HomeScreen';
import LoginScreen       from '../screens/LoginScreen';
import SetupScreen       from '../screens/SetupScreen';
import DarasgahDashboard from '../screens/DarasgahDashboard';
import AdminPanel        from '../screens/AdminPanel';
import PublishTaskScreen from '../screens/PublishTaskScreen';
import DeclareWinnerScreen from '../screens/DeclareWinnerScreen';
import SubmissionsScreen from '../screens/SubmissionsScreen';
import { COLORS } from '../config/theme';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  const { user, userProfile, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.primary }}>
        <ActivityIndicator size="large" color={COLORS.accent} />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerStyle:      { backgroundColor: COLORS.primary },
          headerTintColor:  COLORS.white,
          headerTitleStyle: { fontWeight: 'bold', fontSize: 18 },
        }}
      >
        {/* ── Public Screens ── */}
        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={{ title: '🕌 Zainabi SkillUp' }}
        />
        <Stack.Screen
          name="Setup"
          component={SetupScreen}
          options={{ title: '⚙️ First-Time Setup' }}
        />

        {!user ? (
          // ── Unauthenticated ──
          <Stack.Screen
            name="Login"
            component={LoginScreen}
            options={{ title: 'Login' }}
          />
        ) : userProfile?.role === 'admin' ? (
          // ── Admin Screens ──
          <>
            <Stack.Screen name="AdminPanel"        component={AdminPanel}          options={{ title: 'Admin Panel' }} />
            <Stack.Screen name="PublishTask"        component={PublishTaskScreen}   options={{ title: 'Publish Task' }} />
            <Stack.Screen name="DeclareWinner"      component={DeclareWinnerScreen} options={{ title: 'Declare Winner' }} />
            <Stack.Screen name="Submissions"        component={SubmissionsScreen}   options={{ title: 'All Submissions' }} />
          </>
        ) : (
          // ── Maktab Screens ──
          <>
            <Stack.Screen
              name="Dashboard"
              component={DarasgahDashboard}
              options={{ title: userProfile?.name || 'My Dashboard' }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
