export function formatBirthday(value?: string) {
  const calendarDate = value?.match(/^\d{4}-\d{2}-\d{2}(?=T|$)/)?.[0];
  if (!calendarDate) return undefined;

  const birthday = new Date(calendarDate);
  if (Number.isNaN(birthday.getTime())) return undefined;

  return new Intl.DateTimeFormat("en", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(birthday);
}
