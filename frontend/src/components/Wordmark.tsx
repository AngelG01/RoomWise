export default function Wordmark() {
  return (
    <span className="wordmark inline-flex items-center gap-2 font-bold tracking-[-0.04em]">
      <svg className="h-[1.25em] w-[1em] fill-brand" viewBox="0 0 32 40" aria-hidden="true">
        <path d="M2 1h28v38L2 36z" />
        <path fill="white" d="M5 5l14 3v23L5 34z" />
        <circle cx="16" cy="20" r="1.5" />
      </svg>
      RoomWise
    </span>
  )
}
