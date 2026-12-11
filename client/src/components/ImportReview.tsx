import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Draft } from '../lib/review';
import { Theme, useStyles, useTheme } from '../theme';
import { DraftCard } from './DraftCard';

/** One assignment in step 2. `index` is its place in the whole list, for the old card test ids. */
export type ReviewRow = {
  id: string;
  index: number;
  draft: Draft;
  /** What it duplicates, until the student removes it or keeps both. */
  duplicate: string | null;
  error: string | null;
};

export type ReviewGroup = { key: string; title: string; rows: ReviewRow[] };

/** Rows shown in an open course before "Show N more". */
const FIRST_ROWS = 6;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * #318, step 2 of an import: the assignments grouped under their course,
 * each course one row with its count until it is opened, so a long import
 * stays easy to scan. An open course lists compact rows (title, week, an
 * hours box, remove). A possible duplicate says what it duplicates, with
 * Remove and Keep both, and its course shows "1 to check". `cards` shows
 * every assignment as the full card from the syllabus review, to go through
 * them one by one.
 */
export function ImportReview({ groups, cards, open, disabled, weeks, onToggle, onEdit, onRemove, onKeep }: {
  groups: ReviewGroup[];
  cards: boolean;
  /** Courses the student has opened. */
  open: string[];
  disabled: boolean;
  weeks: number;
  onToggle: (key: string) => void;
  onEdit: (id: string, field: keyof Draft, value: string) => void;
  onRemove: (id: string) => void;
  onKeep: (id: string) => void;
}) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.groups}>
      {groups.map((group) => {
        const toCheck = group.rows.filter((row) => row.duplicate !== null || row.error !== null).length;
        const expanded = cards || open.includes(group.key);
        return (
          <View key={group.key} testID={`import-group-${group.title}`} style={styles.group}>
            <GroupHeader title={group.title} count={group.rows.length} toCheck={toCheck}
              expanded={expanded} cards={cards} onPress={() => onToggle(group.key)} />
            {expanded && (cards
              ? group.rows.map((row) => (
                <View key={row.id} style={styles.cardRow}>
                  {row.duplicate !== null && (
                    <Duplicate text={row.duplicate} title={row.draft.title} disabled={disabled}
                      onRemove={() => onRemove(row.id)} onKeep={() => onKeep(row.id)} />
                  )}
                  <DraftCard draft={row.draft} index={row.index} error={row.error} weeks={weeks} disabled={disabled}
                    onChange={(field, value) => onEdit(row.id, field, value)} onRemove={() => onRemove(row.id)} />
                </View>
              ))
              : <Rows rows={group.rows} disabled={disabled} onEdit={onEdit} onRemove={onRemove} onKeep={onKeep} />)}
          </View>
        );
      })}
    </View>
  );
}

function GroupHeader({ title, count, toCheck, expanded, cards, onPress }: {
  title: string; count: number; toCheck: number; expanded: boolean; cards: boolean; onPress: () => void;
}) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const words = `${title}, ${plural(count, 'assignment', 'assignments')}${toCheck > 0 ? `, ${toCheck} to check` : ''}`;
  const inside = (
    <>
      <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Ionicons name="school-outline" size={20} color={theme.accent} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {toCheck > 0 && <Text style={styles.flag}>{`${toCheck} to check`}</Text>}
      <Text style={styles.count}>{count}</Text>
    </>
  );
  // Going one by one shows every course open, so the header is only a heading.
  if (cards) return <View accessible accessibilityRole="header" accessibilityLabel={words} style={styles.head}>{inside}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={words} accessibilityState={{ expanded }}
      onPress={onPress} style={styles.head}>
      {inside}
      <Ionicons name={expanded ? 'chevron-down' : 'chevron-forward'} size={20} color={theme.muted}
        accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
    </Pressable>
  );
}

