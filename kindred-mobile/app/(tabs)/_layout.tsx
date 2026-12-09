
import { Tabs } from 'expo-router';
import { Text } from 'react-native';

function TabIcon({
  emoji,
  focused,
}: {
  emoji: string;
  focused: boolean;
}) {
  return (
    <Text
      style={{
        fontSize: 21,
        opacity: focused ? 1 : 0.5,
      }}
    >
      {emoji}
    </Text>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#E65B70',
        tabBarInactiveTintColor: '#A69A96',
        tabBarStyle: {
          backgroundColor: '#FFFCF8',
          borderTopColor: '#EEE5DD',
          height: 76,
          paddingTop: 9,
          paddingBottom: 10,
          elevation: 0,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Discover',
          tabBarIcon: ({ focused }) => (
            <TabIcon emoji="♡" focused={focused} />
          ),
        }}
      />

      <Tabs.Screen
        name="two"
        options={{
          title: 'Messages',
          tabBarIcon: ({ focused }) => (
            <TabIcon emoji="✉" focused={focused} />
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: 'My Profile',
          tabBarIcon: ({ focused }) => (
            <TabIcon emoji="♙" focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}
