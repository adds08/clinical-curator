import { Text } from 'react-native';

import { TkText } from '@/theme/tokens';

import { EmptyState, Screen } from './kit';

export function ComingSoon({ title, resources }: { title: string; resources: string }) {
  return (
    <Screen>
      <Text style={TkText.title}>{title}</Text>
      <EmptyState icon="construct-outline" title="Coming next" body={resources} />
    </Screen>
  );
}
