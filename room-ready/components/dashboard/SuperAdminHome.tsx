import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';

import { StatTiles, titleCase } from '@/components/dashboard/mobileChrome';
import { Card } from '@/components/ui/Card';
import { Chip, type Tone } from '@/components/ui/Chip';
import { HeroCard } from '@/components/ui/HeroCard';
import { Avatar } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Section } from '@/components/ui/Section';
import { ErrorState, LoadingScreen } from '@/components/ui/States';
import { FONT_BOLD, FONT_MEDIUM, FONT_SEMIBOLD } from '@/constants/fonts';
import { theme } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { hmoreErrorMessage, hmoreFetch } from '@/lib/hmore/client';

/** GET /platform-governance/platform/health. Statuses are plain strings from the API. */
interface PlatformHealth {
  api_version: string;
  api_status: string;
  database_status: string;
  database_latency_ms?: number | null;
  background_jobs_status: string;
  ai_gateway_status: string;
  integration_hub_status: string;
  notifications_status: string;
  storage_status: string;
  frontend_status: string;
}

function toneFor(status: string): Tone {
  if (status === 'ok' || status === 'configured') return 'green';
  if (status === 'partial') return 'amber';
  if (status === 'unavailable') return 'red';
  return 'gray';
}

function label(status: string): string {
  return status === 'ok' ? 'Healthy' : titleCase(status.replace(/_/g, ' '));
}

export function SuperAdminHome() {
  const { user } = useAuth();
  const health = useQuery({
    queryKey: ['hmore', 'platform-health'],
    queryFn: () => hmoreFetch<PlatformHealth>('/platform-governance/platform/health', { method: 'GET' }),
  });

  if (health.isLoading) return <LoadingScreen message="Loading..." />;
  if (health.error || !health.data) {
    return (
      <ErrorState
        message={hmoreErrorMessage(health.error, 'Could not load platform status.')}
        onRetry={() => health.refetch()}
      />
    );
  }

  const data = health.data;
  const name = user?.firstName?.trim() || 'there';
  const fullName = `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || name;
  const services: { key: string; name: string; status: string }[] = [
    { key: 'api', name: 'API', status: data.api_status },
    { key: 'db', name: 'Database', status: data.database_status },
    { key: 'jobs', name: 'Background jobs', status: data.background_jobs_status },
    { key: 'ai', name: 'AI gateway', status: data.ai_gateway_status },
    { key: 'notify', name: 'Notifications', status: data.notifications_status },
    { key: 'hub', name: 'Integration hub', status: data.integration_hub_status },
  ];
  const attention = services.filter((s) => s.status === 'unavailable' || s.status === 'error').length;
  const allGood = services.every((s) => s.status === 'ok' || s.status === 'configured');

  return (
    <Screen
      refreshControl={
        <RefreshControl refreshing={health.isRefetching} onRefresh={() => health.refetch()} tintColor={theme.colors.secondary} />
      }
    >
      <View style={styles.top}>
        <View style={styles.topCopy}>
          <Text style={styles.kicker}>Platform administration</Text>
          <Text style={styles.title} numberOfLines={1}>
            {name}
          </Text>
        </View>
        <Avatar name={fullName} size={48} />
      </View>

      <HeroCard
        kicker="Platform status"
        value={attention > 0 ? `${attention} service${attention === 1 ? '' : 's'} down` : allGood ? 'All systems healthy' : 'Platform operational'}
        subtitle={`API v${data.api_version} · database ${Math.round(data.database_latency_ms ?? 0)} ms`}
        ctaLabel="Manage platform"
        onCta={() => router.push('/(app)/(tabs)/settings')}
      />

      <StatTiles
        items={[
          { value: String(services.length), label: 'Services' },
          { value: String(services.length - attention), label: 'Up' },
          { value: String(attention), label: 'Down' },
        ]}
      />

      <Section title="Service health">
        <View style={styles.list}>
          {services.map((service) => (
            <Card key={service.key}>
              <View style={styles.row}>
                <Text style={styles.rowTitle}>{service.name}</Text>
                <Chip label={label(service.status)} tone={toneFor(service.status)} />
              </View>
            </Card>
          ))}
        </View>
      </Section>

      <Text style={styles.note}>
        Organisation, user and audit administration is on the web dashboard. Use Users and Platform below for quick checks.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: theme.spacing.md },
  topCopy: { flex: 1, minWidth: 0 },
  kicker: { fontFamily: FONT_SEMIBOLD, color: theme.colors.textSecondary, fontSize: 14 },
  title: { fontFamily: FONT_BOLD, color: theme.colors.text, fontSize: 32, letterSpacing: -0.6, marginTop: 2 },
  list: { gap: theme.spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  rowTitle: { fontFamily: FONT_SEMIBOLD, fontSize: 15, color: theme.colors.text },
  note: { fontFamily: FONT_MEDIUM, fontSize: 13, lineHeight: 19, color: theme.colors.textSecondary, marginTop: theme.spacing.md },
});
