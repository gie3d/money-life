import { day } from "@/lib/format";

/** When a journal entry was written and, if on a later day, when it was last changed. */
export default function JournalStamp({ writtenOn, updatedOn, className = "" }: { writtenOn: string; updatedOn: string; className?: string }) {
  return (
    <p className={`num text-xs text-ink-3 ${className}`}>
      Written {day(writtenOn)}{updatedOn !== writtenOn && <> · Updated {day(updatedOn)}</>}
    </p>
  );
}
