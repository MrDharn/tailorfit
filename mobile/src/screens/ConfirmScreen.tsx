import React from 'react';
import { View } from 'react-native';
import { Button, H1, P, Screen } from '../components/ui';

export default function ConfirmScreen({ navigation, route }: { navigation: any; route: any }) {
  return (
    <Screen style={{ padding: 24, justifyContent: 'center' }}>
      <View>
        <H1>Thank you! Order #{route.params?.orderNo} is in.</H1>
        <P>Your designer has your measurements and design. You can follow progress (cutting, sewing, shipped) under My orders.</P>
        <Button title="See my orders" onPress={() => navigation.reset({ index: 1, routes: [{ name: 'Home' }, { name: 'Orders' }] })} />
        <Button kind="ghost" title="Back to home" onPress={() => navigation.reset({ index: 0, routes: [{ name: 'Home' }] })} />
      </View>
    </Screen>
  );
}
