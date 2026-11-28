const TONES = {
  ok: 'bg-[#e4f3ea] text-[#1b6b3c]',
  run: 'bg-[#e5eefa] text-[#1a4f91]',
  warn: 'bg-[#fceedf] text-[#8f4210]',
  bad: 'bg-[#fbe6e4] text-[#9f2318]',
  mute: 'bg-[#eef0f3] text-[#4a5568]',
} as const;

const STATUS_TONE: Record<string, keyof typeof TONES> = {
  ACTIVE: 'ok', PERMANENT: 'ok', true: 'ok',
  PENDING: 'warn', ON_HOLD: 'warn', PROBATION: 'warn',
  SUSPENDED: 'bad', BLACKLISTED: 'bad', DISCONTINUED: 'bad', RESIGNED: 'mute',
  INACTIVE: 'mute', false: 'mute',
};

/** Lencana status: warna SENTIASA disertai teks (tidak bergantung pada warna sahaja). */
export function StatusBadge({ value, label, tone }: { value?: string; label: string; tone?: keyof typeof TONES }) {
  const t = tone ?? STATUS_TONE[value ?? ''] ?? 'mute';
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[t]}`}>{label}</span>;
}