function Rows({ rows, disabled, onEdit, onRemove, onKeep }: {
  rows: ReviewRow[];
  disabled: boolean;
  onEdit: (id: string, field: keyof Draft, value: string) => void;
  onRemove: (id: string) => void;
  onKeep: (id: string) => void;
}) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const [all, setAll] = useState(false);
  // Anything to check is always shown, ahead of the rest.
  const needs = rows.filter((r) => r.duplicate !== null || r.error !== null);
  const sorted = [...needs, ...rows.filter((r) => r.duplicate === null && r.error === null)];
  const shown = all ? sorted : sorted.slice(0, Math.max(FIRST_ROWS, needs.length));
  const hidden = sorted.length - shown.length;
  return (
    <View>
      {shown.map((row) => (
        <View key={row.id} testID={`import-row-${row.index}`} style={styles.rowBox}>
          {row.duplicate !== null && (
            <Duplicate text={row.duplicate} title={row.draft.title} disabled={disabled}
              onRemove={() => onRemove(row.id)} onKeep={() => onKeep(row.id)} />
          )}
          <View style={styles.row}>
            <View style={styles.words}>
              <Text style={styles.rowTitle} numberOfLines={1}>{row.draft.title}</Text>
              <Text style={styles.week}>{row.draft.week.trim() === '' ? 'No week yet' : `Week ${row.draft.week}`}</Text>
            </View>
            <TextInput testID={`draft-hours-${row.index}`} accessibilityLabel={`Estimated hours of ${row.draft.title}`}
              editable={!disabled} value={row.draft.hours} onChangeText={(value) => onEdit(row.id, 'hours', value)}
              placeholder="- h" placeholderTextColor={theme.faint} keyboardType="decimal-pad" style={styles.hours} />
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${row.draft.title}`}
              accessibilityState={{ disabled }} disabled={disabled} onPress={() => onRemove(row.id)} style={styles.remove}>
              <Ionicons name="close" size={20} color={theme.muted} />
            </Pressable>
          </View>
          {row.error !== null && (
            <Text testID={`import-row-error-${row.index}`} accessibilityLiveRegion="polite" style={styles.error}>
              {`${row.error} Use Review one by one to fix it.`}
            </Text>
          )}
        </View>
      ))}
      {hidden > 0 && (
        <Pressable accessibilityRole="button" onPress={() => setAll(true)} style={styles.more}>
          <Text style={styles.moreText}>{`Show ${hidden} more`}</Text>
          <Ionicons name="chevron-down" size={18} color={theme.accent} />
        </Pressable>
      )}
    </View>
  );
}

/** A possible duplicate: what it matches, and what to do about it. */
function Duplicate({ text, title, disabled, onRemove, onKeep }: {
  text: string; title: string; disabled: boolean; onRemove: () => void; onKeep: () => void;
}) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.notice}>
      <Text testID="import-duplicate" style={styles.noticeText}>{text}</Text>
      <View style={styles.noticeButtons}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${title}`} disabled={disabled}
          onPress={onRemove} style={styles.noticeButton}>
          <Text style={styles.noticeButtonText}>Remove</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Keep both: ${title}`} disabled={disabled}
          onPress={onKeep} style={styles.noticeButton}>
          <Text style={styles.noticeButtonText}>Keep both</Text>
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  groups: { gap: theme.space.sm },
  group: { backgroundColor: theme.surface, borderRadius: 14, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: theme.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, fontSize: 15, fontWeight: '700', color: theme.ink },
  flag: { fontSize: 11, fontWeight: '800', color: theme.moderate },
  count: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.muted,
    backgroundColor: theme.bg,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  cardRow: { gap: theme.space.sm, paddingHorizontal: theme.space.sm, paddingBottom: theme.space.sm },
  rowBox: { borderTopWidth: 1, borderTopColor: theme.rule },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 6 },
  words: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 14, fontWeight: '600', color: theme.ink },
  week: { fontSize: 12, color: theme.muted },
  hours: {
    width: 56,
    minHeight: 40,
    borderWidth: 1,
    borderColor: theme.rule,
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 14,
    color: theme.ink,
    backgroundColor: theme.bg,
  },
  remove: { ...theme.touchTarget, alignItems: 'center' },
  error: { fontSize: 12, fontWeight: '600', color: theme.heavy, paddingHorizontal: 14, paddingBottom: 8 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: theme.rule },
  moreText: { fontSize: 13, fontWeight: '700', color: theme.accent },
  notice: {
    margin: theme.space.sm,
    marginBottom: 0,
    backgroundColor: theme.accentSoft,
    borderLeftWidth: 3,
    borderLeftColor: theme.moderate,
    borderRadius: 10,
    padding: 10,
    gap: theme.space.sm,
  },
  noticeText: { fontSize: 13, lineHeight: 18, color: theme.ink },
  noticeButtons: { flexDirection: 'row', gap: theme.space.sm },
  noticeButton: {
    ...theme.touchTarget,
    borderWidth: 1.5,
    borderColor: theme.accent,
    borderRadius: 999,
    paddingHorizontal: 12,
    backgroundColor: theme.surface,
  },
  noticeButtonText: { fontSize: 13, fontWeight: '700', color: theme.accent },
});
