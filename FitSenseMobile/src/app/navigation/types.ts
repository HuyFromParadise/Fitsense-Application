export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
  SensorMonitor: undefined;
  AiCoachChat: undefined;
  AiInsights: undefined;
  StepHistory: undefined;
  Settings: undefined;
  AdminPanel: undefined;
  HelpAbout: undefined;
  NotificationsInbox: undefined;
  NotificationSettings: undefined;
  ChallengesList: undefined;
  ChallengeDetail: { challengeId: string };
};

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  ResetPassword: undefined;
};

export type MainTabParamList = {
  Dashboard: undefined;
  Exercise: undefined;
  Analytics: undefined;
  Goals: undefined;
  Profile: undefined;
};
