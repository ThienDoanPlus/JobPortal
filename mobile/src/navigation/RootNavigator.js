import { MaterialCommunityIcons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useCompare } from '../context/CompareContext';
import { useRealtime } from '../context/RealtimeContext';
import { useResponsive } from '../hooks/useResponsive';
import { AdminApprovalScreen } from '../screens/admin/AdminApprovalScreen';
import { AdminDashboardScreen } from '../screens/admin/AdminDashboardScreen';
import { AdminFinanceScreen } from '../screens/admin/AdminFinanceScreen';
import { AdminModerationScreen } from '../screens/admin/AdminModerationScreen';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { CandidateProfileScreen } from '../screens/candidate/CandidateProfileScreen';
import { JobCompareScreen } from '../screens/candidate/JobCompareScreen';
import { JobDetailScreen } from '../screens/candidate/JobDetailScreen';
import { JobFeedScreen } from '../screens/candidate/JobFeedScreen';
import { MyApplicationsScreen } from '../screens/candidate/MyApplicationsScreen';
import { ChatScreen } from '../screens/common/ChatScreen';
import { NotificationsScreen } from '../screens/common/NotificationsScreen';
import { ApplicantEvaluateScreen } from '../screens/employer/ApplicantEvaluateScreen';
import { ApplicantListScreen } from '../screens/employer/ApplicantListScreen';
import { EmployerJobsScreen } from '../screens/employer/EmployerJobsScreen';
import { EmployerProfileScreen } from '../screens/employer/EmployerProfileScreen';
import { EmployerStatsScreen } from '../screens/employer/EmployerStatsScreen';
import { JobFormScreen } from '../screens/employer/JobFormScreen';
import { PaymentScreen } from '../screens/payment/PaymentScreen';
import { COLORS } from '../theme/theme';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function useTabBarOptions() {
  const insets = useSafeAreaInsets();
  const { isCompact } = useResponsive();
  return {
    headerShown: false,
    tabBarActiveTintColor: COLORS.primary,
    tabBarInactiveTintColor: COLORS.inkMuted,
    tabBarStyle: {
      backgroundColor: COLORS.surface,
      borderTopColor: COLORS.border,
      borderTopWidth: 1,
      height: 58 + Math.max(insets.bottom, 6),
      paddingTop: 6,
      paddingBottom: Math.max(insets.bottom, 6),
    },
    tabBarLabelStyle: {
      fontSize: isCompact ? 10 : 11,
      fontWeight: '600',
    },
  };
}

/**
 * Candidate 4-Tab Navigator (Wireframe Spec 1.3B):
 * Tab 1: Việc làm (SCR-C01) | Tab 2: So sánh (SCR-C04) | Tab 3: Đã nộp (SCR-C05) | Tab 4: Hồ sơ (SCR-C06)
 */
