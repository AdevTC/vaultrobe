import { availableActions, careFor, costPerWear, formatSize, hasBackground, idleDays, IDLE_DAYS, indexWears, keepFor, wearsBeforeWash, wearsLeft, type LaundryAction, type Visibility } from '@closeteca/core';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GarmentArt } from '@/components/garment-art';
import { HangTag } from '@/components/hang-tag';
import { Card, EmptyState, StatusPill } from '@/components/ui/bits';
import { Button, IconButton } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { ModalHeader } from '@/components/ui/screen';
import { Segmented } from '@/components/ui/segmented';
import { Txt } from '@/components/ui/text';
import { CutoutError, removeBackground } from '@/lib/ai';
import { confirmDestructive, haptic, toast } from '@/lib/feedback';
import { formatDate, formatMoney, localToday } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useGarment, useCloset } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { goBack } from '@/lib/nav';

export default function GarmentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const garment = useGarment(id);
  const gone = useCloset((s) => s.retired.some((g) => g.id === id));
  const logs = useCloset((s) => s.wearLogs);
  const signedIn = useCloset((s) => s.account !== null);
  const { applyAction, logWear, updateGarment, replacePicture, removeGarment } = useCloset.getState();
  const [cutting, setCutting] = useState(false);
  const { t, locale } = useI18n();
  const { colors, radii } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const index = useMemo(() => indexWears(logs), [logs]);

  // It just left the closet ("I don't have it any more"): back to where you came from.
  useEffect(() => {
    if (gone) goBack('/closet');
  }, [gone]);

  if (!garment) {
    return (
      <View style={{ flex: 1, padding: 20, paddingTop: insets.top + 12, backgroundColor: colors.bg }}>
        <ModalHeader mode="back" />
        <EmptyState icon="closet" message={t('closet.noResults')} />
      </View>
    );
  }

  const wears = index.count.get(garment.id) ?? 0;
  const last = index.last.get(garment.id);
  const cpw = costPerWear(garment, wears);
  const today = localToday();
  const idle = idleDays(garment, index, today);
  const ask = idle >= IDLE_DAYS && !(garment.keepUntil && garment.keepUntil > today) && !garment.retired;
  const contentWidth = Math.min(width, 560) - 40;
  const actions = availableActions(garment);
  const { care, inferred: careInferred } = careFor(garment);
  const careLine = [
    care.wash === 'machine' ? t('care.machineAt', { value: care.temp ?? 30 }) : t(`care.${care.wash}`),
    ...(care.wash === 'dryClean' ? [] : [t(care.dryer ? 'care.withDryer' : 'care.noDryer')]),
  ].join(', ');

  const cutOut = async () => {
    setCutting(true);
    try {
      replacePicture(garment.id, await removeBackground(garment));
      haptic.success();
      toast(t('garment.backgroundRemoved'));
    } catch (e) {
      haptic.warning();
      const code = e instanceof CutoutError ? e.code : 'failed';
      toast(t(code === 'no_garment' ? 'garment.backgroundNoGarment' : code === 'quota_exceeded' ? 'garment.backgroundQuota' : 'garment.backgroundFailed'));
    } finally {
      setCutting(false);
    }
  };

  const run = (action: LaundryAction) => {
    haptic.success();
    if (action === 'wear') logWear([...(logs.find((l) => l.date === today)?.garmentIds ?? []), garment.id], today);
    else applyAction(garment.id, action, action === 'lend' ? { lentTo: undefined } : undefined);
    toast(t(`status.${useCloset.getState().garments.find((g) => g.id === garment.id)?.status ?? 'available'}`));
  };

  const info: Array<[string, string]> = [
    [t('garment.category'), t(`category.${garment.category}`)],
    [t('garment.pattern'), t(`pattern.${garment.pattern}`)],
    ...(garment.material ? [[t('garment.material'), garment.material] as [string, string]] : []),
    [t('garment.seasons'), garment.seasons.map((s) => t(`season.${s}`)).join(', ')],
    ...(garment.purchase?.store ? [[t('garment.store'), garment.purchase.store] as [string, string]] : []),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40, gap: 24 }}>
        <ModalHeader
          mode="back"
          right={
            <IconButton
              icon={garment.favorite ? 'heartFill' : 'heart'}
              label={t('garment.favorite')}
              onPress={() => updateGarment(garment.id, { favorite: !garment.favorite })}
            />
          }
        />

        <View style={[styles.stage, { height: contentWidth * 0.9, borderRadius: radii.sheet, backgroundColor: colors.garmentStage }]}>
          <GarmentArt garment={garment} size={contentWidth * 0.72} />
        </View>

        {signedIn && hasBackground(garment) ? (
          <View style={{ gap: 6, marginTop: -12 }}>
            <Button label={t(cutting ? 'garment.removingBackground' : 'garment.removeBackground')} icon="wand" variant="secondary" size="sm" loading={cutting} onPress={() => void cutOut()} />
            <Txt variant="caption" color="textMuted" style={{ textAlign: 'center' }}>
              {t('garment.removeBackgroundHint')}
            </Txt>
          </View>
        ) : null}

        <View style={{ gap: 8 }}>
          <Txt variant="title">{garment.name}</Txt>
          <View style={styles.row}>
            <StatusPill status={garment.status} />
            {garment.status === 'lent' && garment.lentTo ? <Txt variant="label" color="textMuted">{t('garment.lentTo', { name: garment.lentTo })}</Txt> : null}
            {(garment.status === 'available' || garment.status === 'worn') && wearsBeforeWash(garment) > 1 ? (
              <Txt variant="label" color="textMuted">
                {t('garment.wearsLeft', { count: wearsLeft(garment) })}
              </Txt>
            ) : null}
          </View>
        </View>

        <View style={styles.actions}>
          {actions.map((a, i) => (
            <Button key={a} label={t(`action.${a}`)} variant={i === 0 ? 'primary' : 'secondary'} size="sm" onPress={() => run(a)} />
          ))}
        </View>

        <HangTag
          brand={garment.brand ?? t(`category.${garment.category}`)}
          size={formatSize(garment.size) || '—'}
          rows={[
            ...(garment.purchase?.price !== undefined ? [{ label: t('garment.price'), value: formatMoney(garment.purchase.price, locale) }] : []),
            ...(garment.purchase?.date ? [{ label: t('garment.bought'), value: formatDate(garment.purchase.date, locale) }] : []),
            { label: t('garment.wears'), value: String(wears) },
            ...(cpw !== undefined ? [{ label: t('garment.costPerWear'), value: formatMoney(Math.round(cpw * 100) / 100, locale), emphasis: true }] : []),
            { label: t('garment.lastWorn'), value: last ? formatDate(last, locale, { day: 'numeric', month: 'long' }) : t('garment.neverWorn') },
          ]}
        />

        {ask ? (
          <Card tone="brass">
            <Txt variant="heading">{t('review.cardTitle')}</Txt>
            <Txt color="textMuted">{t('review.cardBody', { days: idle })}</Txt>
            <View style={styles.actions}>
              <Button label={t('review.cardSell')} icon="tag" variant="brass" onPress={() => router.push({ pathname: '/sell/[id]', params: { id: garment.id } })} />
              <Button
                label={t('review.keep')}
                icon="heart"
                variant="ghost"
                onPress={() => {
                  updateGarment(garment.id, keepFor(today));
                  toast(t('review.kept'));
                }}
              />
            </View>
          </Card>
        ) : null}

        <Button label={t('garment.styleIt')} icon="outfits" variant="ghost" onPress={() => router.push({ pathname: '/outfits', params: { include: garment.id } })} />

        <View style={{ gap: 14 }}>
          <View style={styles.colors}>
            {garment.colors.map((c) => (
              <Chip key={c.hex} label={t(`color.${c.family}`)} swatch={c.hex} />
            ))}
          </View>
          {info.map(([label, value]) => (
            <View key={label} style={[styles.infoRow, { borderColor: colors.line }]}>
              <Txt variant="label" color="textMuted">
                {label}
              </Txt>
              <Txt variant="label" style={{ flexShrink: 1, textAlign: 'right' }}>
                {value}
              </Txt>
            </View>
          ))}
          <View
            accessible
            accessibilityLabel={`${t('garment.formality')}: ${t('garment.formalityValue', { value: garment.formality })}`}
            style={[styles.infoRow, { borderColor: colors.line }]}>
            <Txt variant="label" color="textMuted">
              {t('garment.formality')}
            </Txt>
            <View style={styles.dots}>
              {[1, 2, 3, 4, 5].map((n) => (
                <View key={n} style={[styles.dot, { backgroundColor: n <= garment.formality ? colors.brass : colors.surfaceHigh }]} />
              ))}
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('care.label')}: ${careLine}${careInferred ? `. ${t('care.inferredShort')}` : ''}`}
            onPress={() => router.push({ pathname: '/care/[id]', params: { id: garment.id } })}
            style={({ pressed }) => [styles.infoRow, { borderColor: colors.line, alignItems: 'center', opacity: pressed ? 0.6 : 1 }]}>
            <Txt variant="label" color="textMuted">
              {t('care.label')}
            </Txt>
            <View style={styles.careValue}>
              <View style={{ flexShrink: 1, alignItems: 'flex-end' }}>
                <Txt variant="label" style={{ textAlign: 'right' }}>
                  {careLine}
                </Txt>
                {careInferred ? (
                  <Txt variant="caption" color="textMuted" style={{ textAlign: 'right' }}>
                    {t('care.inferredShort')}
                  </Txt>
                ) : null}
              </View>
              <Icon name="chevron" size={16} color={colors.textMuted} />
            </View>
          </Pressable>
          {garment.purchase?.url ? (
            <Button label={t('garment.openLink')} icon="link" variant="secondary" onPress={() => void WebBrowser.openBrowserAsync(garment.purchase!.url!)} />
          ) : null}
        </View>

        <View style={{ gap: 10 }}>
          <Txt variant="bodyStrong">{t('garment.visibility')}</Txt>
          <Segmented<Visibility>
            value={garment.visibility}
            onChange={(visibility) => updateGarment(garment.id, { visibility })}
            options={[
              { value: 'private', label: t('garment.visibilityPrivate') },
              { value: 'friends', label: t('garment.visibilityFriends') },
              { value: 'public', label: t('garment.visibilityPublic') },
            ]}
          />
        </View>

        <View style={{ gap: 10 }}>
          {ask ? null : <Button label={t('review.sell')} icon="tag" variant="secondary" onPress={() => router.push({ pathname: '/sell/[id]', params: { id: garment.id } })} />}
          <Button label={t('exit.action')} icon="send" variant="secondary" onPress={() => router.push({ pathname: '/leave/[id]', params: { id: garment.id } })} />
        </View>

        <Button
          label={t('common.delete')}
          icon="trash"
          variant="danger"
          onPress={() =>
            confirmDestructive(t('garment.deleteTitle'), t('garment.deleteBody'), t('common.delete'), t('common.cancel'), () => {
              removeGarment(garment.id);
              goBack('/closet');
            })
          }
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  colors: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  careValue: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  dots: { flexDirection: 'row', gap: 5 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
