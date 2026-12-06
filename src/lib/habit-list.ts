export function sortHabitsForToday<T>(
  habits: readonly T[],
  isCheckedToday: (habit: T) => boolean,
): T[] {
  return habits
    .map((habit, index) => ({ habit, index, checked: isCheckedToday(habit) }))
    .sort((a, b) => Number(a.checked) - Number(b.checked) || a.index - b.index)
    .map(({ habit }) => habit);
}