function CandidateTabs() {
  const screenOptions = useTabBarOptions();
  const { selectedJobs } = useCompare();

  return (
    <Tab.Navigator screenOptions={screenOptions}>
      <Tab.Screen
        name="JobsTab"
        component={JobFeedScreen}
        options={{
          title: 'Việc làm',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="briefcase-search-outline" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="ApplicationsTab"
        component={MyApplicationsScreen}
        options={{
          title: 'Đã nộp',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="file-document-check-outline" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="CompareTab"
        component={JobCompareScreen}
        options={{
          title: 'So sánh',
          tabBarBadge: selectedJobs.length > 0 ? selectedJobs.length : undefined,
          tabBarBadgeStyle: { backgroundColor: COLORS.featured, color: '#FFFFFF' },
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="scale-balance" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={CandidateProfileScreen}
        options={{
          title: 'Hồ sơ',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="account-circle-outline" color={color} size={size} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

/**
 * Employer 4-Tab Navigator (Wireframe Spec 1.3C):
 * Tab 1: Tin đăng (SCR-E01) | Tab 2: Ứng viên (SCR-E03) | Tab 3: Thống kê (SCR-E05) | Tab 4: Công ty (SCR-E06)
 */
function EmployerTabs() {
  const screenOptions = useTabBarOptions();

  return (
    <Tab.Navigator screenOptions={screenOptions}>
      <Tab.Screen
        name="EmployerJobsTab"
        component={EmployerJobsScreen}
        options={{
          title: 'Tin đăng',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="briefcase-edit-outline" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="ApplicantsTab"
        component={ApplicantListScreen}
        options={{
          title: 'Ứng viên',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="account-group-outline" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="EmployerStatsTab"
        component={EmployerStatsScreen}
        options={{
          title: 'Thống kê',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="chart-bar" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="EmployerProfileTab"
        component={EmployerProfileScreen}
        options={{
          title: 'Công ty',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="domain" color={color} size={size} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

/**
 * Admin Mobile 4-Tab Navigator (Wireframe Spec 1.3D):
 * Tab 1: Tổng quan (SCR-A01) | Tab 2: Duyệt & User (SCR-A02) | Tab 3: Kiểm duyệt (SCR-A03) | Tab 4: Tài chính (SCR-A04)
 */
function AdminTabs() {
  const screenOptions = useTabBarOptions();
  const { adminCounters } = useRealtime();

  return (
    <Tab.Navigator screenOptions={screenOptions}>
      <Tab.Screen
        name="AdminDashboardTab"
        component={AdminDashboardScreen}
        options={{
          title: 'Tổng quan',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="view-dashboard-outline" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="AdminApprovalTab"
        component={AdminApprovalScreen}
        options={{
          title: 'Duyệt & User',
          tabBarBadge: adminCounters.pending_employers > 0 ? adminCounters.pending_employers : undefined,
          tabBarBadgeStyle: { backgroundColor: COLORS.error, color: '#FFFFFF' },
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="account-check-outline" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="AdminModerationTab"
        component={AdminModerationScreen}
        options={{
          title: 'Kiểm duyệt',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="shield-check-outline" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="AdminFinanceTab"
        component={AdminFinanceScreen}
        options={{
          title: 'Tài chính',
          tabBarBadge: adminCounters.pending_cash_txns > 0 ? adminCounters.pending_cash_txns : undefined,
          tabBarBadgeStyle: { backgroundColor: COLORS.featured, color: '#FFFFFF' },
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="cash-register" color={color} size={size} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { user, bootstrapping } = useAuth();

  if (bootstrapping) {
    return (
      <View style={styles.splash}>
        <View style={styles.splashLogo}>
          <MaterialCommunityIcons name="briefcase-check" size={44} color="#FFFFFF" />
        </View>
        <Text variant="headlineSmall" style={styles.splashBrand}>
          JobPortal
        </Text>
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 20 }} />
        <Text variant="bodyMedium" style={styles.splashSub}>
          Đang kiểm tra OAuth2 Token & tự động làm mới...
        </Text>
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        {!user ? (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Register" component={RegisterScreen} />
          </>
        ) : user.role === 'ADMIN' ? (
          <>
            <Stack.Screen name="AdminRoot" component={AdminTabs} />
            <Stack.Screen name="JobDetail" component={JobDetailScreen} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} />
          </>
        ) : user.role === 'EMPLOYER' ? (
          <>
            <Stack.Screen name="EmployerRoot" component={EmployerTabs} />
            <Stack.Screen name="JobForm" component={JobFormScreen} />
            <Stack.Screen name="ApplicantEvaluate" component={ApplicantEvaluateScreen} />
            <Stack.Screen name="Payment" component={PaymentScreen} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} />
            <Stack.Screen name="Chat" component={ChatScreen} />
          </>
        ) : (
          <>
            <Stack.Screen name="CandidateRoot" component={CandidateTabs} />
            <Stack.Screen name="JobDetail" component={JobDetailScreen} />
            <Stack.Screen name="Payment" component={PaymentScreen} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} />
            <Stack.Screen name="Chat" component={ChatScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
    paddingHorizontal: 24,
  },
  splashLogo: {
    width: 80,
    height: 80,
    borderRadius: 22,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  splashBrand: {
    marginTop: 14,
    fontWeight: '800',
    color: COLORS.primary,
  },
  splashSub: {
    marginTop: 12,
    color: COLORS.inkMuted,
    textAlign: 'center',
  },
});
