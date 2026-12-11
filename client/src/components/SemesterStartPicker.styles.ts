import { StyleSheet } from 'react-native';
import { Theme } from '../theme';

/** #307: the start date field, shared by SemesterStartPicker.tsx and .web.tsx so both look the same. */
export const makeStyles = (theme: Theme) => StyleSheet.create({
  wrap: { gap: theme.space.sm },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    borderWidth: 1.5,
    borderColor: theme.rule,
    borderRadius: 14,
    padding: theme.space.md - 2,
    minHeight: 64,
    backgroundColor: theme.bg,
  },
  fieldOpen: { borderColor: theme.accent },
  fieldProblem: { borderColor: theme.heavy },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1, gap: 2 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: theme.muted },
  value: { fontSize: 18, fontWeight: '700', color: theme.ink },
  empty: { color: theme.muted, fontWeight: '600' },
  input: { fontSize: 18, fontWeight: '700', color: theme.ink, padding: 0 },
  problem: { fontSize: 12, fontWeight: '600', color: theme.heavy },
  done: { ...theme.touchTarget, alignSelf: 'flex-end', justifyContent: 'center', backgroundColor: theme.accent, borderRadius: 999, paddingHorizontal: theme.space.md },
  doneText: { color: theme.onAccent, fontSize: 15, fontWeight: '700' },
});
